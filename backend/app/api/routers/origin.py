"""Origin reconstruction endpoints — backward trajectory (hindcasting) + what-if simulation."""
import datetime as dt
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import audit, require_roles
from app.core.database import get_db
from app.models.models import Incident, OriginReconstruction, Vessel, AISPosition
from app.services.origin import hindcast_origin, whatif_simulation, compute_match_score
from app.services.geospatial import haversine_km

router = APIRouter(prefix="/api/origin", tags=["origin"])


class WhatIfRequest(BaseModel):
    vessel_id: int
    release_lat: float = Field(ge=-90, le=90)
    release_lon: float = Field(ge=-180, le=180)
    release_time: str  # ISO format
    hours_forward: float = Field(default=24.0, ge=1, le=72)
    incident_id: int | None = None  # for match scoring


@router.post("/reconstruct/{incident_id}",
             summary="Run backward trajectory analysis to estimate spill origin",
             dependencies=[Depends(require_roles("ANALYST", "ADMIN"))])
def reconstruct_origin(incident_id: int, hours_back: float = 72.0,
                       db: Session = Depends(get_db),
                       user=Depends(require_roles("ANALYST", "ADMIN"))):
    inc = db.query(Incident).get(incident_id)
    if not inc:
        raise HTTPException(404, "Incident not found")

    result = hindcast_origin(
        spill_lat=inc.latitude,
        spill_lon=inc.longitude,
        detected_at=inc.detected_at,
        hours_back=hours_back,
    )

    # Store result
    existing = db.query(OriginReconstruction).filter_by(incident_id=inc.id).first()
    if existing:
        db.delete(existing)
        db.flush()

    rec = OriginReconstruction(
        incident_id=inc.id,
        origin_lat=result.origin_lat,
        origin_lon=result.origin_lon,
        release_earliest=result.release_earliest,
        release_latest=result.release_latest,
        origin_region_geojson={
            "type": "Polygon",
            "coordinates": [[[lon, lat] for lat, lon in result.origin_region]],
        },
        confidence=result.confidence,
        method_notes=result.method_notes,
        trajectory_steps=[
            {"lat": s.lat, "lon": s.lon, "time": s.time.isoformat(),
             "wind_dir": s.wind_dir_deg, "wind_speed_kn": s.wind_speed_kn,
             "current_dir": s.current_dir_deg, "current_speed_kn": s.current_speed_kn,
             "cumulative_km": s.cumulative_distance_km}
            for s in result.steps
        ],
    )
    db.add(rec)
    db.commit()
    audit(db, user.email, "origin_reconstruct", target=inc.incident_code,
          detail=f"hours_back={hours_back}")

    return {
        "incident": inc.incident_code,
        "origin_lat": result.origin_lat,
        "origin_lon": result.origin_lon,
        "release_earliest": result.release_earliest.isoformat(),
        "release_latest": result.release_latest.isoformat(),
        "confidence": result.confidence,
        "origin_region": result.origin_region,
        "trajectory_steps": [
            {"lat": s.lat, "lon": s.lon, "time": s.time.isoformat(),
             "wind_dir": s.wind_dir_deg, "wind_speed_kn": s.wind_speed_kn,
             "current_dir": s.current_dir_deg, "current_speed_kn": s.current_speed_kn,
             "cumulative_km": s.cumulative_distance_km}
            for s in result.steps
        ],
        "method_notes": result.method_notes,
        "disclaimer": (
            "Origin reconstruction uses SIMULATED environmental data (sinusoidal wind + "
            "Ekman-like currents). This is a DEMO estimation — real implementations require "
            "ERA5/HYCOM/OSCAR data feeds. Results indicate probable origin region, NOT confirmed source."
        ),
    }


@router.get("/{incident_id}",
            summary="Retrieve stored origin reconstruction for an incident")
def get_origin(incident_id: int, db: Session = Depends(get_db)):
    inc = db.query(Incident).get(incident_id)
    if not inc:
        raise HTTPException(404, "Incident not found")

    rec = db.query(OriginReconstruction).filter_by(incident_id=inc.id).first()
    if not rec:
        return {"incident": inc.incident_code, "reconstructed": False,
                "message": "No origin reconstruction yet. Run reconstruction first."}

    return {
        "incident": inc.incident_code,
        "reconstructed": True,
        "origin_lat": rec.origin_lat,
        "origin_lon": rec.origin_lon,
        "release_earliest": rec.release_earliest.isoformat(),
        "release_latest": rec.release_latest.isoformat(),
        "confidence": rec.confidence,
        "origin_region": rec.origin_region_geojson,
        "trajectory_steps": rec.trajectory_steps,
        "method_notes": rec.method_notes,
        "disclaimer": (
            "Origin reconstruction uses SIMULATED environmental data. "
            "Results indicate probable origin region, NOT confirmed source."
        ),
    }


@router.post("/whatif", summary="Run what-if forward drift simulation")
def run_whatif(req: WhatIfRequest, db: Session = Depends(get_db)):
    try:
        release_time = dt.datetime.fromisoformat(req.release_time.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(400, "Invalid release_time format. Use ISO 8601.")

    vessel = db.query(Vessel).get(req.vessel_id)
    vessel_name = vessel.name if vessel else f"Vessel #{req.vessel_id}"

    steps = whatif_simulation(
        release_lat=req.release_lat,
        release_lon=req.release_lon,
        release_time=release_time,
        hours_forward=req.hours_forward,
    )

    result = {
        "vessel_id": req.vessel_id,
        "vessel_name": vessel_name,
        "release_lat": req.release_lat,
        "release_lon": req.release_lon,
        "release_time": release_time.isoformat(),
        "hours_forward": req.hours_forward,
        "trajectory_steps": [
            {"lat": s.lat, "lon": s.lon, "time": s.time.isoformat(),
             "cumulative_km": s.cumulative_distance_km}
            for s in steps
        ],
        "final_lat": steps[-1].lat if steps else req.release_lat,
        "final_lon": steps[-1].lon if steps else req.release_lon,
        "total_drift_km": steps[-1].cumulative_distance_km if steps else 0,
        "match_score": None,
        "disclaimer": (
            "What-if simulation uses SIMULATED environmental data. "
            "This is a DEMO tool for investigative hypothesis testing."
        ),
    }

    # If an incident is provided, compute match score
    if req.incident_id:
        inc = db.query(Incident).get(req.incident_id)
        if inc and steps:
            score = compute_match_score(
                steps[-1].lat, steps[-1].lon,
                inc.latitude, inc.longitude,
                uncertainty_km=3.0,
            )
            result["match_score"] = round(score, 3)
            result["observed_lat"] = inc.latitude
            result["observed_lon"] = inc.longitude
            result["distance_to_observed_km"] = round(
                haversine_km(steps[-1].lat, steps[-1].lon, inc.latitude, inc.longitude), 2)

    return result
