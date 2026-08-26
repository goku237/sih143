"""Preprocessing pipeline for satellite imagery (§8).
Stages: load → normalize → denoise/speckle-filter → georeference prep → band prep → tile.
Uses numpy; designed so rasterio/GDAL-backed loaders can replace the demo loader.
"""
import numpy as np

STAGES = [
    "image loading", "normalization", "noise reduction", "speckle filtering (SAR)",
    "geometric/geospatial handling", "band preparation", "tiling", "model inference",
]


def normalize(tile: np.ndarray) -> np.ndarray:
    t = tile.astype(np.float32)
    lo, hi = np.percentile(t, [2, 98])
    if hi - lo < 1e-6:
        return np.zeros_like(t)
    return np.clip((t - lo) / (hi - lo), 0.0, 1.0)


def lee_speckle_filter(img: np.ndarray, window: int = 5) -> np.ndarray:
    """Lee filter for SAR speckle reduction."""
    img = img.astype(np.float32)
    mean = _box_mean(img, window)
    var = _box_mean(img ** 2, window) - mean ** 2
    noise_var = max(float(var.mean()), 1e-6)
    weight = np.clip(var / (var + noise_var), 0, 1)
    return mean + weight * (img - mean)


def _box_mean(img: np.ndarray, k: int) -> np.ndarray:
    pad = k // 2
    padded = np.pad(img, pad, mode="reflect")
    c = np.cumsum(np.cumsum(padded, axis=0), axis=1)
    c = np.pad(c, ((1, 0), (1, 0)))
    h, w = img.shape
    return (c[k:k + h, k:k + w] - c[0:h, k:k + w] - c[k:k + h, 0:w] + c[0:h, 0:w]) / (k * k)


def tile_image(img: np.ndarray, tile_size: int = 256) -> list[tuple[int, int, np.ndarray]]:
    """Yield (row_px, col_px, tile)."""
    tiles = []
    h, w = img.shape[:2]
    step = tile_size
    for r in range(0, max(h - tile_size, 0) + 1, step):
        for c in range(0, max(w - tile_size, 0) + 1, step):
            tiles.append((r, c, img[r:r + tile_size, c:c + tile_size]))
    return tiles


def preprocess(raw: np.ndarray, is_sar: bool = True) -> dict:
    """Full demo preprocessing chain. Returns processed image + stage log."""
    log = []
    img = raw.astype(np.float32) / (255.0 if raw.max() > 1.5 else 1.0)
    log.append("normalized to [0,1]")
    if is_sar:
        img = lee_speckle_filter(img)
        log.append("lee speckle filter applied")
    else:
        log.append("optical: no speckle filtering")
    return {"image": img, "stages_completed": ["loading", *log], "pipeline_version": "preprocess-v1"}
