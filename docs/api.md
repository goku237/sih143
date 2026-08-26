# API Reference (summary)

Full interactive docs: `http://localhost:8000/docs` (Swagger UI).

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/login` | email+password → JWT |
| GET | `/api/auth/me` | current user |

## Dashboard
| GET | `/api/dashboard/summary` | KPIs, severity/status breakdowns (auth required) |
| GET | `/api/dashboard/map` | GeoJSON FeatureCollection (incidents + latest vessel positions) |
| GET | `/api/dashboard/timeline` | per-incident timeline/chart data |

## Incidents & investigation
| GET | `/api/incidents?severity=&status=&region=&search=` | filtered list |
| GET | `/api/incidents/{id}` | detail incl. multi-temporal detections + drift estimate |
| POST | `/api/incidents/{id}/investigate` | open workspace (ANALYST/INVESTIGATOR) |
| POST | `/api/incidents/{id}/decision` | human-in-the-loop decision (INVESTIGATOR/ADMIN) |
| POST | `/api/incidents/{id}/notes` | investigation note |
| GET | `/api/incidents/{id}/evidence` | evidence items + chain timeline |
| GET | `/api/incidents/{id}/vessels?radius_km=` | candidates near spill |

## Vessels / AIS
| GET | `/api/vessels` · `/api/vessels/{id}` · `/api/vessels/{id}/trajectory` |
| POST | `/api/ais/upload` | CSV; generic or MarineCadastre AccessAIS headers (ANALYST+) |

## Attribution
| POST | `/api/attribution/run/{incident_id}?radius_km=25` | run scoring engine (ANALYST+) |
| GET | `/api/attribution/{incident_id}` | stored ranked candidates + explanations |

## Satellite
| POST | `/api/satellite/upload` | image file or synthetic demo tile (ANALYST+) |
| POST | `/api/satellite/analyze?image_id=&confidence_threshold=` | run pipeline; persists when incident_id given |
| GET | `/api/satellite/preview/{image_id}` · `/info/{image_id}` |

## Alerts / Reports / Admin / System
| GET/POST | `/api/alerts`, `/api/alerts/{id}/acknowledge` |
| GET/POST | `/api/reports/{incident_id}`, `/api/reports/{incident_id}/generate` |
| GET | `/api/reports/{incident_id}/export?fmt=json|geojson` |
| GET | `/api/models/performance` |
| GET/PUT | `/api/admin/settings`, `/api/admin/settings/{key}` (ADMIN) |
| GET | `/api/admin/audit-logs` (ADMIN) |
| GET | `/api/system/health` |

Errors are structured JSON `{detail: ...}` with proper HTTP codes (401/403/404/413/422).
