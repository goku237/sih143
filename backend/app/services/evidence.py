"""Evidence chain construction (§21-22). Every item carries source, timestamp,
value, confidence and a plain-language explanation."""
import datetime as dt


def build_evidence_chain(incident, detection, drift, candidates: list[dict]) -> list[dict]:
    """Returns ordered evidence items for an incident."""
    items: list[dict] = []
    det_time = detection.detected_at

    items.append({
        "category": "SATELLITE", "source": "Sentinel-1 SAR (demo)",
        "timestamp": det_time, "value": f"Slick detected, area {detection.area_km2:.1f} km², "
                                        f"confidence {detection.confidence:.0%}",
        "confidence": "HIGH" if detection.confidence >= 0.85 else "MEDIUM",
        "explanation": "SAR imagery shows dark slick signature; wind-lows verified to reduce look-alike risk.",
    })
    items.append({
        "category": "SPATIAL", "source": "Geospatial engine",
        "timestamp": det_time,
        "value": f"Centroid {detection.centroid_lat:.3f}, {detection.centroid_lon:.3f}; "
                 f"nearest coastline {incident.notes.get('coast_km', 'n/a') if isinstance(incident.notes, dict) else 'n/a'} km",
        "confidence": "HIGH",
        "explanation": "Spill localized from segmentation mask centroid with geodesic conversion.",
    })
    if drift:
        items.append({
            "category": "ENVIRONMENTAL", "source": "Demo wind/current feed",
            "timestamp": det_time,
            "value": f"Drift {drift.direction_deg:.0f}° at {drift.speed_kmh:.1f} km/h (estimate)",
            "confidence": drift.confidence.upper() if isinstance(drift.confidence, str) else "MEDIUM",
            "explanation": "Simplified operational drift estimate — not full ocean modeling.",
        })

    # AIS + temporal evidence per candidate
    for c in sorted(candidates, key=lambda x: -x["score"])[:4]:
        v = c["vessel"]
        items.append({
            "category": "AIS", "source": "Demo AIS feed",
            "timestamp": c.get("closest_time"),
            "value": f"{v['name']} ({v['mmsi']}) closest approach "
                     f"{c.get('min_distance_km', 0):.1f} km from spill",
            "confidence": c.get("ais_confidence", "MEDIUM"),
            "explanation": "Position reconstructed from AIS track within candidate radius.",
        })
        items.append({
            "category": "TEMPORAL", "source": "Correlation engine",
            "timestamp": c.get("closest_time"),
            "value": f"Time difference vs detection: {c.get('minutes_from_detection', 0):.0f} min",
            "confidence": "HIGH" if abs(c.get("minutes_from_detection", 999)) < 60 else "LOW",
            "explanation": "Temporal alignment between vessel presence and satellite acquisition.",
        })
    return items


def build_chain_timeline(events: list[dict]) -> list[dict]:
    """Sorts raw events [(time, label, detail)] into the visual evidence chain."""
    def key(e):
        t = e.get("time")
        if isinstance(t, dt.datetime):
            return t
        try:
            return dt.datetime.fromisoformat(str(t))
        except Exception:
            return dt.datetime.min.replace(tzinfo=dt.timezone.utc)
    return sorted(events, key=key)


def confidence_band(value: float) -> str:
    return "HIGH" if value >= 0.8 else "MEDIUM" if value >= 0.5 else "LOW"
