"""Model definitions & registry (§9, §56-57).
The real model is a PyTorch U-Net — defined here so a trained checkpoint can be
dropped in later. In demo mode a deterministic heuristic 'demo model' produces the
segmentation mask and is ALWAYS labeled as such."""
import numpy as np


class UNetSpec:
    """Architecture description of the production U-Net (documentation + future swap-in)."""
    name = "oiltrace-unet"
    version = "0.1.0-demo"
    input_channels = 1        # SAR VV backscatter
    output_classes = 3        # background | look-alike | oil slick
    encoder_filters = [64, 128, 256, 512]
    loss = "Dice + focal"

    @classmethod
    def describe(cls) -> dict:
        return {
            "model_name": cls.name, "version": cls.version,
            "architecture": "U-Net (encoder-decoder, skip connections)",
            "input": f"{cls.input_channels}-channel SAR backscatter",
            "output_classes": cls.output_classes,
            "loss": cls.loss,
            "training_date": None,
            "dataset": "synthetic demo tiles",
            "is_demo_model": True,
            "badge": "Demo inference — replace with trained model",
            "future_models": ["U-Net++", "DeepLabV3+", "SegFormer", "transformer segmentation"],
        }


class DemoSegmentationModel:
    """Deterministic heuristic 'segmentation': dark-smooth regions in SAR backscatter.
    Produces plausible masks for synthetic demo images. Clearly NOT a trained network."""

    def predict_mask(self, image: np.ndarray, threshold: float = 0.35) -> np.ndarray:
        img = image.astype(np.float32)
        # Oil slicks appear darker than surrounding sea in SAR
        dark = img < threshold
        # Smoothness cue: low local gradient favors slick over calm-water look-alikes
        gy, gx = np.gradient(img)
        smooth = (np.hypot(gx, gy) < 0.02)
        mask = (dark & smooth).astype(np.uint8)
        return mask

    def confidence_map(self, image: np.ndarray) -> np.ndarray:
        depth = np.clip(1.0 - (image - image.min()) / (np.ptp(image) + 1e-6), 0, 1)
        return depth.astype(np.float32)


def get_model(model_name: str = "demo"):
    if model_name == "demo":
        return DemoSegmentationModel()
    raise ValueError(f"Model '{model_name}' not available. Train and register a model first.")
