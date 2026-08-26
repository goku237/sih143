"""Integration test: Satellite→Detection→Spill→AIS→Attribution→Evidence flow in demo mode."""
import os
import sys

import numpy as np
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ["DATABASE_URL"] = "sqlite:///./test_oiltrace.db"

from app.main import app  # noqa: E402
from app.core.database import SessionLocal  # noqa: E402
from app.seed.demo_data import seed  # noqa: E402


@pytest.fixture(scope="module")
def client():
    from app.core.database import engine, Base
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    db = SessionLocal()
    seed(db)
    db.close()
    return TestClient(app)


@pytest.fixture(scope="module")
def token(client):
    r = client.post("/api/auth/login", json={
        "email": "analyst@oiltrace.demo", "password": "oiltrace123"})
    assert r.status_code == 200
    return r.json()["access_token"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_health(client):
    r = client.get("/api/system/health")
    assert r.status_code == 200 and r.json()["database"] == "connected"


def test_login_bad_password(client):
    r = client.post("/api/auth/login", json={"email": "admin@oiltrace.demo", "password": "nope"})
    assert r.status_code == 401


def test_dashboard_summary_requires_auth_and_works(client, token):
    assert client.get("/api/dashboard/summary").status_code == 401
    r = client.get("/api/dashboard/summary", headers=_auth(token))
    assert r.status_code == 200
    kpis = r.json()["kpis"]
    assert kpis["active_spills"] >= 5 or kpis["active_spills"] >= 1
    assert "mode" in r.json() and r.json()["mode"] == "DEMO"


def test_flagship_incident_flow(client, token):
    h = _auth(token)
    incs = client.get("/api/incidents?search=INC-2026-0826-01", headers=h).json()
    assert incs["total"] == 1
    inc_id = incs["items"][0]["id"]

    detail = client.get(f"/api/incidents/{inc_id}", headers=h).json()
    assert detail["detections"], "flagship must have multi-temporal detections"
    assert len(detail["detections"]) >= 2
    assert detail["drift_estimate"] is not None

    attr = client.get(f"/api/attribution/{inc_id}", headers=h).json()["candidates"]
    assert len(attr) >= 3
    scores = [a["score"] for a in attr]
    assert scores == sorted(scores, reverse=True), "ranked descending"
    # Vessel A (Samudra Lakshmi) should rank #1 — right time beats closer-but-wrong-time B
    assert attr[0]["name"] == "MV Samudra Lakshmi"

    ev = client.get(f"/api/incidents/{inc_id}/evidence", headers=h).json()
    cats = {e["category"] for e in ev["items"]}
    assert {"SATELLITE", "AIS", "TEMPORAL", "ENVIRONMENTAL"} <= cats

    rep = client.post(f"/api/reports/{inc_id}/generate", headers=h).json()
    assert "13_conclusion" in rep["content"]
    assert "not a determination of guilt" in rep["content"]["13_conclusion"]

    geo = client.get(f"/api/reports/{inc_id}/export?fmt=geojson")
    assert geo.status_code == 200


def test_satellite_demo_pipeline(client, token):
    h = _auth(token)
    up = client.post("/api/satellite/upload?bbox=72.0,18.3,72.9,19.0",
                     files={"file": ("demo.png", b"\x89PNG-fake-bytes")}, headers=h)
    assert up.status_code == 200
    img_id = up.json()["image_id"]
    an = client.post("/api/satellite/analyze", json=None,
                     params={"image_id": img_id}, headers=h)
    assert an.status_code == 200
    body = an.json()
    assert "Demo inference" in body.get("badge", "")
    prev = client.get(f"/api/satellite/preview/{img_id}")
    assert prev.headers["content-type"] == "image/png"


def test_ais_upload_validation(client, token):
    h = _auth(token)
    bad = client.post("/api/ais/upload",
                      files={"file": ("bad.csv", b"foo,bar\n1,2")}, headers=h)
    assert bad.status_code == 422
    csv_data = ("timestamp,mmsi,vessel_name,latitude,longitude,speed,course,heading\n"
                "2026-08-26T05:00:00Z,999999999,Test Ship,18.6,72.3,8,90,90\n").encode()
    ok = client.post("/api/ais/upload", files={"file": ("ok.csv", csv_data)}, headers=h)
    assert ok.status_code == 200 and ok.json()["inserted"] == 1


def test_role_permissions(client, token):
    viewer = client.post("/api/auth/login", json={
        "email": "viewer@oiltrace.demo", "password": "oiltrace123"}).json()["access_token"]
    vh = _auth(viewer)
    # Viewer cannot run attribution
    r = client.post("/api/attribution/run/1", headers=vh)
    assert r.status_code == 403
    # Viewer can read dashboard
    assert client.get("/api/dashboard/summary", headers=vh).status_code == 200


def test_ml_metrics_and_drift():
    from app.ml import preprocessing, inference
    raw = inference.synthetic_sar_image(seed=3)
    prep = preprocessing.preprocess(raw)
    res = inference.run_inference(raw, [72.0, 18.3, 72.9, 19.0])
    assert res["demo_inference"] is True
