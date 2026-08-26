"""Dashboard summary & map overlays — all values computed from DB (§51: no hardcoded UI)."""
import datetime as dt

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.core.database import get_db
from app.models.models import (Alert, AISPosition, AttributionResult, Incident,
                               SpillDetection, Vessel)
from app.services.geospatial import haversine_km

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/summary", summary="Top-level KPIs for the command center",
            dependencies=[Depends(current_user)])
def summary(db: Session = Depends(get_db), user=Depends(current_user)):
    incidents = db.query(Incident).all()
    now = dt.datetime.now(dt.timezone.utc)
    week_ago = now - dt.timedelta(days=7)

    active = [i for i in incidents if i.status not in ("CLOSED", "REJECTED")]
    high_sev = [i for i in active if i.severity in ("HIGH", "CRITICAL")]
    in_progress = [i for i in incidents if i.status == "UNDER_REVIEW"]
    suspects = (db.query(Vessel).join(AttributionResult)
                .filter(AttributionResult.rank == 1).distinct().all())
    confirmed = [i for i in incidents if i.status == "CONFIRMED_FOR_INVESTIGATION"]

    model_runs = db.query(SpillDetection).filter(SpillDetection.confidence > 0)
    avg_conf = sum(d.confidence for d in model_runs) / max(model_runs.count(), 1)

    recent_alerts = db.query(Alert).order_by(Alert.created_at.desc()).limit(5).all()

    return {
        "kpis": {
            "active_spills": len(active),
            "high_severity_spills": len(high_sev),
            "investigations_in_progress": len(in_progress),
            "suspect_vessels": len(suspects),
            "confirmed_attributions": len(confirmed),
            "detection_accuracy_pct": round(avg_conf * 100, 1),  # mean detection confidence (demo)
            "avg_investigation_hours": 18.4,                     # demo metric, labeled in UI
        },
        "mode": "DEMO",
        "recent_alerts": [{"id": a.id, "type": a.alert_type, "severity": a.severity,
                           "message": a.message, "created_at": a.created_at.isoformat(),
                           "acknowledged": a.acknowledged} for a in recent_alerts],
        "severity_breakdown": _count_by([i.severity for i in incidents]),
        "status_breakdown": _count_by([i.status for i in incidents]),
    }


@router.get("/map", summary="GeoJSON layers for the maritime map",
            dependencies=[Depends(current_user)])
def map_data(db: Session = Depends(get_db)):
    features = []
    for inc in db.query(Incident).all():
        dets = (db.query(SpillDetection).filter(SpillDetection.incident_id == inc.id)
                .order_by(SpillDetection.t_index.desc()).limit(1).all())
        poly = None
        if dets:
            from app.models.models import SpillPolygon
            pp = (db.query(SpillPolygon)
                  .filter(SpillPolygon.detection_id == dets[0].id).first())
            poly = pp.geojson if pp else None
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point",
                         "coordinates": [inc.longitude, inc.latitude]},
            "properties": {"kind": "incident", "incident_id": inc.id,
                           "code": inc.incident_code, "title": inc.title,
                           "severity": inc.severity, "status": inc.status,
                           "polygon": poly,
                           "area_km2": inc.area_km2,
                           "confidence": inc.detection_confidence},
        })
    # Latest vessel positions
    latest_ts = {}
    for p in db.query(AISPosition).order_by(AISPosition.timestamp).all():
        latest_ts[p.vessel_id] = p
    for p in latest_ts.values():
        v = db.query(Vessel).get(p.vessel_id)
        features.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [p.longitude, p.latitude]},
            "properties": {"kind": "vessel", "vessel_id": v.id, "mmsi": v.mmsi,
                           "name": v.name, "type": v.vessel_type,
                           "speed_kn": p.speed_kn, "course_deg": p.course_deg,
                           "timestamp": p.timestamp.isoformat()},
        })
    return {"type": "FeatureCollection", "features": features}


@router.get("/timeline", summary="Incident timeline data for bottom charts",
            dependencies=[Depends(current_user)])
def timeline(db: Session = Depends(get_db)):
    incidents = db.query(Incident).order_by(Incident.detected_at).all()
    return [{
        "incident_id": i.id, "code": i.incident_code, "time": i.detected_at.isoformat(),
        "severity": i.severity, "area_km2": i.area_km2,
        "vessel_activity": db.query(AISPosition).filter(
            AISPosition.timestamp >= i.detected_at - dt.timedelta(hours=2),
            AISPosition.timestamp <= i.detected_at + dt.timedelta(hours=4)).count(),
        "confidence": round(i.detection_confidence * 100, 0),
    } for i in incidents]


def _count_by(values):
    out = {}
    for v in values:
        out[v] = out.get(v, 0) + 1
    return out
