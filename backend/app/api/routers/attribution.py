"""Attribution endpoints — run the multi-factor scoring engine on demand."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import audit, require_roles
from app.core.database import get_db
from app.models.models import AISPosition, AttributionResult, Incident, SystemSetting, Vessel
from app.services.attribution import CandidateContext, DEFAULT_WEIGHTS, band, score_candidate
from app.services.drift import estimate_drift
from app.services.geospatial import haversine_km

router = APIRouter(prefix="/api/attribution", tags=["attribution"])


@router.post("/run/{incident_id}", summary="Run attribution engine for an incident",
             dependencies=[Depends(require_roles("ANALYST", "ADMIN"))])
def run_attribution(incident_id: int, radius_km: float = 25.0,
                    db: Session = Depends(get_db), user=Depends(require_roles("ANALYST", "ADMIN"))):
    inc = db.query(Incident).get(incident_id)
    if not inc:
        raise HTTPException(404, "Incident not found")

    weights_row = db.query(SystemSetting).get("attribution_weights")
    weights = weights_row.value if weights_row else DEFAULT_WEIGHTS

    # drift estimate from detections if available
    from app.models.models import SpillDetection
    dets = (db.query(SpillDetection).filter(SpillDetection.incident_id == inc.id)
            .order_by(SpillDetection.t_index).all())
    drift = None
    if len(dets) >= 2:
        hours = max((dets[-1].detected_at - dets[0].detected_at).total_seconds() / 3600, 0.5)
        drift = estimate_drift((dets[0].centroid_lat, dets[0].centroid_lon),
                               (dets[-1].centroid_lat, dets[-1].centroid_lon),
                               hours_elapsed=hours)

    results = []
    seen_vessels = set()
    for p in db.query(AISPosition).order_by(AISPosition.timestamp).all():
        v = db.query(Vessel).get(p.vessel_id)
        if v.id in seen_vessels:
            continue
        rows = (db.query(AISPosition).filter(AISPosition.vessel_id == v.id)
                .order_by(AISPosition.timestamp).all())
        near_any = any(haversine_km(r.latitude, r.longitude, inc.latitude, inc.longitude) <= radius_km
                       for r in rows)
        if not near_any:
            continue
        seen_vessels.add(v.id)
        positions = [(r.timestamp, r.latitude, r.longitude, r.speed_kn, r.course_deg) for r in rows]
        dists = [haversine_km(p_[1], p_[2], inc.latitude, inc.longitude) for p_ in positions]
        imin = dists.index(min(dists))
        closest_t = positions[imin][0]
        ctx = CandidateContext(
            mmsi=v.mmsi, positions=positions,
            distance_at_detection_km=dists[imin],
            minutes_from_detection=-(closest_t - inc.detected_at).total_seconds() / 60,
            residence_minutes=float(sum(1 for d in dists if d <= radius_km) * 6),
            min_distance_km=min(dists),
            avg_course_deg=sum(p_[4] for p_ in positions) / len(positions),
            avg_speed_kn=sum(p_[3] for p_ in positions) / len(positions),
            ais_gap_count=1 if len(rows) < 5 else 0,
            course_reversals=sum(1 for a, b in zip(positions, positions[1:])
                                 if abs(((a[4] - b[4]) + 180) % 360 - 180) > 60),
            route_consistency=0.55,
            track_points=[(p_[1], p_[2]) for p_ in positions])
        res = score_candidate(ctx, inc.latitude, inc.longitude, drift, weights)
        results.append({"vessel_id": v.id, "mmsi": v.mmsi, "name": v.name,
                        "type": v.vessel_type, **res,
                        "min_distance_km": round(ctx.min_distance_km, 2),
                        "minutes_from_detection": round(ctx.minutes_from_detection),
                        "likelihood_band": band(res["score"])})

    results.sort(key=lambda r: -r["score"])
    for rank, r in enumerate(results, 1):
        r["rank"] = rank
        db.add(AttributionResult(
            incident_id=inc.id, vessel_id=r["vessel_id"], rank=rank, score=r["score"],
            factors=r["raw_factors"], penalties=r["penalties"],
            weights_used=r["weights_used"], explanation=r["explanation"]))
    if results and not inc.top_suspect_vessel:
        inc.top_suspect_vessel = results[0]["name"]
        inc.attribution_confidence = results[0]["score"]
    db.commit()
    audit(db, user.email, "attribution_run", target=inc.incident_code,
          detail=f"candidates={len(results)}")
    return {"incident": inc.incident_code, "radius_km": radius_km,
            "weights_used": weights,
            "disclaimer": ("Attribution likelihood indicates investigation priority "
                           "based on available evidence — it is NOT proof of guilt."),
            "ranked_candidates": results}


@router.get("/{incident_id}", summary="Stored ranked candidates for an incident")
def get_attribution(incident_id: int, db: Session = Depends(get_db)):
    inc = db.query(Incident).get(incident_id)
    if not inc:
        raise HTTPException(404, "Incident not found")
    rows = (db.query(AttributionResult, Vessel)
            .join(Vessel, AttributionResult.vessel_id == Vessel.id)
            .filter(AttributionResult.incident_id == inc.id)
            .order_by(AttributionResult.rank).all())
    return {"incident": inc.incident_code,
            "disclaimer": "Attribution likelihood ≠ proof of guilt.",
            "candidates": [{
                "rank": ar.rank, "score": ar.score,
                "likelihood_band": band(ar.score),
                "vessel_id": v.id, "mmsi": v.mmsi, "imo": v.imo, "name": v.name,
                "type": v.vessel_type, "flag": v.flag,
                "factors": ar.factors, "penalties": ar.penalties,
                "explanation": ar.explanation} for ar, v in rows]}
