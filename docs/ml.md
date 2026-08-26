# ML Approach

## Production architecture (specified, swap-in ready)

**U-Net semantic segmentation** — encoder-decoder with skip connections.

- Input: 1-channel SAR backscatter (Sentinel-1 VV), 256×256 tiles
- Output: 3 classes — background / look-alike / oil slick
- Loss: Dice + focal
- Registry: `backend/app/ml/model.py` (`UNetSpec.describe()` → model card incl.
  name, version, dataset, metrics; every `SpillDetection` row references a `model_runs` entry)

## Demo model (what runs today)

`DemoSegmentationModel` produces a deterministic mask from SAR physics cues:
dark regions **and** locally smooth texture (slicks dampen capillary waves).
It is *not* a trained network and every response is badged:
**"Demo inference — replace with trained model"**.

## Pipeline

```
raw image → normalize [0,1] → Lee speckle filter (SAR) → tiling 256²
→ inference (mask) → connected components → boundary trace → pixel→lat/lon georeference
→ area / perimeter / centroid / bbox / GeoJSON polygon + confidence map mean
```
Modules: `app/ml/preprocessing.py`, `model.py`, `inference.py`, `postprocessing.py`, `metrics.py`.

## Training path (to replace demo)

1. Download the Zenodo **Sentinel-1 SAR Oil Spill Dataset**
   (`python scripts/fetch_datasets.py --zenodo-record <id>`).
2. Train in `ml/training/` (PyTorch) using the U-Net spec above.
3. Evaluate with `app/ml/metrics.py` → IoU/Dice/Precision/Recall/F1.
4. Register the run in the `model_runs` table → Model Performance page switches from
   "Demo / illustrative metrics" to real evaluation results.

## Metrics honesty

No fabricated accuracy claims anywhere. All current numbers are labeled
*"Demo / illustrative metrics"* in API responses and the UI.
