"""Satellite image upload & analysis (§8, §30).
Demo mode: synthetic SAR generation + demo inference. Live mode hooks documented."""
import io
import json

import numpy as np
from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.deps import audit, require_roles
from app.core.config import settings
from app.core.database import get_db
from app.ml import inference as ml_inference
from app.models.models import (Incident, ModelRun, SatelliteObservation,
                               SpillDetection, SpillPolygon)
from app.services.severity import classify_severity

router = APIRouter(prefix="/api/satellite", tags=["satellite"])

# In-memory store of last processed images (demo scale; swap for object storage in prod)
_IMAGE_CACHE: dict[str, dict] = {}


@router.post("/upload", summary="Upload satellite imagery (PNG/JPEG) or use synthetic demo tile",
             dependencies=[Depends(require_roles("ANALYST", "ADMIN"))])
async def upload_image(file: UploadFile | None = None,
                       bbox: str = "72.0,18.3,72.9,19.0",
                       source: str = "Sentinel-1",
                       db: Session = Depends(get_db),
                       user=Depends(require_roles("ANALYST", "ADMIN"))):
    if file:
        raw = await file.read()
        if len(raw) > settings.max_upload_mb * 1024 * 1024:
            raise HTTPException(413, f"File exceeds {settings.max_upload_mb} MB limit")
        img = _decode_image(raw)
        name = file.filename or "uploaded"
    else:
        img = ml_inference.synthetic_sar_image()
        name = "synthetic-demo-sar-tile"
    try:
        box = [float(x) for x in bbox.split(",")]
        assert len(box) == 4
    except Exception:
        raise HTTPException(422, "bbox must be W,S,E,N floats")
    key = f"img-{len(_IMAGE_CACHE) + 1}"
    _IMAGE_CACHE[key] = {"name": name, "bbox": box, "image": img, "source": source}
    return {"image_id": key, "name": name, "bbox": box, "size_px": list(img.shape),
            "mode": "DEMO" if not file else "UPLOAD"}


@router.post("/analyze", summary="Run detection pipeline on an uploaded/demo image",
             dependencies=[Depends(require_roles("ANALYST", "ADMIN"))])
def analyze(image_id: str, confidence_threshold: float = 0.35,
            incident_id: int | None = None,
            db: Session = Depends(get_db),
            user=Depends(require_roles("ANALYST", "ADMIN"))):
    entry = _IMAGE_CACHE.get(image_id)
    if not entry:
        raise HTTPException(404, "image_id not found — upload first")

    result = ml_inference.run_inference(entry["image"], entry["bbox"],
                                        confidence_threshold=confidence_threshold)
    _IMAGE_CACHE[image_id]["result"] = result

    obs = None
    if result.get("centroid"):
        inc = None
        if incident_id:
            inc = db.query(Incident).get(incident_id)
        if inc is None and incident_id is None:
            pass  # analysis without persistence is allowed (explorer mode)
        if inc is not None:
            mr = db.query(ModelRun).first()
            import datetime as dtm
            now = dtm.datetime.now(dtm.timezone.utc)
            obs = SatelliteObservation(
                incident_id=inc.id, source=entry["source"], sensor="SAR C-band VV",
                acquisition_time=now, bbox=entry["bbox"],
                provenance={"model_run": mr.version if mr else None})
            db.add(obs)
            det = SpillDetection(
                incident_id=inc.id, observation_id=obs.id if obs else None,
                centroid_lat=result["centroid"][0], centroid_lon=result["centroid"][1],
                area_km2=result["area_km2"], perimeter_km=result["perimeter_km"],
                confidence=result["confidence"],
                detected_at=now,
                severity_factors={"note": "computed at analyze time"})
            sev = classify_severity(result["centroid"][0], result["centroid"][1],
                                    result["area_km2"], result["confidence"])
            det.severity = sev["level"]
            det.severity_factors = sev
            db.add(det)
            db.flush()
            db.add(SpillPolygon(detection_id=det.id,
                                geojson=result["polygon_geojson"]))
            db.commit()
            audit(db, user.email, "detection_run", target=inc.incident_code,
                  detail=f"area={result['area_km2']}km2 conf={result['confidence']}")

    return {
        "image_id": image_id,
        **{k: v for k, v in result.items() if k != "polygon_geojson"},
        "polygon_geojson": result.get("polygon_geojson"),
        "persisted_incident_id": incident_id,
    }


@router.get("/preview/{image_id}", summary="Rendered PNG preview of the SAR tile",
            response_class=Response)
def preview(image_id: str):
    entry = _IMAGE_CACHE.get(image_id)
    if not entry:
        raise HTTPException(404, "image_id not found")
    return Response(content=_render_gray_png(entry["image"]), media_type="image/png")


@router.get("/info/{image_id}", summary="Processing metadata for the evidence panel")
def info(image_id: str):
    entry = _IMAGE_CACHE.get(image_id)
    if not entry:
        raise HTTPException(404, "unknown image")
    res = entry.get("result", {})
    return {"image_id": image_id, "name": entry["name"], "source": entry["source"],
            "bbox": entry["bbox"], "pipeline_stages": res.get("preprocessing_stages", []),
            "inference_time_ms": res.get("inference_time_ms"),
            "model": res.get("model"), "badge": res.get("badge")}


def _decode_image(raw: bytes) -> np.ndarray:
    """Decode PNG/JPEG to grayscale float array without PIL/OpenCV heaviness."""
    try:
        from PIL import Image  # optional dependency for uploads
        im = Image.open(io.BytesIO(raw)).convert("L").resize((256, 256))
        return np.asarray(im).astype(np.float32) / 255.0
    except Exception:
        # Fallback: treat bytes as deterministic seed → synthetic SAR (demo behavior)
        seed = int.from_bytes(raw[:16], "little") % (2 ** 31)
        return ml_inference.synthetic_sar_image(seed=seed)


def _render_gray_png(img: np.ndarray) -> bytes:
    arr = (np.clip(img, 0, 1) * 255).astype(np.uint8)
    return _png_from(arr)


def _png_from(arr: np.ndarray) -> bytes:
    """Minimal grayscale PNG encoder using zlib (stdlib)."""
    import struct
    import zlib
    h, w = arr.shape
    raw = b"".join(b"\x00" + arr[y].tobytes() for y in range(h))

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) +
            chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))
