"""OILTRACE AI backend entrypoint."""
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routers import (attribution as attribution_router,
                             auth as auth_router, dashboard,
                             incidents, origin as origin_router,
                             satellite, system, vessels)
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.seed.demo_data import seed

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("oiltrace")

app = FastAPI(
    title="OILTRACE AI API",
    description=("Satellite Intelligence & AIS-Based Oil Spill Attribution System — "
                 "NTRO SIH 2026 prototype. Runs fully in DEMO MODE without external credentials."),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth_router.router, dashboard.router, incidents.router, vessels.router,
          vessels.ais_router, attribution_router.router, origin_router.router,
          satellite.router, system.router):
    app.include_router(r)


@app.on_event("startup")
def startup():
    Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        if db.query(__import__("app.models.models", fromlist=["User"]).User).count() == 0:
            log.info("Empty database — seeding demo dataset…")
            seed(db)
            log.info("Demo data seeded.")
        else:
            log.info("Database already seeded.")
    finally:
        db.close()


@app.get("/api/system/health-live", include_in_schema=False)
def ping():
    return {"status": "ok"}
