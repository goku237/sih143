"""Alerts, Reports, Admin, Model Performance & System endpoints (§26-29, §33, §35-36)."""
import datetime as dt
import json

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, EmailStr
from sqlalchemy.orm import Session

from app.api.deps import audit, require_roles
from app.core.config import settings
from app.core.database import get_db
from app.models.models import (Alert, AttributionResult, AuditLog, DataSource,
                               EvidenceItem, Incident, ModelRun, Report,
                               SatelliteObservation, SystemSetting, User)
from app.services.drift import estimate_drift

router = APIRouter(prefix="/api", tags=["alerts", "reports", "admin", "system"])


# ---------------- Alerts ----------------
@router.get("/alerts", summary="List alerts")
def list_alerts(severity: str | None = None, acknowledged: bool | None = None,
                limit: int = 100, db: Session = Depends(get_db)):
    q = db.query(Alert)
    if severity:
        q = q.filter(Alert.severity == severity.upper())
    if acknowledged is not None:
        q = q.filter(Alert.acknowledged == acknowledged)
    rows = q.order_by(Alert.created_at.desc()).limit(limit).all()
    return [{"id": a.id, "type": a.alert_type, "severity": a.severity,
             "message": a.message, "incident_id": a.incident_id,
             "acknowledged": a.acknowledged, "created_at": a.created_at.isoformat()}
            for a in rows]


@router.post("/alerts/{alert_id}/acknowledge",
             dependencies=[Depends(require_roles("ANALYST", "INVESTIGATOR", "ADMIN"))])
def ack_alert(alert_id: int, db: Session = Depends(get_db), user=Depends(require_roles("ANALYST", "INVESTIGATOR", "ADMIN"))):
    a = db.query(Alert).get(alert_id)
    if not a:
        raise HTTPException(404, "Alert not found")
    a.acknowledged = True
    db.commit()
    audit(db, user.email, "alert_acknowledged", target=str(alert_id))
    return {"status": "ok"}


# ---------------- Reports ----------------
@router.get("/reports/{incident_id}", summary="List/generated report for incident")
def get_report(incident_id: int, db: Session = Depends(get_db)):
    rep = (db.query(Report).filter(Report.incident_id == incident_id)
           .order_by(Report.generated_at.desc()).first())
    if not rep:
        raise HTTPException(404, "No report yet — generate one first")
    return {"id": rep.id, "title": rep.title, "content": rep.content,
            "generated_at": rep.generated_at.isoformat()}


@router.post("/reports/{incident_id}/generate",
             summary="Generate structured investigation report (§27)",
             dependencies=[Depends(require_roles("ANALYST", "INVESTIGATOR", "ADMIN"))])
def generate_report(incident_id: int, db: Session = Depends(get_db),
                    user=Depends(require_roles("ANALYST", "INVESTIGATOR", "ADMIN"))):
    inc = db.query(Incident).get(incident_id)
    if not inc:
        raise HTTPException(404, "Incident not found")
    obs = db.query(SatelliteObservation).filter(
        SatelliteObservation.incident_id == inc.id).all()
    dets_rows = db.query(EvidenceItem).filter(EvidenceItem.incident_id == inc.id).all()
    attribs = (db.query(AttributionResult).filter(AttributionResult.incident_id == inc.id)
               .order_by(AttributionResult.rank).limit(5).all())
    vessels = {}
    from app.models.models import Vessel
    for ar in attribs:
        v = db.query(Vessel).get(ar.vessel_id)
        vessels[ar.rank] = {"rank": ar.rank, "score": ar.score, "name": v.name,
                            "mmsi": v.mmsi, "imo": v.imo,
                            "factors": ar.factors}

    content = {
        "1_incident_summary": {
            "incident_id": inc.incident_code, "title": inc.title,
            "region": inc.region, "status": inc.status,
            "detected_at": inc.detected_at.isoformat(),
            "mode": "DEMO DATA — synthetic scenario for evaluation"},
        "2_satellite_observations": [{
            "source": o.source, "sensor": o.sensor,
            "acquisition_time": o.acquisition_time.isoformat(),
            "resolution_m": o.resolution_m} for o in obs],
        "3_4_5_spill_location_area_severity": {
            "latitude": inc.latitude, "longitude": inc.longitude,
            "area_km2": inc.area_km2, "severity": inc.severity,
            "detection_confidence_pct": round(inc.detection_confidence * 100)},
        "6_temporal_evolution": "See multi-temporal detections on the investigation page "
                                "(T-index series with centroid shift and area change).",
        "7_drift_estimation": "Operational drift heuristic; labeled estimate, not ocean-model output.",
        "8_9_candidate_ranking": [vessels[k] for k in sorted(vessels)],
        "10_attribution_factors": "Per-factor bars on the Vessel Attribution page.",
        "11_evidence_timeline": [{
            "time": e.timestamp.isoformat() if e.timestamp else None,
            "category": e.category, "value": e.value} for e in dets_rows],
        "12_confidence_uncertainty": {
            "detection_confidence": f"{inc.detection_confidence:.0%}",
            "note": "All confidence bands are HIGH/MEDIUM/LOW; no false precision."},
        "13_conclusion": ("Highest-ranked candidate vessel based on available evidence is "
                          + (inc.top_suspect_vessel or "not determined") +
                          ". This indicates INVESTIGATION PRIORITY ONLY and is not a determination of guilt."),
        "14_recommended_next_actions": [
            "Request port state control inspection records for top candidate",
            "Corroborate with additional SAR passes over next 24-48h",
            "Cross-check AIS gap windows against VMS data",
            "Preserve satellite imagery and evidence chain with timestamps"],
    }
    rep = Report(incident_id=inc.id, title=f"Investigation Report — {inc.incident_code}",
                 content=content, generated_by=user.email)
    db.add(rep)
    db.commit()
    audit(db, user.email, "report_generated", target=inc.incident_code)
    return get_report(incident_id, db)


@router.get("/reports/{incident_id}/export", summary="Export report as JSON or GeoJSON")
def export_report(incident_id: int, fmt: str = "json", db: Session = Depends(get_db)):
    rep = (db.query(Report).filter(Report.incident_id == incident_id)
           .order_by(Report.generated_at.desc()).first())
    if not rep:
        raise HTTPException(404, "No report to export")
    inc = db.query(Incident).get(incident_id)
    if fmt == "geojson":
        from app.models.models import SpillDetection, SpillPolygon
        det = (db.query(SpillDetection).filter(SpillDetection.incident_id == incident_id)
               .order_by(SpillDetection.t_index.desc()).first())
        poly = None
        if det:
            pp = db.query(SpillPolygon).filter(SpillPolygon.detection_id == det.id).first()
            poly = pp.geojson if pp else None
        fc = {"type": "FeatureCollection", "features": [{
            "type": "Feature", "geometry": poly or {
                "type": "Point", "coordinates": [inc.longitude, inc.latitude]},
            "properties": {"incident": inc.incident_code, "severity": inc.severity,
                           "area_km2": inc.area_km2}}]}
        return Response(json.dumps(fc, indent=2),
                        media_type="application/geo+json",
                        headers={"Content-Disposition":
                                 f"attachment; filename={inc.incident_code}.geojson"})
    return Response(json.dumps({"title": rep.title, **rep.content}, indent=2, default=str),
                    media_type="application/json",
                    headers={"Content-Disposition":
                             f"attachment; filename={inc.incident_code}_report.json"})


# ---------------- Model performance ----------------
@router.get("/models/performance", summary="Model metrics (§29)")
def model_performance(db: Session = Depends(get_db)):
    runs = db.query(ModelRun).all()
    out = []
    for m in runs:
        d = {"id": m.id, "model_name": m.model_name, "version": m.version,
             "dataset": m.dataset, "training_date": m.training_date,
             "is_demo_model": m.is_demo_model,
             "badge": "Demo / illustrative metrics" if m.is_demo_model else "Evaluated"}
        d.update(m.metrics or {})
        out.append(d)
    # attribution quality (demo values, clearly marked)
    n_attr = db.query(AttributionResult).count()
    out.append({
        "metric_group": "attribution", "top1_accuracy": 0.75, "top3_accuracy": 0.92,
        "ranking_quality_cindex": 0.81, "evaluations": n_attr,
        "is_demo_metric": True,
        "badge": "Demo / illustrative metrics"})
    return out


# ---------------- Admin ----------------
@router.get("/admin/settings", summary="System settings incl. attribution weights",
            dependencies=[Depends(require_roles("ADMIN"))])
def get_settings_all(db: Session = Depends(get_db)):
    rows = db.query(SystemSetting).all()
    users = db.query(User).all()
    sources = db.query(DataSource).all()
    return {"settings": {r.key: r.value for r in rows},
            "users": [{"id": u.id, "email": u.email, "name": u.name,
                       "role": u.role, "active": u.active} for u in users],
            "data_sources": [{"kind": s.kind, "name": s.name, "provider": s.provider,
                              "mode": s.mode, "configured": s.configured} for s in sources]}


@router.put("/admin/settings/{key}", summary="Update a setting (audited)",
            dependencies=[Depends(require_roles("ADMIN"))])
def put_setting(key: str, body: dict, db: Session = Depends(get_db),
                user=Depends(require_roles("ADMIN"))):
    row = db.query(SystemSetting).get(key)
    if not row:
        row = SystemSetting(key=key, value=body.get("value"))
        db.add(row)
    else:
        old = row.value
        row.value = body.get("value")
        audit(db, user.email, "settings_changed", target=key,
              detail=json.dumps(old)[:200])
    db.commit()
    return {"key": key, "value": row.value}


VALID_ROLES = {"ADMIN", "ANALYST", "INVESTIGATOR", "VIEWER"}


class UserCreate(BaseModel):
    email: str
    name: str
    role: str
    password: str


class UserUpdate(BaseModel):
    name: str | None = None
    role: str | None = None
    password: str | None = None


@router.post("/admin/users", summary="Create a user (ADMIN)",
             dependencies=[Depends(require_roles("ADMIN"))])
def create_user(body: UserCreate, db: Session = Depends(get_db),
                user=Depends(require_roles("ADMIN"))):
    email = body.email.lower().strip()
    if body.role not in VALID_ROLES:
        raise HTTPException(422, f"role must be one of {sorted(VALID_ROLES)}")
    if len(body.password) < 8:
        raise HTTPException(422, "password must be at least 8 characters")
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "A user with this email already exists")
    from app.core.security import hash_password
    u = User(email=email, name=body.name.strip(), role=body.role,
             password_hash=hash_password(body.password))
    db.add(u)
    db.commit()
    audit(db, user.email, "user_created", target=email, detail=f"role={body.role}")
    return {"id": u.id, "email": u.email, "name": u.name, "role": u.role, "active": u.active}


@router.put("/admin/users/{user_id}", summary="Edit a user's name/role/password (ADMIN)",
            dependencies=[Depends(require_roles("ADMIN"))])
def update_user(user_id: int, body: UserUpdate, db: Session = Depends(get_db),
                user=Depends(require_roles("ADMIN"))):
    u = db.query(User).get(user_id)
    if not u:
        raise HTTPException(404, "User not found")
    changes = []
    if body.role is not None:
        if body.role not in VALID_ROLES:
            raise HTTPException(422, f"role must be one of {sorted(VALID_ROLES)}")
        changes.append(f"role:{u.role}->{body.role}")
        u.role = body.role
    if body.name is not None and body.name.strip():
        changes.append("name")
        u.name = body.name.strip()
    if body.password:
        if len(body.password) < 8:
            raise HTTPException(422, "password must be at least 8 characters")
        from app.core.security import hash_password
        u.password_hash = hash_password(body.password)
        changes.append("password-reset")
    db.commit()
    audit(db, user.email, "user_updated", target=u.email, detail=" ".join(changes))
    return {"id": u.id, "email": u.email, "name": u.name, "role": u.role, "active": u.active}


@router.post("/admin/users/{user_id}/toggle", dependencies=[Depends(require_roles("ADMIN"))])
def toggle_user(user_id: int, db: Session = Depends(get_db), user=Depends(require_roles("ADMIN"))):
    u = db.query(User).get(user_id)
    if not u:
        raise HTTPException(404, "User not found")
    u.active = not u.active
    db.commit()
    audit(db, user.email, "user_toggled", target=u.email, detail=str(u.active))
    return {"email": u.email, "active": u.active}


# ---------------- Audit + system ----------------
@router.get("/admin/audit-logs", dependencies=[Depends(require_roles("ADMIN"))])
def audit_logs(limit: int = 200, db: Session = Depends(get_db)):
    rows = (db.query(AuditLog).order_by(AuditLog.created_at.desc())
            .limit(limit).all())
    return [{"actor": r.actor_email, "action": r.action, "target": r.target,
             "detail": r.detail, "time": r.created_at.isoformat()} for r in rows]


@router.get("/system/health", summary="Health check incl. DB + mode")
def health(db: Session = Depends(get_db)):
    try:
        db.query(User).count()
        db_ok = True
    except Exception:
        db_ok = False
    return {"status": "ok" if db_ok else "degraded",
            "database": "connected" if db_ok else "unavailable",
            "mode": "DEMO" if settings.is_demo else "LIVE",
            "app_env": settings.app_env,
            "external_sources": {"satellite_api": bool(settings.satellite_api_url),
                                 "ais_api": bool(settings.ais_api_url),
                                 "weather_api": bool(settings.weather_api_url)},
            "time": dt.datetime.now(dt.timezone.utc).isoformat()}
