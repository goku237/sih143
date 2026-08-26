# Demo Mode Walkthrough

1. **Login** at `/` — pick any demo account (password `oiltrace123`).
2. **Command Center** — KPIs, maritime map with spill polygons & vessel positions,
   priority investigations panel, severity/activity charts. All data from the API.
3. **Open flagship investigation INC-2026-0826-01** (west of Mumbai):
   - Left: incident facts, operational drift estimate, multi-temporal detections T1→T4
   - Center: map with slick polygons, top-candidate track, drift uncertainty corridor
   - Right: ranked suspects with per-factor confidence bars
   - Bottom: evidence chain timeline + investigator decision box
4. **Attribution page** — full factor breakdown per vessel, penalties, "why ranked #N".
5. **Evidence page** — satellite/AIS/temporal/spatial/environmental items, each with
   source, timestamp, value, confidence band and explanation.
6. **Oil Spill Detection** — run pipeline on a synthetic SAR tile or upload an image;
   watch preprocessing stages, get polygon GeoJSON export.
7. **Data Upload** — ingest an AIS CSV (MarineCadastre headers supported); invalid rows
   rejected with line numbers.
8. **Reports** — generate structured report; export JSON / GeoJSON; print to PDF.
9. **Admin Panel** (admin account) — toggle users, tune attribution weights live,
   watch the audit trail update as you act elsewhere.
10. **Role check** — sign in as viewer: attribution/run buttons and admin panel are blocked.

## Why MV Samudra Lakshmi ranks #1 (the differentiator)

| Vessel | Distance | Timing | Result |
|---|---|---|---|
| MV Samudra Lakshmi | ~3 km | present at detection | **67% — rank #1** |
| Sea Falcon | >25 km | nearby time | low — trajectory mismatch |
| MT Coral Empress | close | passed 4 h early | ranked down by temporal factor |
| MT Blue Horizon | moderate | passed hours early + AIS gaps | last — penalties applied |

Nearest-at-detection-time is *not* the rule; temporal alignment, trajectory intersection,
drift compatibility and behavior anomalies decide the order.
