"""Geospatial utilities — geodesic math on WGS-84 via haversine.
Uses numpy when available; falls back to pure python. No GDAL required for demo."""
import math

try:
    import numpy as _np
except ImportError:  # pragma: no cover
    _np = None

R_EARTH_KM = 6371.0088


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R_EARTH_KM * math.asin(math.sqrt(a))


def bearing_deg(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def polygon_area_km2(ring: list[tuple[float, float]]) -> float:
    """Spherical excess approximation for [lat, lon] rings."""
    if len(ring) < 3:
        return 0.0
    total = 0.0
    for i in range(len(ring)):
        lat1, lon1 = ring[i]
        lat2, lon2 = ring[(i + 1) % len(ring)]
        total += math.radians(lon2 - lon1) * (
            2 + math.sin(math.radians(lat1)) + math.sin(math.radians(lat2))
        )
    area = abs(total) * R_EARTH_KM ** 2 / 2.0
    return area


def polygon_perimeter_km(ring: list[tuple[float, float]]) -> float:
    per = 0.0
    for i in range(len(ring)):
        lat1, lon1 = ring[i]
        lat2, lon2 = ring[(i + 1) % len(ring)]
        per += haversine_km(lat1, lon1, lat2, lon2)
    return per


def centroid(ring: list[tuple[float, float]]) -> tuple[float, float]:
    lats = [p[0] for p in ring]
    lons = [p[1] for p in ring]
    return sum(lats) / len(lats), sum(lons) / len(lons)


def bbox_of(points: list[tuple[float, float]]) -> list[float]:
    lats = [p[0] for p in points]
    lons = [p[1] for p in points]
    return [min(lons), min(lats), max(lons), max(lats)]  # [W,S,E,N]


# --- Demo reference geography (Indian EEZ context; clearly demo data) ---
DEMO_PORTS = [
    {"name": "Mumbai Port", "lat": 18.944, "lon": 72.835},
    {"name": "JNPT", "lat": 18.949, "lon": 72.951},
    {"name": "Kandla Port", "lat": 23.012, "lon": 70.220},
    {"name": "Kochi Port", "lat": 9.966, "lon": 76.267},
    {"name": "Chennai Port", "lat": 13.093, "lon": 80.307},
    {"name": "Visakhapatnam Port", "lat": 17.687, "lon": 83.285},
]

DEMO_COASTLINE = [
    (21.70, 72.80), (20.50, 72.90), (19.05, 72.85), (18.00, 73.10),
    (16.50, 73.60), (15.00, 74.20), (13.50, 74.90), (12.00, 75.60),
    (10.80, 76.20), (9.90, 76.30),
]

DEMO_SHIPPING_LANES = [
    {"name": "Arabian Sea West-Bound Lane", "points": [(22.5, 69.0), (19.0, 71.0), (15.5, 73.0)]},
    {"name": "Bay of Bengal East-Bound Lane", "points": [(17.0, 84.5), (14.5, 82.5), (11.5, 80.5)]},
]


def nearest_coastline_km(lat: float, lon: float) -> tuple[float, dict]:
    best = min(DEMO_COASTLINE, key=lambda c: haversine_km(lat, lon, c[0], c[1]))
    return haversine_km(lat, lon, best[0], best[1]), {"lat": best[0], "lon": best[1]}


def nearest_port_km(lat: float, lon: float) -> tuple[float, str]:
    best = min(DEMO_PORTS, key=lambda p: haversine_km(lat, lon, p["lat"], p["lon"]))
    return haversine_km(lat, lon, best["lat"], best["lon"]), best["name"]


def nearest_shipping_lane_km(lat: float, lon: float) -> tuple[float, str]:
    best_name, best_d = "", float("inf")
    for lane in DEMO_SHIPPING_LANES:
        for pt in lane["points"]:
            d = haversine_km(lat, lon, pt[0], pt[1])
            if d < best_d:
                best_d, best_name = d, lane["name"]
    return best_d, best_name


def to_geojson_polygon(ring: list[tuple[float, float]]) -> dict:
    """ring of [lat,lon] -> GeoJSON Polygon geometry with [lon,lat] coords."""
    closed = ring + [ring[0]] if ring and ring[0] != ring[-1] else ring
    return {
        "type": "Polygon",
        "coordinates": [[[lon, lat] for lat, lon in closed]],
    }


def destination_point(lat: float, lon: float, bearing: float, dist_km: float) -> tuple[float, float]:
    """Great-circle destination point — used by drift projection."""
    br, d = math.radians(bearing), dist_km / R_EARTH_KM
    p1, l1 = math.radians(lat), math.radians(lon)
    p2 = math.asin(math.sin(p1) * math.cos(d) + math.cos(p1) * math.sin(d) * math.cos(br))
    l2 = l1 + math.atan2(math.sin(br) * math.sin(d) * math.cos(p1),
                         math.cos(d) - math.sin(p1) * math.sin(p2))
    return math.degrees(p2), ((math.degrees(l2) + 540) % 360) - 180
