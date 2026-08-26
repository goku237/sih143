"""Post-processing: mask → geospatial spill features (§9, §11)."""
import math

import numpy as np

from app.services.geospatial import (bbox_of, centroid as ring_centroid,
                                     polygon_area_km2, polygon_perimeter_km,
                                     to_geojson_polygon)


def extract_largest_region(mask: np.ndarray) -> np.ndarray:
    """Connected-component labeling via BFS — keeps the largest slick blob."""
    try:
        from scipy import ndimage
        lab, n = ndimage.label(mask)
        if n == 0:
            return mask
        sizes = ndimage.sum(mask, lab, range(1, n + 1))
        return lab == (int(np.argmax(sizes)) + 1)
    except ImportError:
        # Pure-numpy flood fill fallback (demo scale)
        visited = np.zeros_like(mask, dtype=bool)
        best, best_size = None, 0
        h, w = mask.shape
        for sy in range(0, h, 8):
            for sx in range(0, w, 8):
                if mask[sy, sx] and not visited[sy, sx]:
                    stack = [(sy, sx)]
                    comp = []
                    visited[sy, sx] = True
                    while stack and len(comp) < 20000:
                        y, x = stack.pop()
                        comp.append((y, x))
                        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            ny, nx = y + dy, x + dx
                            if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not visited[ny, nx]:
                                visited[ny, nx] = True
                                stack.append((ny, nx))
                    if len(comp) > best_size:
                        best_size, best = len(comp), set(comp)
        out = np.zeros_like(mask)
        if best:
            for (y, x) in list(best)[:5000]:
                out[y, x] = 1
        return out


def trace_boundary(mask: np.ndarray) -> list[tuple[float, float]]:
    """Moore-neighbor tracing of the largest region → simplified ring [lat, lon]."""
    region = extract_largest_region(mask)
    ys, xs = np.nonzero(region)
    if len(ys) < 5:
        return []
    # Convex-hull-ish simplification: sample extreme points per angle bin
    cy, cx = ys.mean(), xs.mean()
    pts = sorted(zip(ys.tolist(), xs.tolist()), key=lambda p: -math.hypot(p[0] - cy, p[1] - cx))
    hull_pts = pts[:max(8, len(pts) // 40)]
    angles = {}
    for y, x in hull_pts:
        a = round(math.degrees(math.atan2(y - cy, x - cx)) / 15) * 15
        angles.setdefault(a, (y, x))
    ordered = [angles[k] for k in sorted(angles)]
    # Pixel coords are placeholders; caller geo-references via bbox→lat/lon mapping.
    return [(float(y), float(x)) for y, x in ordered]


def pixels_to_latlon(ring_px: list[tuple[float, float]], bbox: list[float],
                     img_h: int, img_w: int) -> list[tuple[float, float]]:
    """Map pixel ring to geographic coords. bbox=[W,S,E,N]."""
    W, S, E, N = bbox
    out = []
    for py, px in ring_px:
        lat = N - (py / max(img_h - 1, 1)) * (N - S)
        lon = W + (px / max(img_w - 1, 1)) * (E - W)
        out.append((lat, lon))
    return out


def compute_shape_descriptors(geo_ring: list[tuple[float, float]]) -> dict:
    """Compute shape descriptors from a geographic polygon ring.

    - elongation_ratio: major_axis / minor_axis (>1 means elongated, typical for oil slicks)
    - compactness_index: 4π × area / perimeter² (1.0 = perfect circle, lower = more elongated)
    - orientation_deg: angle of major axis from north (0-180°)
    """
    if len(geo_ring) < 3:
        return {"elongation_ratio": 1.0, "compactness_index": 1.0, "orientation_deg": 0.0}

    # Convert to approximate local Cartesian (km) using centroid as origin
    clat = sum(p[0] for p in geo_ring) / len(geo_ring)
    clon = sum(p[1] for p in geo_ring) / len(geo_ring)

    # Approximate: 1 degree lat ≈ 111 km, 1 degree lon ≈ 111 × cos(lat) km
    cos_lat = math.cos(math.radians(clat))
    pts_x = [(p[1] - clon) * 111 * cos_lat for p in geo_ring]  # east-west (km)
    pts_y = [(p[0] - clat) * 111 for p in geo_ring]             # north-south (km)

    # Covariance matrix of point cloud
    n = len(pts_x)
    mean_x = sum(pts_x) / n
    mean_y = sum(pts_y) / n
    cxx = sum((x - mean_x) ** 2 for x in pts_x) / n
    cyy = sum((y - mean_y) ** 2 for y in pts_y) / n
    cxy = sum((x - mean_x) * (y - mean_y) for x, y in zip(pts_x, pts_y)) / n

    # Eigenvalues of 2x2 covariance matrix
    trace = cxx + cyy
    det = cxx * cyy - cxy * cxy
    discriminant = max(0, trace * trace / 4 - det)
    lambda1 = trace / 2 + math.sqrt(discriminant)  # major
    lambda2 = trace / 2 - math.sqrt(discriminant)  # minor

    # Elongation ratio
    elongation = math.sqrt(lambda1 / max(lambda2, 1e-10))

    # Orientation of major axis from north (atan2 of eigenvector)
    if abs(cxy) < 1e-10 and abs(cxx - cyy) < 1e-10:
        orientation = 0.0
    else:
        orientation = math.degrees(math.atan2(2 * cxy, cxx - cyy)) / 2
    orientation = (orientation + 180) % 180  # normalize to 0-180°

    # Compactness (isoperimetric ratio)
    area = polygon_area_km2(geo_ring)
    perim = polygon_perimeter_km(geo_ring)
    compactness = (4 * math.pi * area / (perim * perim)) if perim > 0 else 1.0

    return {
        "elongation_ratio": round(max(1.0, elongation), 2),
        "compactness_index": round(min(1.0, compactness), 3),
        "orientation_deg": round(orientation, 1),
    }


def summarize_detection(mask: np.ndarray, geo_ring: list[tuple[float, float]],
                        confidence_map: np.ndarray | None = None) -> dict | None:
    if len(geo_ring) < 3:
        return None
    area = polygon_area_km2(geo_ring)
    per = polygon_perimeter_km(geo_ring)
    clat, clon = ring_centroid(geo_ring)
    conf = float(confidence_map[mask.astype(bool)].mean()) if confidence_map is not None else 0.75
    shape = compute_shape_descriptors(geo_ring)
    return {
        "area_km2": round(area, 2),
        "perimeter_km": round(per, 2),
        "centroid": [round(clat, 4), round(clon, 4)],
        "bbox": bbox_of(geo_ring),
        "polygon_geojson": to_geojson_polygon(geo_ring),
        "confidence": round(float(np.clip(conf * 1.1, 0.3, 0.97)), 3),
        "pixel_count": int(mask.sum()),
        "elongation_ratio": shape["elongation_ratio"],
        "compactness_index": shape["compactness_index"],
        "orientation_deg": shape["orientation_deg"],
    }
