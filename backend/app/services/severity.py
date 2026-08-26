"""Operational severity classification (§10).
Transparent weighted score — NOT scientifically validated; labeled 'Operational severity score'."""
from app.services import geospatial as geo

DEFAULT_FACTORS = {
    "area": 0.30,
    "confidence": 0.15,
    "coastline_proximity": 0.20,
    "protected_area_proximity": 0.10,
    "shipping_lane_proximity": 0.10,
    "environmental_sensitivity": 0.15,
}

# Demo protected areas (Indian EEZ context — demo data)
DEMO_PROTECTED_AREAS = [
    {"name": "Gulf of Kutch Marine NP", "lat": 22.60, "lon": 69.60},
    {"name": "Malvan Marine Sanctuary", "lat": 16.05, "lon": 73.46},
    {"name": "Gulf of Mannar Biosphere", "lat": 9.10, "lon": 79.30},
]


def classify_severity(lat: float, lon: float, area_km2: float, confidence: float,
                      weights: dict | None = None) -> dict:
    w = {**DEFAULT_FACTORS, **(weights or {})}
    coast_km, _ = geo.nearest_coastline_km(lat, lon)
    lane_km, lane_name = geo.nearest_shipping_lane_km(lat, lon)
    pa_km, pa_name = min(
        ((geo.haversine_km(lat, lon, p["lat"], p["lon"]), p["name"]) for p in DEMO_PROTECTED_AREAS),
        key=lambda t: t[0],
    )

    factors = {
        "area": _clamp(area_km2 / 50.0),                       # 50 km² saturates
        "confidence": _clamp(confidence),
        "coastline_proximity": _clamp(1.0 - coast_km / 100.0), # <100 km scales
        "protected_area_proximity": _clamp(1.0 - pa_km / 150.0),
        "shipping_lane_proximity": _clamp(1.0 - lane_km / 80.0),
        "environmental_sensitivity": 0.5,                      # default baseline (demo)
    }
    score = sum(factors[k] * v for k, v in w.items()) * 100
    level = "CRITICAL" if score >= 75 else "HIGH" if score >= 55 else "MEDIUM" if score >= 35 else "LOW"
    return {
        "score": round(score, 1),
        "level": level,
        "factors": factors,
        "weights": w,
        "context": {
            "nearest_coastline_km": round(coast_km, 1),
            "nearest_shipping_lane": lane_name,
            "nearest_lane_km": round(lane_km, 1),
            "nearest_protected_area": pa_name,
            "nearest_protected_km": round(pa_km, 1),
            "note": "Operational severity score — not a scientifically validated index.",
        },
    }


def _clamp(x: float) -> float:
    return max(0.0, min(1.0, x))
