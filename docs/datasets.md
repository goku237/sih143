# Datasets & Data Sources

This project follows the SIH problem statement's recommended sources.

## 1. AIS Data — MarineCadastre "Access AIS"

- Source: https://marinecadastre.gov/accessais/ (NOAA / USCG AIS broadcast archive)
- Format: yearly/daily CSV or zipped CSV with fields such as
  `MMSI, BaseDateTime, LAT, LON, SOG, COG, Heading, VesselName, IMO, CallSign,
  VesselType, Status, Length, Width, Draft, Cargo`.
- **The OILTRACE AI uploader accepts this format.** The `/api/ais/upload` endpoint
  normalizes MarineCadastre column names to the internal schema:

  | MarineCadastre | Internal field |
  |---|---|
  | `MMSI` | `mmsi` |
  | `BaseDateTime` (ISO-8601) | `timestamp` |
  | `LAT` | `latitude` |
  | `LON` | `longitude` |
  | `SOG` | `speed_kn` |
  | `COG` | `course_deg` |
  | `Heading` | `heading_deg` |
  | `VesselName` | `vessel_name` |
  | `IMO` | `imo` |
  | `VesselType` | `vessel_type` |

  It also accepts the simpler generic header set
  (`timestamp,mmsi,vessel_name,latitude,longitude,speed,course,heading,vessel_type`)
  described in §31 of the spec.

- If real AIS is unavailable for Indian waters, use the bundled synthetic demo
  tracks (`python seed_demo.py`) which were generated specifically for the demo
  spill regions to demonstrate trajectory correlation.

## 2. Satellite Imagery — Zenodo Sentinel-1 SAR Oil Spill Dataset

- Source: search Zenodo for *"Sentinel-1 SAR Oil Spill Dataset"*.
  Community datasets such as `zenodo.org/records/<id>` provide SAR scene patches
  with oil-spill / look-alike / sea-surface masks, derived from Sentinel-1 GRD.
- Intended use:
  - `ml/training/`: train a U-Net (see `docs/ml.md`) on the Zenodo patches.
  - `ml/evaluation/`: compute IoU/Dice/Precision/Recall/F1 via
    `backend/app/ml/metrics.py`, then register the trained model in the
    `model_runs` table so the Model Performance page shows *real* metrics
    instead of the clearly-labeled demo values.
- In DEMO MODE the system generates synthetic SAR tiles deterministically
  (`app/ml/inference.synthetic_sar_image`) and always labels inference as
  **"Demo inference — replace with trained model"**.

## 3. Optional live integrations (env vars in `.env.example`)

| Purpose | Env vars |
|---|---|
| Sentinel Hub / Copernicus imagery | `SATELLITE_API_URL`, `SATELLITE_API_KEY` |
| Commercial/community AIS feed | `AIS_API_URL`, `AIS_API_KEY` |
| Wind & ocean currents | `WEATHER_API_URL`, `WEATHER_API_KEY` |

All live integrations are optional; without keys the app runs fully in DEMO MODE.
