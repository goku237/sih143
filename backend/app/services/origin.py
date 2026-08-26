"""Origin reconstruction (Feature 3) — backward trajectory analysis + what-if simulation.

Uses SIMULATED environmental data (sinusoidal wind + Ekman-like current approximation
for the Indian Ocean). Clearly labeled as demo/synthetic — real implementations would
ingest ERA5 wind fields and HYCOM/OSCAR ocean current data.

Hindcasting: traces slick centroid backward in time using observed drift + environmental
forcing to estimate probable release location and time window.
"""
import math
import datetime as dt
from dataclasses import dataclass, field

from app.services.geospatial import haversine_km, bearing_deg, destination_point


@dataclass
class HindcastStep:
    lat: float
    lon: float
    time: dt.datetime
    wind_dir_deg: float
    wind_speed_kn: float
    current_dir_deg: float
    current_speed_kn: float
    cumulative_distance_km: float


@dataclass
class OriginResult:
    origin_lat: float
    origin_lon: float
    release_earliest: dt.datetime
    release_latest: dt.datetime
    confidence: str  # HIGH | MEDIUM | LOW
    steps: list[HindcastStep]
    origin_region: list[list[float]]  # polygon ring [[lat, lon], ...]
    method_notes: str


def _simulated_wind(lat: float, lon: float, t: dt.datetime) -> tuple[float, float]:
    """Simulated wind for Indian Ocean — sinusoidal seasonal pattern + longitude shift.
    Returns (direction_deg, speed_kn). Demo data only."""
    day_of_year = t.timetuple().tm_yday
    # Southwest monsoon pattern (June-September): westerly winds 15-25 kn
    monsoon_factor = max(0, math.sin(math.radians((day_of_year - 120) * (360 / 180))))
    base_dir = 250 + 20 * math.sin(math.radians(lon * 2))  # westerly with local variation
    base_speed = 8 + 12 * monsoon_factor + 3 * math.sin(math.radians(day_of_year * 4))
    return base_dir % 360, max(3, base_speed)


def _simulated_current(lat: float, lon: float, t: dt.datetime) -> tuple[float, float]:
    """Simulated ocean current for Indian continental shelf.
    Western boundary current flows south-southwest along the coast.
    Returns (direction_deg, speed_kn). Demo data only."""
    # Coastal current direction varies with latitude
    if lon < 73:
        base_dir = 190 + 15 * math.sin(math.radians(lat * 3))
    else:
        base_dir = 240 + 10 * math.cos(math.radians(lat * 2))
    base_speed = 0.4 + 0.3 * abs(math.sin(math.radians(lat * 5)))
    return base_dir % 360, base_speed


def hindcast_origin(
    spill_lat: float,
    spill_lon: float,
    detected_at: dt.datetime,
    hours_back: float = 72.0,
    step_hours: float = 6.0,
    wind_drift_factor: float = 0.03,
    current_factor: float = 0.4,
) -> OriginResult:
    """Trace slick backward in time to estimate probable release location.

    At each step, we subtract the estimated wind-driven leeway and current advection
    to move from the current position toward the upstream origin. The uncertainty region
    widens with each backward step (accumulated environmental error).

    Args:
        spill_lat, spill_lon: observed centroid of the slick
        detected_at: time of most recent detection
        hours_back: how far back to trace (default 72h = 3 days)
        step_hours: time step resolution (default 6h)
        wind_drift_factor: fraction of wind speed that drives surface oil (default 3%)
        current_factor: weight for current advection (default 0.4)
    """
    steps: list[HindcastStep] = []
    cur_lat, cur_lon = spill_lat, spill_lon
    cur_time = detected_at
    cumulative_km = 0.0

    for i in range(int(hours_back / step_hours)):
        wind_dir, wind_spd = _simulated_wind(cur_lat, cur_lon, cur_time)
        curr_dir, curr_spd = _simulated_current(cur_lat, cur_lon, cur_time)

        # Wind-driven leeway: oil moves ~3% of wind speed in wind direction
        # But wind pushes in the DOWNWIND direction, so backtrack goes UPWIND
        wind_push_km = wind_spd * 1.852 * wind_drift_factor * step_hours
        wind_back_bearing = (wind_dir + 180) % 360  # reverse direction

        # Current advection: oil follows current, so backtrack goes against current
        curr_push_km = curr_spd * 1.852 * step_hours * current_factor
        curr_back_bearing = (curr_dir + 180) % 360  # reverse direction

        # Combined backward displacement
        # Use vector addition of the two backward components
        wx = wind_push_km * math.sin(math.radians(wind_back_bearing))
        wy = wind_push_km * math.cos(math.radians(wind_back_bearing))
        cx = curr_push_km * math.sin(math.radians(curr_back_bearing))
        cy = curr_push_km * math.cos(math.radians(curr_back_bearing))

        total_back_km = math.hypot(wx + cx, wy + cy)
        total_back_bearing = math.degrees(math.atan2(wx + cx, wy + cy)) % 360

        new_lat, new_lon = destination_point(cur_lat, cur_lon, total_back_bearing, total_back_km)
        cumulative_km += total_back_km

        step = HindcastStep(
            lat=round(new_lat, 4),
            lon=round(new_lon, 4),
            time=cur_time,
            wind_dir_deg=round(wind_dir, 1),
            wind_speed_kn=round(wind_spd, 1),
            current_dir_deg=round(curr_dir, 1),
            current_speed_kn=round(curr_spd, 2),
            cumulative_distance_km=round(cumulative_km, 2),
        )
        steps.append(step)
        cur_lat, cur_lon = new_lat, new_lon
        cur_time = cur_time - dt.timedelta(hours=step_hours)

    # Origin region: uncertainty polygon around the back-projected point
    # Uncertainty grows with time: ~1.5 km base + 0.5 km per step
    uncertainty_km = 1.5 + 0.5 * len(steps)
    origin_region = _uncertainty_polygon(cur_lat, cur_lon, uncertainty_km)

    # Release time window: the earliest and latest plausible release times
    # Account for uncertainty: ±1 step on each side
    release_latest = detected_at - dt.timedelta(hours=step_hours)
    release_earliest = cur_time - dt.timedelta(hours=step_hours)

    # Confidence assessment
    if hours_back <= 24:
        confidence = "HIGH"
    elif hours_back <= 48:
        confidence = "MEDIUM"
    else:
        confidence = "LOW"

    notes = (
        f"Hindcast traced {len(steps)} steps ({hours_back}h) back from detection. "
        f"Simulated wind/current data used — NOT operational ocean model output. "
        f"Uncertainty radius: {uncertainty_km:.1f} km. "
        f"Release window: {release_earliest.isoformat()} to {release_latest.isoformat()}."
    )

    return OriginResult(
        origin_lat=round(cur_lat, 4),
        origin_lon=round(cur_lon, 4),
        release_earliest=release_earliest,
        release_latest=release_latest,
        confidence=confidence,
        steps=steps,
        origin_region=origin_region,
        method_notes=notes,
    )


def whatif_simulation(
    release_lat: float,
    release_lon: float,
    release_time: dt.datetime,
    hours_forward: float = 24.0,
    step_hours: float = 6.0,
    wind_drift_factor: float = 0.03,
    current_factor: float = 0.4,
) -> list[HindcastStep]:
    """Forward drift simulation from a hypothetical release point and time.

    Given a vessel's position and time, project where the oil would drift
    to see if it matches the observed slick location.
    """
    steps: list[HindcastStep] = []
    cur_lat, cur_lon = release_lat, release_lon
    cur_time = release_time
    cumulative_km = 0.0

    for i in range(int(hours_forward / step_hours)):
        wind_dir, wind_spd = _simulated_wind(cur_lat, cur_lon, cur_time)
        curr_dir, curr_spd = _simulated_current(cur_lat, cur_lon, cur_time)

        # Forward: oil moves WITH wind and current
        wind_push_km = wind_spd * 1.852 * wind_drift_factor * step_hours
        wx = wind_push_km * math.sin(math.radians(wind_dir))
        wy = wind_push_km * math.cos(math.radians(wind_dir))

        curr_push_km = curr_spd * 1.852 * step_hours * current_factor
        cx = curr_push_km * math.sin(math.radians(curr_dir))
        cy = curr_push_km * math.cos(math.radians(curr_dir))

        total_km = math.hypot(wx + cx, wy + cy)
        bearing = math.degrees(math.atan2(wx + cx, wy + cy)) % 360

        new_lat, new_lon = destination_point(cur_lat, cur_lon, bearing, total_km)
        cumulative_km += total_km

        steps.append(HindcastStep(
            lat=round(new_lat, 4),
            lon=round(new_lon, 4),
            time=cur_time,
            wind_dir_deg=round(wind_dir, 1),
            wind_speed_kn=round(wind_spd, 1),
            current_dir_deg=round(curr_dir, 1),
            current_speed_kn=round(curr_spd, 2),
            cumulative_distance_km=round(cumulative_km, 2),
        ))
        cur_lat, cur_lon = new_lat, new_lon
        cur_time = cur_time + dt.timedelta(hours=step_hours)

    return steps


def compute_match_score(
    simulated_end_lat: float,
    simulated_end_lon: float,
    observed_lat: float,
    observed_lon: float,
    uncertainty_km: float,
) -> float:
    """Score 0-1: how well a forward simulation matches observed slick position."""
    dist = haversine_km(simulated_end_lat, simulated_end_lon, observed_lat, observed_lon)
    if dist <= uncertainty_km:
        return 1.0
    # Decay: score drops to 0 at 3x the uncertainty radius
    return max(0.0, 1.0 - (dist - uncertainty_km) / (uncertainty_km * 2))


def _uncertainty_polygon(lat: float, lon: float, radius_km: float, points: int = 16) -> list[list[float]]:
    """Generate an irregular uncertainty polygon around a point."""
    ring = []
    for i in range(points):
        angle = 2 * math.pi * i / points
        # Add slight irregularity
        r = radius_km * (0.85 + 0.3 * math.sin(angle * 3 + lat))
        bearing = math.degrees(angle)
        p_lat, p_lon = destination_point(lat, lon, bearing, r)
        ring.append([round(p_lat, 4), round(p_lon, 4)])
    return ring
