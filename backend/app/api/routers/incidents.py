"""Incident endpoints (§19, §54-55): list/detail/investigate + decisions & notes."""
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import audit, current_user, require_roles
from app.core.database import get_db
from app.models.models import (AISPosition, Alert, AttributionResult,
                               EvidenceItem, Incident, SatelliteObservation,
                               SpillDetection, SpillPolygon, Vessel)
from app.services.drift import estimate_drift

router = APIRouter(prefix="/api/incidents", tags=["incidents"])


def _incident_dict(inc: Incident):
    return {
        "id": inc.id, "code": inc.incident_code, "title": inc.title,
        "region": inc.region, "latitude": inc.latitude, "longitude": inc.longitude,
        "detected_at": inc.detected_at.isoformat(), "severity": inc.severity,
        "area_km2": inc.area_km2, "detection_confidence": inc.detection_confidence,
        "status": inc.status, "investigation_status": inc.investigation_status,
        "top_suspect_vessel": inc.top_suspect_vessel,
        "attribution_confidence": inc.attribution_confidence,
        "is_demo": inc.is_demo, "flagship": inc.flagship,
        "notes_count": len(inc.notes or []),
    }


@router.get("", summary="List incidents with filters")
def list_incidents(severity: str | None = None, status: str | None = None,
                   region: str | None = Query(None), search: str | None = None,
                   limit: int = 50, offset: int = 0, db: Session = Depends(get_db)):
    q = db.query(Incident)
    if severity:
        q = q.filter(Incident.severity == severity.upper())
    if status:
        q = q.filter(Incident.status == status.upper())
    if region:
        q = q.filter(Incident.region.ilike(f"%{region}%"))
    if search:
        like = f"%{search}%"
        q = q.filter(Incident.title.ilike(like) | Incident.incident_code.ilike(like))
    total = q.count()
    rows = q.order_by(Incident.detected_at.desc()).offset(offset).limit(limit).all()
    return {"total": total, "items": [_incident_dict(i) for i in rows]}


@router.get("/{incident_id}", summary="Full incident detail")
def get_incident(incident_id: int, db: Session = Depends(get_db)):
    inc = _get(db, incident_id)
    obs = db.query(SatelliteObservation).filter(
        SatelliteObservation.incident_id == inc.id).all()
    dets = (db.query(SpillDetection).filter(SpillDetection.incident_id == inc.id)
            .order_by(SpillDetection.t_index).all())
    polys = {}
    if dets:
        for pp in db.query(SpillPolygon).filter(
                SpillPolygon.detection_id.in_([d.id for d in dets])):
            polys[pp.detection_id] = pp.geojson
    drift = None
    if len(dets) >= 2:
        first, last = dets[0], dets[-1]
        hours = (last.detected_at - first.detected_at).total_seconds() / 3600 or 1.0
        est = estimate_drift((first.centroid_lat, first.centroid_lon),
                             (last.centroid_lat, last.centroid_lon), hours_elapsed=hours)
        drift = {"movement_km": est.movement_km, "direction_deg": est.direction_deg,
                 "speed_kmh": est.speed_kmh, "projected_lat": est.projected_lat,
                 "projected_lon": est.projected_lon,
                 "uncertainty_radius_km": est.uncertainty_radius_km,
                 "corridor": est.corridor, "confidence": est.confidence}
    return {
        **_incident_dict(inc),
        "observations": [{
            "id": o.id, "source": o.source, "sensor": o.sensor,
            "resolution_m": o.resolution_m, "acquisition_time": o.acquisition_time.isoformat(),
            "bbox": o.bbox, "provenance": o.provenance} for o in obs],
        "detections": [{
            "id": d.id, "t_index": d.t_index,
            "centroid": [d.centroid_lat, d.centroid_lon],
            "area_km2": d.area_km2, "perimeter_km": d.perimeter_km,
            "confidence": d.confidence, "severity": d.severity,
            "severity_factors": d.severity_factors, "detected_at": d.detected_at.isoformat(),
            "polygon": polys.get(d.id)} for d in dets],
        "drift_estimate": drift,
    }


@router.post("/{incident_id}/investigate", summary="Open/refresh investigation workspace",
             dependencies=[Depends(require_roles("ANALYST", "INVESTIGATOR"))])
def investigate(incident_id: int, db: Session = Depends(get_db),
                user=Depends(current_user)):
    inc = _get(db, incident_id)
    if not inc.investigation_status:
        inc.investigation_status = "UNDER_REVIEW"
        db.commit()
        audit(db, user.email, "investigation_started", target=inc.incident_code)
    return get_incident(incident_id, db)


@router.post("/{incident_id}/decision", summary="Human-in-the-loop decision (§54)")
def decide(incident_id: int, body: dict, db: Session = Depends(get_db),
           user=Depends(require_roles("INVESTIGATOR", "ADMIN"))):
    inc = _get(db, incident_id)
    decision = body.get("decision")
    allowed = {"CONFIRMED_FOR_INVESTIGATION", "REJECTED", "INCONCLUSIVE", "UNDER_REVIEW"}
    if decision not in allowed:
        raise HTTPException(422, f"decision must be one of {sorted(allowed)}")
    inc.status = inc.investigation_status = decision
    note = body.get("note", "")
    if note:
        inc.notes = list(inc.notes or []) + [{
            "author": user.email, "note": note,
            "time": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat()}]
    db.commit()
    audit(db, user.email, "decision_recorded", target=inc.incident_code, detail=decision)
    return {"status": "ok", "incident_status": inc.status}


@router.post("/{incident_id}/notes", summary="Add investigation note (§55)")
def add_note(incident_id: int, body: dict, db: Session = Depends(get_db),
             user=Depends(require_roles("ANALYST", "INVESTIGATOR", "ADMIN"))):
    inc = _get(db, incident_id)
    note = body.get("note", "").strip()
    if not note:
        raise HTTPException(422, "note is required")
    import datetime as dtm
    inc.notes = list(inc.notes or []) + [{"author": user.email, "note": note,
                                          "time": dtm.datetime.now(dtm.timezone.utc).isoformat()}]
    db.commit()
    audit(db, user.email, "note_added", target=inc.incident_code)
    return {"status": "ok", "notes": inc.notes}


@router.get("/{incident_id}/evidence", summary="Evidence chain (§21-23)")
def evidence(incident_id: int, db: Session = Depends(get_db)):
    inc = _get(db, incident_id)
    items = db.query(EvidenceItem).filter(EvidenceItem.incident_id == inc.id).all()
    return {"incident": inc.incident_code,
            "items": [{
                "id": e.id, "category": e.category, "source": e.source,
                "timestamp": e.timestamp.isoformat() if e.timestamp else None,
                "value": e.value, "confidence": e.confidence,
                "explanation": e.explanation} for e in items],
            "chain_events": sorted([{
                "time": e.timestamp.isoformat() if e.timestamp else "",
                "label": e.value[:80], "category": e.category} for e in items if e.timestamp],
                key=lambda x: x["time"])}


@router.get("/{incident_id}/vessels", summary="Candidate vessels near this incident (§15)")
def vessels_near(incident_id: int, radius_km: float = 25.0,
                 db: Session = Depends(get_db)):
    inc = _get(db, incident_id)
    out = []
    seen = set()
    for p in (db.query(AISPosition)
              .order_by(AISPosition.timestamp).all()):
        v = db.query(Vessel).get(p.vessel_id)
        if v.id in seen:
            continue
        d = haversine(p.latitude, p.longitude, inc.latitude, inc.longitude)
        if d <= radius_km:
            seen.add(v.id)
            out.append({"vessel_id": v.id, "mmsi": v.mmsi, "name": v.name,
                        "type": v.vessel_type, "flag": v.flag,
                        "distance_at_position_km": round(d, 2),
                        "timestamp": p.timestamp.isoformat()})
    return {"radius_km": radius_km, "candidates": out}


def _get(db: Session, incident_id: int) -> Incident:
    inc = db.query(Incident).get(incident_id)
    if not inc:
        raise HTTPException(404, "Incident not found")
    return inc

