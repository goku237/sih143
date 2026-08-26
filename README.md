# OILTRACE AI

**Satellite Intelligence & AIS-Based Oil Spill Attribution System**
*NTRO — Smart India Hackathon 2026 prototype*

Detect oil spills from Sentinel-1 SAR satellite imagery, estimate location / area / severity / drift,
correlate AIS vessel trajectories, rank candidate vessels with a **transparent 10-factor attribution
engine**, and let investigators inspect the full evidence chain before making any decision.

> ⚠️ Attribution scores indicate **investigation priority only** — never proof of guilt.
> All demo datasets are synthetic and clearly labeled `DEMO DATA`.

---

## Problem statement

*Leveraging satellite imagery to determine oil spills at sea along with AIS data correlations
to identify vessel responsible for the spill.* — National Technical Research Organisation (NTRO), SIH 2026.

The system covers the full pipeline:

```
SATELLITE IMAGE → preprocessing → U-Net segmentation → spill mask → geospatial localization
→ area + severity → multi-temporal comparison → drift estimation → AIS retrieval
→ candidate filtering → trajectory/temporal/spatial/drift correlation
→ behavior analysis → attribution scoring → ranked suspects → evidence report
→ investigator decision (human-in-the-loop)
```

## Architecture

| Layer | Technology |
|---|---|
| Frontend | React 18 · TypeScript · Vite · Tailwind CSS · Leaflet · Recharts · TanStack Query · React Router |
| Backend | Python · FastAPI · SQLAlchemy · Pydantic |
| Database | SQLite (demo) / PostgreSQL (production via env) |
| Geospatial | Haversine geodesics, polygon area/perimeter/centroid, GeoJSON in/out |
| ML | U-Net architecture spec + deterministic demo segmentation (NumPy); swap-in ready for trained PyTorch models |
| Deployment | Docker Compose (db + backend + frontend) |

See `docs/architecture.md`, `docs/ml.md`, `docs/api.md`, `docs/demo.md`, `docs/datasets.md` for details.

## Folder structure

```
sih143/
├── frontend/          # React command-center UI (17 pages)
│   └── src/{api,components,hooks,layouts,pages,types}
├── backend/
│   ├── app/
│   │   ├── api/routers/    # auth, dashboard, incidents, vessels, ais,
│   │   │                   # attribution, satellite, alerts/reports/admin/system
│   │   ├── core/           # config, database, security (JWT + PBKDF2)
│   │   ├── models/         # 15 SQLAlchemy tables with indexes & FKs
│   │   ├── ml/             # preprocessing, model, inference, postprocessing, metrics
│   │   ├── services/       # attribution, drift, severity, geospatial, evidence
│   │   └── seed/demo_data.py
│   ├── tests/              # 18 tests: unit + API integration
│   └── requirements.txt
├── data/{ais,satellite,geojson,demo}
├── ml/{models,training,evaluation,notebooks}
├── docs/              # architecture, api, ml, demo, datasets, implementation-checklist
├── scripts/fetch_datasets.py
├── docker-compose.yml · .env.example · README.md
```

## Quick start (Demo Mode — no keys needed)

### Option A: local dev

```bash
# Backend
cd backend
python -m venv venv && source venv/bin/activate      # Windows: venv\Scripts\activate
pip install -r requirements.txt
python seed_demo.py                                  # seed demo dataset
uvicorn app.main:app --port 8000                     # http://localhost:8000/docs

# Frontend (new terminal)
cd frontend
npm install
npm run dev                                          # http://localhost:5173
```

### Option B: Docker

```bash
docker compose up --build
# frontend on :3000, API on :8000 (PostgreSQL on :5432)
```

## Demo credentials (password: `oiltrace123`)

| Email | Role | Can do |
|---|---|---|
| admin@oiltrace.demo | ADMIN | everything incl. settings, users, audit |
| analyst@oiltrace.demo | ANALYST | run detection, uploads, attribution runs |
| investigator@oiltrace.demo | INVESTIGATOR | review evidence, record decisions, reports |
| viewer@oiltrace.demo | VIEWER | read-only |

## Demo scenario (flagship incident INC-2026-0826-01)

A Sentinel-1 pass detects a slick ~70 km west of Mumbai. Four candidate vessels:

- **MV Samudra Lakshmi** — 2.8 km at detection, right time, slow speed, course aligned with drift → **rank #1**
- **Sea Falcon** — farther, crossing trajectory mismatch → mid-rank
- **MT Coral Empress** — *close* but passed ~4 h before detection → ranked **down**
- **MT Blue Horizon** — passed hours earlier + AIS gaps + penalties → last

The demo proves ranking is **not** "nearest vessel wins" (§39).

## Attribution formula (configurable)

```
score = 0.20·spatial + 0.20·temporal + 0.15·trajectory + 0.15·drift + 0.10·direction
      + 0.05·speed + 0.05·residence + 0.05·historical_route + 0.05·behavior
      − uncertainty penalties (AIS gaps, weak temporal link, distant detection)
```
Weights editable live from Admin Panel; every change audit-logged.

## API documentation

Interactive Swagger UI: **http://localhost:8000/docs** — every endpoint documented with
schemas and errors. Endpoint map in `docs/api.md`.

## Datasets (per SIH problem statement)

- **AIS:** MarineCadastre [Access AIS](https://marinecadastre.gov/accessais/) CSVs are accepted
  directly by `/api/ais/upload` (`MMSI,BaseDateTime,LAT,LON,SOG,...` headers auto-normalized).
- **Satellite:** Zenodo *Sentinel-1 SAR Oil Spill Dataset* for training the real U-Net — see
  `docs/datasets.md` and `scripts/fetch_datasets.py`.

## Testing

```bash
cd backend && python -m pytest tests -v     # 18 passed
cd frontend && npm run build                # tsc --noEmit + vite build
```

Includes the required integration test:
satellite → detection → spill → AIS correlation → attribution → evidence → report.

## Limitations & disclaimers

- Demo segmentation is a heuristic, not a trained network — always badged as such.
- Drift is a simplified operational heuristic, not an ocean model.
- Severity score is an operational index, not scientifically validated.
- No real-time intelligence; external APIs activate only when configured via `.env`.
- Not a government-authorized system.

## Future enhancements

Train U-Net++/SegFormer on the Zenodo dataset · Celery/Redis workers · OpenDrift integration ·
Sentinel Hub live tiles · VMS cross-checks · multi-user SSO.
