"""Detection metrics (IoU/Dice/Precision/Recall/F1) computed against reference masks
when available. On demo data these are illustrative and labeled accordingly (§29)."""
import numpy as np


def segmentation_metrics(pred_mask: np.ndarray, ref_mask: np.ndarray) -> dict:
    pred, ref = pred_mask.astype(bool), ref_mask.astype(bool)
    tp = int((pred & ref).sum())
    fp = int((pred & ~ref).sum())
    fn = int((~pred & ref).sum())
    iou = tp / max(tp + fp + fn, 1)
    precision = tp / max(tp + fp, 1)
    recall = tp / max(tp + fn, 1)
    f1 = 2 * precision * recall / max(precision + recall, 1e-6)
    dice = 2 * tp / max(2 * tp + fp + fn, 1)
    return {
        "iou": round(iou, 4), "dice": round(dice, 4),
        "precision": round(precision, 4), "recall": round(recall, 4),
        "f1": round(f1, 4), "is_demo_metric": True,
    }
