# Architecture

```
┌───────────────────────────────  Frontend (React/TS/Vite) ───────────────────────────────┐
│  Landing/Login → Command Center → Detection → Investigation → Attribution → Evidence     │
│        Leaflet maps · Recharts · TanStack Query · role-gated routes                      │
└──────────────────────────────────────┬──────────────────────────────────────────────────┘
                                       │ REST + JWT (proxy /api → :8000)
┌──────────────────────────────────────▼──────────────────────────────────────────────────┐
│                                Backend (FastAPI, async-ready)                            │
│  routers: auth · dashboard · incidents · vessels/ais · attribution · satellite            │
│           alerts/reports/admin/system                                                    │
│  services: attribution engine · drift estimator · severity classifier                     │
│            geospatial toolkit · evidence builder                                          │
│  ml/: preprocessing (Lee speckle) → demo U-Net inference → postprocessing (mask→polygon)  │
└──────────────────────────────────────┬──────────────────────────────────────────────────┘
                                       │ SQLAlchemy
                    ┌──────────────────▼──────────────────┐
                    │  SQLite (demo)  /  PostgreSQL (prod) │
                    │  15 tables, FKs + geo/temporal idx   │
                    └─────────────────────────────────────┘
```

## Key design decisions

1. **Every stage has an implementation boundary.** Preprocessing, model, post-processing,
   drift, severity, attribution and evidence are separate modules with typed interfaces — any
   stage can be replaced (e.g., heuristic model → trained PyTorch checkpoint) without touching others.
2. **Demo/Live mode** via env vars (`APP_ENV`, `*_API_URL`/`*_API_KEY`). No credentials → full demo.
3. **No naive attribution**: candidate selection is radius-based and configurable; ranking uses
   ten weighted factors plus uncertainty penalties; output language is "attribution likelihood".
4. **Human-in-the-loop**: decisions (`CONFIRMED_FOR_INVESTIGATION / REJECTED / INCONCLUSIVE /
   UNDER_REVIEW`) are investigator-only and audited.
5. **Provenance**: satellite observations store source/sensor/acquisition time/processing version;
   AIS rows store source + ingestion time; detections reference a `model_runs` version.
6. **Security**: JWT (HS256), PBKDF2 password hashing, RBAC guards on every mutating route,
   upload size/type validation, CORS allow-list, audit logging of important actions.
