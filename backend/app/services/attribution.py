"""Attribution Scoring Engine — the core differentiator (§16).
NEVER 'nearest vessel = culprit'. Ten transparent factors + uncertainty penalties,
all configurable via admin settings. Output is 'attribution likelihood' /
'investigation priority', never guilt."""
from dataclasses import dataclass

from app.services import geospatial as geo
from app.services.drift import DriftEstimate, drift_compatibility_score

DEFAULT_WEIGHTS = {
    "spatial": 0.20,
    "temporal": 0.20,
    "trajectory": 0.15,
    "drift": 0.15,
    "direction": 0.10,
    "speed": 0.05,
    "residence": 0.05,
    "historical_route": 0.05,
    "behavior": 0.05,
}

FACTOR_LABELS = {
    "spatial": ("Spatial proximity", "Distance from spill at detection time"),
    "temporal": ("Temporal proximity", "Time alignment between vessel presence and detection"),
    "trajectory": ("Trajectory intersection", "Track passing through the spill corridor"),
    "drift": ("Drift compatibility", "Course alignment with estimated spill movement"),
    "direction": ("Direction compatibility", "Heading consistent with slick elongation"),
    "speed": ("Speed compatibility", "Speed profile plausible for a discharging vessel"),
    "residence": ("Residence time", "Duration spent inside the candidate radius"),
    "historical_route": ("Historical route consistency", "Route regularity in this corridor"),
    "behavior": ("Behavior anomaly", "AIS anomalies: loitering, AIS gaps, course reversals"),
}


@dataclass
class CandidateContext:
    """Everything the engine needs about one vessel near one spill."""
    mmsi: str
    positions: list          # [(datetime, lat, lon, speed_kn, course_deg)]
    distance_at_detection_km: float
    minutes_from_detection: float   # signed; negative = before detection
    residence_minutes: float
    min_distance_km: float
    avg_course_deg: float
    avg_speed_kn: float
    ais_gap_count: int       # suspicious transmission gaps
    course_reversals: int
    route_consistency: float # 0..1 historical regularity on this corridor
    track_points: list[tuple[float, float]]


def score_candidate(ctx: CandidateContext, spill_lat: float, spill_lon: float,
                    drift: DriftEstimate | None, weights: dict | None = None) -> dict:
    w = {**DEFAULT_WEIGHTS, **(weights or {})}

    # A. Spatial proximity — exponential falloff, not a cliff
    spatial = _exp_decay(ctx.distance_at_detection_km, 12)

    # B. Temporal proximity — peak at t=0, ±3h window
    temporal = _exp_decay(abs(ctx.minutes_from_detection), 90)

    # C. Trajectory intersection — did any track segment pass within corridor?
    traj_hits = sum(
        1 for p in ctx.track_points if geo.haversine_km(p[0], p[1], spill_lat, spill_lon) < 15
    )
    trajectory = min(1.0, traj_hits / max(len(ctx.track_points) * 0.25, 1))

    # D. Drift compatibility
    drift_score = (
        drift_compatibility_score(drift, ctx.avg_course_deg, ctx.track_points[len(ctx.track_points) // 2])
        if drift and len(ctx.track_points) >= 2 else 0.5
    )

    # E. Direction compatibility vs drift direction
    direction = (
        max(0.0, 1.0 - abs((ctx.avg_course_deg - drift.direction_deg + 180) % 360 - 180) / 120)
        if drift else 0.5
    )

    # F. Speed compatibility — discharge typically 4-14 kn
    s = ctx.avg_speed_kn
    speed = 1.0 if 4 <= s <= 14 else max(0.0, 1.0 - abs(s - 9) / 9)

    # G. Residence time
    residence = _clamp01(ctx.residence_minutes / 45)

    # H. Historical route consistency
    historical = _clamp01(ctx.route_consistency)

    # I. Behavior anomaly (higher anomaly => higher factor)
    behavior = _clamp01(0.35 * ctx.ais_gap_count + 0.30 * ctx.course_reversals +
                        0.2 * (1 if ctx.avg_speed_kn < 3 and ctx.residence_minutes > 20 else 0))

    raw = {
        "spatial": round(spatial, 4), "temporal": round(temporal, 4),
        "trajectory": round(trajectory, 4), "drift": round(drift_score, 4),
        "direction": round(direction, 4), "speed": round(speed, 4),
        "residence": round(residence, 4), "historical_route": round(historical, 4),
        "behavior": round(behavior, 4),
    }

    base = sum(raw[k] * w[k] for k in DEFAULT_WEIGHTS)

    # Uncertainty penalties (§16): poor AIS coverage / extreme distances reduce confidence
    penalties = {}
    if ctx.ais_gap_count >= 2:
        penalties["ais_gaps"] = 0.06 * ctx.ais_gap_count
    if ctx.distance_at_detection_km > 40:
        penalties["distant_detection"] = 0.05
    if abs(ctx.minutes_from_detection) > 150:
        penalties["weak_temporal_link"] = 0.05
    total = max(0.0, min(1.0, base - sum(penalties.values())))

    explanation = build_explanation(ctx, raw, penalties, total)
    return {
        "score": round(total * 100, 1),
        "raw_factors": raw,
        "weighted": {k: round(raw[k] * w[k], 4) for k in raw},
        "weights_used": w,
        "penalties": penalties,
        "factor_labels": FACTOR_LABELS,
        "explanation": explanation,
    }


def band(score: float) -> str:
    return "HIGH" if score >= 70 else "MEDIUM" if score >= 45 else "LOW"


def build_explanation(ctx: CandidateContext, raw: dict, penalties: dict, total: float) -> list[str]:
    reasons = []
    d = ctx.distance_at_detection_km
    dtm = ctx.minutes_from_detection
    when = f"{abs(dtm):.0f} min {'before' if dtm < 0 else 'after'}" if dtm != 0 else "at"
    if raw["spatial"] > 0.6:
        reasons.append(f"Vessel was {d:.1f} km from the spill at detection time")
    elif raw["spatial"] < 0.25:
        reasons.append(f"Distant at detection ({d:.1f} km) — weak spatial link")
    if raw["temporal"] > 0.6:
        reasons.append(f"AIS position recorded {when} satellite detection — strong temporal alignment")
    elif raw["temporal"] < 0.2:
        reasons.append(f"Presence {when} detection is temporally inconsistent")
    if raw["trajectory"] > 0.55:
        reasons.append("Trajectory intersects the spill corridor")
    elif raw["trajectory"] < 0.25:
        reasons.append("Trajectory does not pass through the spill area")
    if raw["drift"] > 0.55:
        reasons.append("Course broadly aligned with estimated slick drift direction")
    if ctx.residence_minutes > 15:
        reasons.append(f"Remained within candidate radius for ~{ctx.residence_minutes:.0f} minutes")
    if ctx.ais_gap_count:
        reasons.append(f"{ctx.ais_gap_count} AIS transmission gap(s) detected — flagged for review")
    if ctx.course_reversals >= 2:
        reasons.append("Multiple course reversals suggest loitering behavior")
    if penalties:
        reasons.append("Score reduced by uncertainty penalties: " + ", ".join(sorted(penalties)))
    reasons.append("Attribution likelihood indicates investigation priority only — not proof of responsibility.")
    return reasons


def _exp_decay(x: float, scale: float) -> float:
    import math
    return math.exp(-x / scale)


def _clamp01(x: float) -> float:
    return max(0.0, min(1.0, x))
