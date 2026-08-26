"""Inference orchestration: image array → detection summary (§9).
Runs the demo model by default; interface identical to future trained-model swap."""
import time

import numpy as np

from app.ml.model import DemoSegmentationModel, UNetSpec, get_model
from app.ml import preprocessing, postprocessing


class InferenceResult(dict):
    pass


def run_inference(raw_image: np.ndarray, bbox: list[float],
                  confidence_threshold: float = 0.35, model_name: str = "demo") -> InferenceResult:
    t0 = time.time()
    prep = preprocessing.preprocess(raw_image, is_sar=True)
    img = prep["image"]

    model = get_model(model_name)
    mask = model.predict_mask(img, threshold=confidence_threshold)

    boundary_px = postprocessing.trace_boundary(mask)
    h, w = img.shape[:2]
    geo_ring = postprocessing.pixels_to_latlon(boundary_px, bbox, h, w)
    conf_map = model.confidence_map(img) if hasattr(model, "confidence_map") else None
    summary = postprocessing.summarize_detection(mask, geo_ring, conf_map)

    elapsed_ms = (time.time() - t0) * 1000
    result = InferenceResult(
        model=UNetSpec.describe(),
        preprocessing_stages=prep["stages_completed"],
        inference_time_ms=round(elapsed_ms, 1),
        threshold=confidence_threshold,
        demo_inference=True,
        badge="Demo inference — replace with trained model",
    )
    if summary:
        result.update(summary)
    return result


def synthetic_sar_image(seed: int = 7, size: int = 256) -> np.ndarray:
    """Deterministic synthetic SAR-like backscatter with an embedded dark slick."""
    rng = np.random.default_rng(seed)
    sea = 0.55 + 0.08 * rng.standard_normal((size, size))
    yy, xx = np.mgrid[0:size, 0:size]
    # elongated dark slick blob
    ellipse = (((xx - size * 0.55) / (size * 0.30)) ** 2 +
               ((yy - size * 0.45) / (size * 0.10)) ** 2)
    slick = ellipse < 1.0
    sea[slick] -= 0.32
    sea += 0.03 * rng.standard_normal((size, size)) * slick  # slick interior smoother
    return np.clip(sea, 0, 1)
