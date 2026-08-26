"""Demo dataset seeding (§37-39).
Design goal: the flagship incident must show WHY multi-factor ranking beats
'nearest vessel = culprit' — e.g. a very close vessel that passed hours earlier
must rank BELOW a slightly farther vessel present at exactly the right time."""
import datetime as dt
import math

from sqlalchemy.orm import Session

from app.core.database import engine, Base
from app.core.security import hash_password
from app.models.models import (Alert, AISPosition, AttributionResult, AuditLog,
                               DataSource, EvidenceItem, Incident, ModelRun,
                               Report, Role, SatelliteObservation,
                               SpillDetection, SpillPolygon, SystemSetting,
                               User, Vessel)
from app.services.attribution import CandidateContext, DEFAULT_WEIGHTS, band, score_candidate
from app.services.drift import estimate_drift
from app.services.geospatial import (destination_point, haversine_km)
from app.services.severity import classify_severity

UTC = dt.timezone.utc


def _t(base: dt.datetime, minutes: float) -> dt.datetime:
    return base + dt.timedelta(minutes=minutes)


def seed(db: Session) -> None:
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)

    # ---------------- Roles & Users ----------------
    perms = {
        "ADMIN": ["*"],
        "ANALYST": ["dashboard", "detect", "upload", "investigate.view", "attribution.run",
                    "report.generate", "alerts", "vessels", "settings.view"],
        "INVESTIGATOR": ["dashboard", "investigate.*", "evidence", "report.generate",
                         "attribution.view", "alerts", "vessels"],
        "VIEWER": ["dashboard", "investigate.view", "evidence.view", "alerts.view"],
    }
    for name, desc in [("ADMIN", "Full system control"), ("ANALYST", "Runs detection & uploads"),
                       ("INVESTIGATOR", "Leads investigations"), ("VIEWER", "Read-only")]:
        db.add(Role(name=name, description=desc, permissions=perms[name]))
    for email, name, role in [
        ("admin@oiltrace.demo", "System Administrator", "ADMIN"),
        ("analyst@oiltrace.demo", "Priya Sharma", "ANALYST"),
        ("investigator@oiltrace.demo", "Vikram Rao", "INVESTIGATOR"),
        ("viewer@oiltrace.demo", "Guest Viewer", "VIEWER"),
    ]:
        db.add(User(email=email, name=name, role=role,
                    password_hash=hash_password("oiltrace123")))

    # ---------------- Model runs / data sources / settings ----------------
    db.add(ModelRun(model_name="oiltrace-unet-demo", version="0.1.0-demo",
                    dataset="synthetic demo SAR tiles",
                    metrics={"note": "Demo / illustrative metrics", "iou": 0.71, "dice": 0.79,
                             "precision": 0.82, "recall": 0.76, "f1": 0.79},
                    is_demo_model=True))
    for kind, name, prov in [("satellite", "Sentinel-1 SAR (Copernicus)", "ESA"),
                             ("satellite", "Sentinel-2 MSI", "ESA"),
                             ("ais", "Demo AIS Feed", "synthetic"),
                             ("weather", "Demo Wind & Currents", "synthetic")]:
        db.add(DataSource(kind=kind, name=name, provider=prov,
                          mode="demo", configured=False))
    db.add(SystemSetting(key="attribution_weights", value=DEFAULT_WEIGHTS))
    db.add(SystemSetting(key="detection_thresholds", value={"confidence_threshold": 0.35}))
    db.add(SystemSetting(key="candidate_radius_km", value={"options": [5, 10, 25, 50], "default": 25}))

    # ---------------- Vessels (§37: strong/moderate/weak/innocent mix) --------
    vessel_defs = [
        # mmsi, imo, name, type, flag, len, beam, dest
        ("419001234", "IMO9456123", "MV Samudra Lakshmi", "Oil Tanker", "IN", 228, 32, "Kandla"),
        ("419002567", "IMO9378451", "MT Coral Empress", "Chemical Tanker", "PA", 183, 27, "Mumbai"),
        ("419003891", None, "Sea Falcon", "Cargo", "SG", 155, 23, "Jebel Ali"),
        ("419004112", "IMO9512478", "MV Konark Star", "Bulk Carrier", "IN", 190, 30, "Visakhapatnam"),
        ("419005336", None, "Ocean Grace", "General Cargo", "LR", 142, 21, "Kochi"),
        ("419006772", "IMO9634812", "MT Blue Horizon", "Oil Tanker", "MH", 210, 31, "Mundra"),
        ("419007118", None, "Coastal Runner 7", "Supply Vessel", "IN", 58, 11, "Mumbai"),
        ("419008245", "IMO9288334", "MV Trident Glory", "Container Ship", "PA", 250, 37, "Colombo"),
        ("419009477", None, "Fishing Vessel Matsya-12", "Fishing", "IN", 24, 7, ""),
        ("419010592", None, "Tug Sea Bull", "Tug", "IN", 32, 10, "Mumbai"),
        ("419011604", "IMO9711223", "MT Arabian Pearl", "Crude Tanker", "KW", 300, 50, "Ras Tanura"),
        ("419012788", None, "Survey Vessel Sindhu", "Research", "IN", 102, 18, "Goa"),
        ("419013801", None, "MV Eastern Trader", "General Cargo", "VN", 130, 20, "Singapore"),
        ("419014922", "IMO9401776", "MT Crimson Tide", "Product Tanker", "LR", 174, 27, "Kandla"),
        ("419015033", None, "Pilot Boat Indra", "Pilot", "IN", 18, 6, "Mumbai"),
    ]
    vessels = {}
    for mmsi, imo, name, vtype, flag, ln, bm, dest in vessel_defs:
        v = Vessel(mmsi=mmsi, imo=imo, name=name, vessel_type=vtype,
                   flag=flag, length_m=ln, beam_m=bm, destination=dest)
        db.add(v)
        vessels[mmsi] = v

    # ================= FLAGSHIP INCIDENT (§38) =================
    base = dt.datetime(2026, 8, 26, 5, 42, tzinfo=UTC)
    spill_lat, spill_lon = 18.62, 72.35   # ~70 km west of Mumbai

    inc = Incident(
        incident_code="INC-2026-0826-01", title="Slick west of Mumbai approaches",
        region="Arabian Sea — Off Mumbai", latitude=spill_lat, longitude=spill_lon,
        detected_at=base, status="UNDER_REVIEW", flagship=True)

    obs = SatelliteObservation(
        incident_id=1, source="Sentinel-1", sensor="SAR C-band VV+VH",
        resolution_m=10, acquisition_time=base,
        bbox=[71.9, 18.3, 72.8, 18.95],
        provenance={"source": "demo Copernicus mirror", "processing_version": "preprocess-v1"})

    # --- Spill polygon (elongated slick) ---
    ring = [(spill_lat + 0.06 * math.sin(math.radians(a)),
             spill_lon + 0.16 * math.cos(math.radians(a))) for a in range(0, 360, 24)]

    db.add_all([inc])
    db.flush()
    for v in vessels.values():
        db.add(v)
    db.flush()

    obs.incident_id = inc.id
    det = SpillDetection(
        incident_id=inc.id, t_index=1,
        centroid_lat=spill_lat, centroid_lon=spill_lon,
        area_km2=14.6, perimeter_km=21.4, confidence=0.94, detected_at=base,
        observation_id=None)
    db.add(det)
    db.flush()

    db.add(SpillPolygon(detection_id=det.id, geojson={
        "type": "Polygon",
        "coordinates": [[[lon, lat] for lat, lon in ring]]}))

    sev = classify_severity(spill_lat, spill_lon, det.area_km2, det.confidence)
    det.severity = sev["level"]
    det.severity_factors = sev

    # Historical observations T1..T3 (multi-temporal §12)
    hist = []
    for i, (mins_back, dlat, dlon, area, conf) in enumerate([
            (-260, -0.09, -0.05, 9.8, 0.88), (-140, -0.04, -0.02, 12.1, 0.91), (0, 0, 0, 14.6, 0.94)]):
        t = base - dt.timedelta(minutes=-mins_back * -1)
        t = _t(base, mins_back)
        hd = SpillDetection(incident_id=inc.id, t_index=i + 1,
                            centroid_lat=round(spill_lat + dlat, 4), centroid_lon=round(spill_lon + dlon, 4),
                            area_km2=area, confidence=conf, detected_at=t)
        hist.append(hd)
        db.add(hd)
    det.t_index = 4 if False else 3
    drift = estimate_drift((hist[0].centroid_lat, hist[0].centroid_lon),
                           (det.centroid_lat, det.centroid_lon),
                           hours_elapsed=(hist[2].detected_at - hist[0].detected_at).total_seconds() / 3600,
                           wind_dir_deg=265, wind_speed_kn=12, current_dir_deg=280, current_speed_kn=0.6)

    # --- AIS tracks around the flagship incident ---
    def add_track(mmsi, waypoints: list[tuple[float, dt.datetime, float]], gap_after=None):
        """Interpolate between waypoint tuples (lat, lon, time, speed implied)."""
        v = vessels[mmsi]
        pts = []
        for (lat1, lon1, t1, s1), (lat2, lon2, t2, s2) in zip(waypoints, waypoints[1:]):
            total_min = (t2 - t1).total_seconds() / 60
            steps = max(int(total_min // 6), 1)
            for k in range(steps):
                f = k / steps
                lat = lat1 + (lat2 - lat1) * f
                lon = lon1 + (lon2 - lon1) * f
                spd = s1 + (s2 - s1) * f
                course = _course(lat, lon, lat2, lon2)
                pts.append((lat, lon, _t(t1, total_min * f), spd, course))
                # suspicious AIS gap injection
                if gap_after and abs((t1 + dt.timedelta(minutes=total_min * f)) - gap_after) < dt.timedelta(minutes=3):
                    continue
        last = waypoints[-1]
        pts.append((last[0], last[1], last[2], last[3], 0))
        for i, (lat, lon, t, spd, crs) in enumerate(pts):
            db.add(AISPosition(vessel_id=v.id, mmsi=mmsi, timestamp=t, latitude=round(lat, 5),
                               longitude=round(lon, 5), speed_kn=round(spd, 1),
                               course_deg=round(crs, 1), heading_deg=round(crs, 1)))
        return pts

    def _course(la1, lo1, la2, lo2):
        from app.services.geospatial import bearing_deg
        return bearing_deg(la1, lo1, la2, lo2)

    # VESSEL A — MV Samudra Lakshmi: STRONG candidate.
    # Close (~3 km), right time, course aligned with drift, slow speed, residence.
    trackA = add_track("419001234", [
        (18.85, 71.90, _t(base, -95), 12.0),
        (18.74, 72.10, _t(base, -55), 11.5),
        (18.66, 72.30, _t(base, -25), 9.0),      # slow-down begins near spill
        (18.63, 72.38, _t(base, -11), 5.5),      # closest approach ~2.8 km @ 05:31
        (18.64, 72.52, _t(base, 48), 10.5),
        (18.68, 72.75, _t(base, 110), 12.0),
    ])
    # VESSEL B — MT Coral Empress: close but WRONG TIME (passed ~4h before detection)
    add_track("419002567", [
        (18.55, 71.95, _t(base, -290), 11.0),
        (18.60, 72.25, _t(base, -255), 11.0),
        (18.64, 72.42, _t(base, -235), 10.0),    # passes spill area hours earlier
        (18.70, 72.70, _t(base, -200), 11.5),
        (18.85, 73.10, _t(base, -160), 12.0),
    ])
    # VESSEL C — Sea Falcon: farther away, trajectory mismatch (north-south crossing)
    add_track("419003891", [
        (17.90, 72.05, _t(base, -120), 13.0),
        (18.20, 72.08, _t(base, -70), 13.5),
        (18.45, 72.10, _t(base, -20), 13.0),     # stays >25 km away
        (18.70, 72.12, _t(base, 40), 12.5),
        (19.10, 72.15, _t(base, 100), 13.0),
    ])
    # VESSEL D — MT Blue Horizon: nearby but passed several hours earlier + AIS gaps
    add_track("419006772", [
        (18.40, 71.80, _t(base, -400), 10.0),
        (18.52, 72.10, _t(base, -360), 10.0),
        (18.60, 72.34, _t(base, -340), 9.0),
        (18.72, 72.60, _t(base, -310), 10.5),
        (18.90, 72.90, _t(base, -270), 11.0),
    ], gap_after=_t(base, -350))
    # Innocent nearby vessels
    add_track("419007118", [(18.95, 72.80, _t(base, -60), 9.0), (18.88, 72.86, _t(base, 0), 8.5),
                            (18.82, 72.92, _t(base, 60), 9.0)])
    add_track("419010592", [(18.98, 72.90, _t(base, -90), 6.0), (18.95, 72.95, _t(base, 30), 6.5)])
    add_track("419009477", [(18.30, 72.90, _t(base, -120), 4.0), (18.36, 72.84, _t(base, 0), 4.5)])
    add_track("419008245", [(18.10, 71.50, _t(base, -180), 16.0), (18.20, 71.65, _t(base, 60), 16.5)])

    db.flush()

    # ---- Run real attribution engine on candidates ----
    candidates_meta = []
    for mmsi, label in [("419001234", "A"), ("419002567", "B"),
                        ("419003891", "C"), ("419006772", "D")]:
        rows = (db.query(AISPosition)
                .filter(AISPosition.mmsi == mmsi, AISPosition.vessel_id == vessels[mmsi].id)
                .order_by(AISPosition.timestamp).all())
        positions = [(r.timestamp, r.latitude, r.longitude, r.speed_kn, r.course_deg) for r in rows]
        ctx = _context(mmsi, positions, det.detected_at, spill_lat, spill_lon,
                       gaps=2 if mmsi == "419006772" else 0,
                       route_consistency=0.8 if mmsi == "419001234" else 0.5)
        res = score_candidate(ctx, spill_lat, spill_lon, drift)
        candidates_meta.append({
            "mmsi": mmsi, "label": label, "score": res["score"], "result": res,
            "min_distance_km": ctx.min_distance_km,
            "minutes_from_detection": ctx.minutes_from_detection,
            "closest_time": min(positions, key=lambda p: haversine_km(p[1], p[2], spill_lat, spill_lon))[0],
            "residence_minutes": ctx.residence_minutes,
            "ais_confidence": "HIGH" if not ctx.ais_gap_count else "LOW",
        })
    candidates_meta.sort(key=lambda c: -c["score"])
    for rank, c in enumerate(candidates_meta, 1):
        db.add(AttributionResult(
            incident_id=inc.id, vessel_id=vessels[c["mmsi"]].id, rank=rank, score=c["score"],
            factors=c["result"]["raw_factors"], penalties=c["result"]["penalties"],
            weights_used=c["result"]["weights_used"], explanation=c["result"]["explanation"]))
    top = candidates_meta[0]
    inc.top_suspect_vessel = vessels[top["mmsi"]].name
    inc.attribution_confidence = top["score"]

    # Evidence items
    ev = build_flagship_evidence(inc, det, drift, vessels, candidates_meta, base)
    for item in ev:
        db.add(EvidenceItem(incident_id=inc.id, **item))

    db.add(Report(incident_id=inc.id, title=f"Investigation Report — {inc.incident_code}",
                  content={"status": "draft", "generated_on_seed": True}))

    db.add(Alert(alert_type="new_spill_detected", severity="CRITICAL",
                 message="New CRITICAL slick detected west of Mumbai approaches (INC-2026-0826-01)",
                 incident_id=inc.id))
    db.add(Alert(alert_type="high_confidence_attribution", severity="WARNING",
                 message=f"High-confidence candidate {top['score']:.0f}% — {vessels[top['mmsi']].name}",
                 incident_id=inc.id))
    db.add(AuditLog(actor_email="system", action="seed", target="database",
                    detail="Demo dataset seeded"))

    _seed_secondary_incidents(db, vessels, base)
    db.commit()


def _context(mmsi, positions, detect_time, spill_lat, spill_lon, gaps=0, route_consistency=0.5):
    # SQLite returns naive datetimes; normalize to aware UTC for comparisons
    def _aware(t):
        return t if t.tzinfo else t.replace(tzinfo=UTC)
    positions = [(_aware(p[0]), p[1], p[2], p[3], p[4]) for p in positions]
    detect_time = _aware(detect_time)
    dists = [haversine_km(p[1], p[2], spill_lat, spill_lon) for p in positions]
    imin = int(np_argmin(dists)) if dists else 0
    closest_t = positions[imin][0]
    res_min = sum(1 for d in dists if d < 25) * 6  # 6-min AIS cadence
    avg_course = sum(p[4] for p in positions) / len(positions)
    avg_speed = sum(p[3] for p in positions) / len(positions)
    reversals = sum(1 for a, b in zip(positions, positions[1:])
                    if abs(((a[4] - b[4]) + 180) % 360 - 180) > 60)
    return CandidateContext(
        mmsi=mmsi,
        positions=[(p[0], p[1], p[2], p[3], p[4]) for p in positions],
        distance_at_detection_km=min(dists, key=lambda d: abs(d)) if False else _dist_at(dists, positions, detect_time),
        minutes_from_detection=(closest_t - detect_time).total_seconds() / 60 * -1,
        residence_minutes=float(res_min),
        min_distance_km=min(dists),
        avg_course_deg=avg_course,
        avg_speed_kn=avg_speed,
        ais_gap_count=gaps,
        course_reversals=reversals,
        route_consistency=route_consistency,
        track_points=[(p[1], p[2]) for p in positions],
    )


def _dist_at(dists, positions, detect_time):
    best_i, best_dt = 0, float("inf")
    for i, p in enumerate(positions):
        delta = abs((p[0] - detect_time).total_seconds())
        if delta < best_dt:
            best_dt, best_i = delta, i
    return dists[best_i]


def np_argmin(seq):
    vals = list(seq)
    return vals.index(min(vals))


def build_flagship_evidence(inc, det, drift, vessels, candidates, base):
    items = []
    items.append(dict(category="SATELLITE", source="Sentinel-1 SAR (demo)", timestamp=base,
                      value=f"Slick {det.area_km2:.1f} km² detected at "
                            f"{det.centroid_lat:.3f},{det.centroid_lon:.3f}, confidence {det.confidence:.0%}",
                      confidence="HIGH",
                      explanation="Dark elongated signature in C-band VV backscatter; consistent with mineral oil."))
    items.append(dict(category="ENVIRONMENTAL", source="Demo wind/current feed", timestamp=base,
                      value=f"Wind 265°/{12}kn; estimated drift {drift.direction_deg:.0f}° "
                            f"@ {drift.speed_kmh:.1f} km/h ({drift.confidence} confidence)",
                      confidence="MEDIUM",
                      explanation="Operational drift heuristic — clearly labeled estimate, not ocean-model output."))
    for c in candidates:
        v = vessels[c["mmsi"]]
        items.append(dict(category="AIS", source="Demo AIS feed",
                          timestamp=c["closest_time"],
                          value=f"{v.name} closest approach {c['min_distance_km']:.1f} km",
                          confidence=c["ais_confidence"],
                          explanation=f"Track reconstructed from {len(c['result']['raw_factors'])}-factor correlation; "
                                      f"attribution likelihood {c['score']:.0f}%."))
        items.append(dict(category="TEMPORAL", source="Correlation engine",
                          timestamp=c["closest_time"],
                          value=f"Closest point {abs(c['minutes_from_detection']):.0f} min "
                                f"{'before' if c['minutes_from_detection'] > 0 else 'after'} detection",
                          confidence="HIGH" if abs(c["minutes_from_detection"]) < 60 else "LOW",
                          explanation="Temporal alignment is weighted heavily in the scoring engine."))
    return items


def _seed_secondary_incidents(db: Session, vessels: dict, base: dt.datetime):
    """4 more incidents across regions/statuses/severities (§37)."""
    specs = [
        ("INC-2026-0820-02", "Slick near Gulf of Kutch shipping lane", "Arabian Sea — Kutch",
         22.45, 69.30, base - dt.timedelta(days=6), "CRITICAL", "CONFIRMED_FOR_INVESTIGATION",
         "419011604", 81.0, 26.4, 0.90),
        ("INC-2026-0812-03", "Sheen off Kochi coast", "Arabian Sea — Kochi",
         9.75, 75.90, base - dt.timedelta(days=14), "HIGH", "INCONCLUSIVE",
         None, 44.0, 7.9, 0.83),
        ("INC-2026-0804-04", "Small patch in Bay of Bengal lane", "Bay of Bengal",
         15.80, 82.60, base - dt.timedelta(days=22), "MEDIUM", "CLOSED",
         "419014922", 67.0, 5.2, 0.87),
        ("INC-2026-0729-05", "Low-confidence look-alike, off Chennai", "Bay of Bengal — Chennai",
         13.35, 80.55, base - dt.timedelta(days=28), "LOW", "REJECTED",
         None, 21.0, 2.8, 0.61),
    ]
    for code, title, region, lat, lon, when, sev, status, suspect, conf_attr, area, dconf in specs:
        inc = Incident(incident_code=code, title=title, region=region, latitude=lat,
                       longitude=lon, detected_at=when, severity=sev, status=status,
                       area_km2=area, detection_confidence=dconf, is_demo=True,
                       investigation_status=status,
                       top_suspect_vessel=vessels[suspect].name if suspect else None,
                       attribution_confidence=conf_attr)
        db.add(inc)
        db.flush()
        db.add(SatelliteObservation(
            incident_id=inc.id, source="Sentinel-1", sensor="SAR C-band VV",
            acquisition_time=when, bbox=[lon - .4, lat - .3, lon + .4, lat + .3]))
        det = SpillDetection(incident_id=inc.id, centroid_lat=lat, centroid_lon=lon,
                             area_km2=area, confidence=dconf, detected_at=when, severity=sev)
        db.add(det)
        db.flush()
        n = 10
        ring = [(lat + 0.03 * math.sin(2 * math.pi * k / n), lon + 0.07 * math.cos(2 * math.pi * k / n))
                for k in range(n)]
        db.add(SpillPolygon(detection_id=det.id, geojson={
            "type": "Polygon", "coordinates": [[[lo, la] for la, lo in ring]]}))
        db.add(Alert(alert_type="critical_spill" if sev == "CRITICAL" else "new_spill_detected",
                     severity="CRITICAL" if sev == "CRITICAL" else "WARNING",
                     message=f"[{code}] {title}", incident_id=inc.id))
        if suspect:
            db.add(EvidenceItem(incident_id=inc.id, category="AIS", source="Demo AIS feed",
                                timestamp=when, value=f"Candidate {vessels[suspect].name}",
                                confidence="HIGH",
                                explanation="Archived demo investigation."))
