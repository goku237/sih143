"""Vessel & AIS endpoints (§14, §20, §31)."""
import csv
import io
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import audit, current_user, require_roles
from app.core.database import get_db
from app.models.models import AISPosition, Vessel

router = APIRouter(prefix="/api/vessels", tags=["vessels"])
ais_router = APIRouter(prefix="/api/ais", tags=["ais"])

REQUIRED_CANONICAL = {"timestamp", "mmsi", "latitude", "longitude"}

# MarineCadastre (AccessAIS) column normalization — see docs/datasets.md
MC_ALIASES = {
    "basedatetime": "timestamp", "mmsi": "mmsi", "lat": "latitude",
    "lon": "longitude", "sog": "speed", "cog": "course",
    "heading": "heading", "vesselname": "vessel_name", "imo": "imo",
    "vesseltype": "vessel_type",
}


def _normalize_columns(fieldnames: list[str]) -> tuple[dict[str, str], list[str]]:
    """Returns (rename_map, canonical_names). Accepts MarineCadastre or generic CSVs."""
    rename, canon = {}, []
    for f in fieldnames or []:
        key = MC_ALIASES.get(f.strip().lower(), f.strip().lower())
        rename[f] = key
        canon.append(key)
    return rename, canon


def _vdict(v: Vessel):
    return {"id": v.id, "mmsi": v.mmsi, "imo": v.imo, "name": v.name,
            "type": v.vessel_type, "flag": v.flag, "length_m": v.length_m,
            "beam_m": v.beam_m, "destination": v.destination}


@router.get("", summary="List vessels")
def list_vessels(db: Session = Depends(get_db), search: str | None = None,
                 type_: str | None = None):
    q = db.query(Vessel)
    if search:
        like = f"%{search}%"
        q = q.filter(Vessel.name.ilike(like) | Vessel.mmsi.ilike(like))
    if type_:
        q = q.filter(Vessel.vessel_type.ilike(f"%{type_}%"))
    return [_vdict(v) for v in q.order_by(Vessel.name).all()]


@router.get("/{vessel_id}", summary="Vessel detail with latest position (§20)")
def vessel_detail(vessel_id: int, db: Session = Depends(get_db)):
    v = db.query(Vessel).get(vessel_id)
    if not v:
        raise HTTPException(404, "Vessel not found")
    last = (db.query(AISPosition).filter(AISPosition.vessel_id == v.id)
            .order_by(AISPosition.timestamp.desc()).first())
    d = _vdict(v)
    if last:
        d["last_position"] = {
            "latitude": last.latitude, "longitude": last.longitude,
            "timestamp": last.timestamp.isoformat(), "speed_kn": last.speed_kn,
            "course_deg": last.course_deg, "heading_deg": last.heading_deg,
            "nav_status": v.nav_status}
    return d


@router.get("/{vessel_id}/trajectory", summary="Full AIS trajectory for map playback")
def trajectory(vessel_id: int, limit: int = 2000, db: Session = Depends(get_db)):
    rows = (db.query(AISPosition).filter(AISPosition.vessel_id == vessel_id)
            .order_by(AISPosition.timestamp).limit(limit).all())
    return {"type": "LineString",
            "coordinates": [[p.longitude, p.latitude] for p in rows],
            "points": [{"time": p.timestamp.isoformat(), "lat": p.latitude,
                        "lon": p.longitude, "speed_kn": p.speed_kn,
                        "course_deg": p.course_deg} for p in rows]}


@ais_router.post("/upload", summary="Upload AIS CSV (§31)",
                 dependencies=[Depends(require_roles("ANALYST", "ADMIN"))])
async def upload_ais(file: UploadFile, db: Session = Depends(get_db),
                     user=Depends(current_user)):
    raw = await file.read()
    if len(raw) > 20 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 20 MB)")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(422, "File must be UTF-8 CSV")
    reader = csv.DictReader(io.StringIO(text))
    rename, canon = _normalize_columns(reader.fieldnames)
    missing = REQUIRED_CANONICAL - set(canon)
    if missing:
        raise HTTPException(422, f"CSV missing required fields: {sorted(missing)}. "
                                 f"Accepted formats: generic (timestamp,mmsi,latitude,longitude) "
                                 f"or MarineCadastre AccessAIS (MMSI,BaseDateTime,LAT,LON,...).")

    inserted, errors = 0, []
    vessels_cache = {v.mmsi: v for v in db.query(Vessel)}
    for i, raw_row in enumerate(reader, start=2):  # header is line 1
        row = {rename.get(k, k): v for k, v in raw_row.items() if k is not None}
        try:
            mmsi = str(row["mmsi"]).strip()
            ts = datetime.fromisoformat(row["timestamp"].strip().replace("Z", "+00:00"))
            lat, lon = float(row["latitude"]), float(row["longitude"])
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                raise ValueError("lat/lon out of range")
            if mmsi not in vessels_cache:
                name = (row.get("vessel_name") or "").strip() or f"Unknown-{mmsi}"
                v = Vessel(mmsi=mmsi, name=name,
                           imo=(row.get("imo") or None) or None,
                           vessel_type=(row.get("vessel_type") or "Unknown").strip())
                db.add(v)
                db.flush()
                vessels_cache[mmsi] = v
            db.add(AISPosition(
                vessel_id=vessels_cache[mmsi].id, mmsi=mmsi, timestamp=ts,
                latitude=lat, longitude=lon,
                speed_kn=float(row.get("speed") or 0),
                course_deg=float(row.get("course") or 0),
                heading_deg=float(row.get("heading") or 0)))
            inserted += 1
        except Exception as e:
            errors.append({"line": i, "error": str(e)})
    db.commit()
    audit(db, user.email, "ais_upload", target=file.filename,
          detail=f"inserted={inserted} errors={len(errors)}")
    return {"status": "ok" if inserted else "failed", "inserted": inserted,
            "errors": errors[:25], "total_errors": len(errors)}
