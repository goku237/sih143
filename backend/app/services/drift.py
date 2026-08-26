"""Simplified operational drift estimation (§13).
NOT a physical ocean model — wind-driven leeway + current advection heuristic,
clearly labeled as an estimate. Advanced ocean models can be plugged in later."""
from dataclasses import dataclass, asdict

from app.services.geospatial import destination_point, bearing_deg


@dataclass
class DriftEstimate:
    movement_km: float
    direction_deg: float
    speed_kmh: float
    projected_lat: float
    projected_lon: float
    uncertainty_radius_km: float
    corridor: list          # polygon of the uncertainty corridor (GeoJSON-ready ring)
    confidence: str         # HIGH | MEDIUM | LOW


def estimate_drift(
    prev: tuple[float, float],
    curr: tuple[float, float],
    hours_elapsed: float,
    wind_dir_deg: float = 0.0,
    wind_speed_kn: float = 0.0,
    current_dir_deg: float | None = None,
    current_speed_kn: float = 0.0,
) -> DriftEstimate:
    """Observed centroid displacement + environmental consistency check."""
    move_km = _dist(prev, curr)
    direction = bearing_deg(prev[0], prev[1], curr[0], curr[1])
    speed_kmh = move_km / max(hours_elapsed, 1e-6)

    # Wind-driven leeway ≈ 3% of wind speed (operational rule of thumb)
    wind_push_kmh = wind_speed_kn * 1.852 * 0.03 if wind_speed_kn else 0.0

    # Project forward 6h using observed drift blended with wind/current forcing
    proj_heading = direction
    proj_speed = speed_kmh * 0.7 + wind_push_kmh * 0.3
    if current_dir_deg is not None and current_speed_kn:
        cur_kmh = current_speed_kn * 1.852
        proj_speed = proj_speed * 0.6 + cur_kmh * 0.4
    plat, plon = destination_point(curr[0], curr[1], proj_heading, proj_speed * 6)

    # Uncertainty grows with elapsed time and missing environmental data
    base_uncertainty = 1.5 + 0.35 * hours_elapsed
    if current_dir_deg is None:
        base_uncertainty *= 1.5
    confidence = "HIGH" if hours_elapsed <= 6 else ("MEDIUM" if hours_elapsed <= 18 else "LOW")

    # Corridor: widening band from previous to projected position
    corridor = _corridor(prev, (plat, plon), base_uncertainty)

    return DriftEstimate(
        movement_km=round(move_km, 2),
        direction_deg=round(direction, 1),
        speed_kmh=round(speed_kmh, 2),
        projected_lat=round(plat, 4),
        projected_lon=round(plon, 4),
        uncertainty_radius_km=round(base_uncertainty, 2),
        corridor=corridor,
        confidence=confidence,
    )


def drift_compatibility_score(
    est: DriftEstimate, vessel_course_deg: float, vessel_pos: tuple[float, float]
) -> float:
    """0..1 score: how well a vessel's course aligns with estimated spill movement,
    and whether its position falls inside the plausible upstream corridor."""
    ang_diff = abs((vessel_course_deg - est.direction_deg + 180) % 360 - 180)
    angle_score = max(0.0, 1.0 - ang_diff / 90.0)
    d_upstream = _dist(vessel_pos, (est.projected_lat, est.projected_lon))
    pos_score = max(0.0, 1.0 - d_upstream / (est.uncertainty_radius_km * 4))
    return round(0.6 * angle_score + 0.4 * pos_score, 4)


def _corridor(a: tuple[float, float], b: tuple[float, float], half_width_km: float) -> list:
    import math
    brg = bearing_deg(a[0], a[1], b[0], b[1])
    perp = (brg + 90) % 360
    lat_a1, lon_a1 = destination_point(a[0], a[1], perp, -half_width_km)
    lat_a2, lon_a2 = destination_point(a[0], a[1], perp, half_width_km)
    lat_b2, lon_b2 = destination_point(b[0], b[1], perp, half_width_km)
    lat_b1, lon_b1 = destination_point(b[0], b[1], perp, -half_width_km)
    return [[lat_a1, lon_a1], [lat_a2, lon_a2], [lat_b2, lon_b2], [lat_b1, lon_b1]]


def _dist(a, b) -> float:
    from app.services.geospatial import haversine_km
    return haversine_km(a[0], a[1], b[0], b[1])
