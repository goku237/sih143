"""SQLAlchemy ORM models. PostgreSQL schema (works on SQLite in demo mode).
Indexes on timestamp / lat / lon / incident_id / mmsi / imo per spec §32."""
import datetime as dt

from sqlalchemy import (JSON, Boolean, DateTime, Float, ForeignKey, Integer,
                        String, Text, Index)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow():
    return dt.datetime.now(dt.timezone.utc)


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    password_hash: Mapped[str] = mapped_column(String(512))
    role: Mapped[str] = mapped_column(String(32))  # ADMIN | ANALYST | INVESTIGATOR | VIEWER
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

class Role(Base):
    __tablename__ = "roles"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(32), unique=True)  # ADMIN/ANALYST/INVESTIGATOR/VIEWER
    description: Mapped[str] = mapped_column(Text, default="")
    permissions: Mapped[dict] = mapped_column(JSON, default=list)

class DataSource(Base):
    __tablename__ = "data_sources"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(64))          # satellite | ais | weather
    name: Mapped[str] = mapped_column(String(128))
    provider: Mapped[str] = mapped_column(String(128), default="")
    mode: Mapped[str] = mapped_column(String(16), default="demo")   # demo | live
    configured: Mapped[bool] = mapped_column(Boolean, default=False)
    last_sync_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

class ModelRun(Base):
    __tablename__ = "model_runs"
    id: Mapped[int] = mapped_column(primary_key=True)
    model_name: Mapped[str] = mapped_column(String(128), default="oiltrace-unet-demo")
    version: Mapped[str] = mapped_column(String(32), default="0.1.0-demo")
    training_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    dataset: Mapped[str] = mapped_column(Text, default="synthetic demo tiles")
    metrics: Mapped[dict] = mapped_column(JSON, default=dict)
    is_demo_model: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

class Incident(Base):
    __tablename__ = "incidents"
    id: Mapped[int] = mapped_column(primary_key=True)
    incident_code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(255))
    region: Mapped[str] = mapped_column(String(128), default="")
    latitude: Mapped[float] = mapped_column(Float, index=True)
    longitude: Mapped[float] = mapped_column(Float, index=True)
    detected_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), index=True)
    severity: Mapped[str] = mapped_column(String(16), default="MEDIUM")     # LOW|MEDIUM|HIGH|CRITICAL
    area_km2: Mapped[float] = mapped_column(Float, default=0.0)
    detection_confidence: Mapped[float] = mapped_column(Float, default=0.0)
    status: Mapped[str] = mapped_column(String(48), default="DETECTED")
    # DETECTED|UNDER_REVIEW|CONFIRMED_FOR_INVESTIGATION|REJECTED|INCONCLUSIVE|CLOSED
    investigation_status: Mapped[str | None] = mapped_column(String(48), nullable=True)
    top_suspect_vessel: Mapped[str | None] = mapped_column(String(255), nullable=True)
    attribution_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)
    flagship: Mapped[bool] = mapped_column(Boolean, default=False)
    notes: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    observations = relationship("SatelliteObservation", back_populates="incident_rel")

class SatelliteObservation(Base):
    __tablename__ = "satellite_observations"
    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int | None] = mapped_column(ForeignKey("incidents.id"), nullable=True, index=True)
    source: Mapped[str] = mapped_column(String(64), default="Sentinel-1")   # Sentinel-1 | Sentinel-2
    sensor: Mapped[str] = mapped_column(String(32), default="SAR C-band")
    resolution_m: Mapped[float] = mapped_column(Float, default=10.0)
    acquisition_time: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), index=True)
    processing_time: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    processing_version: Mapped[str] = mapped_column(String(32), default="preprocess-v1")
    bbox: Mapped[list] = mapped_column(JSON, default=list)                  # [W,S,E,N]
    image_uri: Mapped[str] = mapped_column(String(512), default="")
    provenance: Mapped[dict] = mapped_column(JSON, default=dict)
    incident_rel = relationship("Incident", back_populates="observations")

class SpillDetection(Base):
    __tablename__ = "spill_detections"
    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int] = mapped_column(ForeignKey("incidents.id"), index=True)
    observation_id: Mapped[int | None] = mapped_column(ForeignKey("satellite_observations.id"), nullable=True)
    model_run_id: Mapped[int | None] = mapped_column(ForeignKey("model_runs.id"), nullable=True)
    t_index: Mapped[int] = mapped_column(Integer, default=1)                # T1..Tn multi-temporal
    centroid_lat: Mapped[float] = mapped_column(Float, index=True)
    centroid_lon: Mapped[float] = mapped_column(Float, index=True)
    area_km2: Mapped[float] = mapped_column(Float, default=0.0)
    perimeter_km: Mapped[float] = mapped_column(Float, default=0.0)
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    severity: Mapped[str] = mapped_column(String(16), default="MEDIUM")
    severity_factors: Mapped[dict] = mapped_column(JSON, default=dict)
    detected_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), index=True)

class SpillPolygon(Base):
    __tablename__ = "spill_polygons"
    id: Mapped[int] = mapped_column(primary_key=True)
    detection_id: Mapped[int] = mapped_column(ForeignKey("spill_detections.id"), index=True)
    geojson: Mapped[dict] = mapped_column(JSON)                             # Feature geometry

class Vessel(Base):
    __tablename__ = "vessels"
    id: Mapped[int] = mapped_column(primary_key=True)
    mmsi: Mapped[str] = mapped_column(String(16), unique=True, index=True)
    imo: Mapped[str | None] = mapped_column(String(16), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(255), index=True)
    vessel_type: Mapped[str] = mapped_column(String(64), default="Cargo")
    flag: Mapped[str] = mapped_column(String(64), default="")
    length_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    beam_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    destination: Mapped[str] = mapped_column(String(128), default="")
    nav_status: Mapped[str] = mapped_column(String(64), default="Under way using engine")

class AISPosition(Base):
    __tablename__ = "ais_positions"
    id: Mapped[int] = mapped_column(primary_key=True)
    vessel_id: Mapped[int] = mapped_column(ForeignKey("vessels.id"), index=True)
    mmsi: Mapped[str] = mapped_column(String(16), index=True)
    timestamp: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), index=True)
    latitude: Mapped[float] = mapped_column(Float, index=True)
    longitude: Mapped[float] = mapped_column(Float, index=True)
    speed_kn: Mapped[float] = mapped_column(Float, default=0.0)
    course_deg: Mapped[float] = mapped_column(Float, default=0.0)
    heading_deg: Mapped[float] = mapped_column(Float, default=0.0)
    source: Mapped[str] = mapped_column(String(64), default="demo-ais-feed")
    ingestion_time: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

Index("ix_ais_vessel_time", AISPosition.vessel_id, AISPosition.timestamp)

class AttributionResult(Base):
    __tablename__ = "attribution_results"
    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int] = mapped_column(ForeignKey("incidents.id"), index=True)
    vessel_id: Mapped[int] = mapped_column(ForeignKey("vessels.id"))
    rank: Mapped[int] = mapped_column(Integer)
    score: Mapped[float] = mapped_column(Float)
    factors: Mapped[dict] = mapped_column(JSON, default=dict)               # per-factor detail
    penalties: Mapped[dict] = mapped_column(JSON, default=dict)
    weights_used: Mapped[dict] = mapped_column(JSON, default=dict)
    explanation: Mapped[list] = mapped_column(JSON, default=list)           # human-readable reasons
    generated_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

class EvidenceItem(Base):
    __tablename__ = "evidence_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int] = mapped_column(ForeignKey("incidents.id"), index=True)
    category: Mapped[str] = mapped_column(String(32))
    # SATELLITE|AIS|TEMPORAL|SPATIAL|TRAJECTORY|ENVIRONMENTAL|BEHAVIORAL
    source: Mapped[str] = mapped_column(String(128))
    timestamp: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    value: Mapped[str] = mapped_column(Text, default="")
    confidence: Mapped[str] = mapped_column(String(16), default="MEDIUM")   # HIGH|MEDIUM|LOW
    explanation: Mapped[str] = mapped_column(Text, default="")

class Alert(Base):
    __tablename__ = "alerts"
    id: Mapped[int] = mapped_column(primary_key=True)
    alert_type: Mapped[str] = mapped_column(String(64), index=True)
    severity: Mapped[str] = mapped_column(String(16))                       # INFO|WARNING|CRITICAL
    message: Mapped[str] = mapped_column(Text)
    incident_id: Mapped[int | None] = mapped_column(ForeignKey("incidents.id"), nullable=True, index=True)
    acknowledged: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

class Report(Base):
    __tablename__ = "reports"
    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int] = mapped_column(ForeignKey("incidents.id"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    content: Mapped[dict] = mapped_column(JSON)                             # structured report body
    format: Mapped[str] = mapped_column(String(16), default="json")
    generated_by: Mapped[str] = mapped_column(String(255), default="system")
    generated_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    actor_email: Mapped[str] = mapped_column(String(255))
    action: Mapped[str] = mapped_column(String(64), index=True)
    target: Mapped[str] = mapped_column(String(255), default="")
    detail: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

class OriginReconstruction(Base):
    __tablename__ = "origin_reconstructions"
    id: Mapped[int] = mapped_column(primary_key=True)
    incident_id: Mapped[int] = mapped_column(ForeignKey("incidents.id"), unique=True, index=True)
    origin_lat: Mapped[float] = mapped_column(Float)
    origin_lon: Mapped[float] = mapped_column(Float)
    release_earliest: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True))
    release_latest: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True))
    origin_region_geojson: Mapped[dict] = mapped_column(JSON)
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    method_notes: Mapped[str] = mapped_column(Text, default="")
    trajectory_steps: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class SystemSetting(Base):
    __tablename__ = "system_settings"
    key: Mapped[str] = mapped_column(String(128), primary_key=True)
    value: Mapped[dict] = mapped_column(JSON)
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
