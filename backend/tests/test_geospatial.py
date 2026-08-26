import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.services.geospatial import (bearing_deg, destination_point,
                                     haversine_km, nearest_port_km,
                                     polygon_area_km2)


def test_haversine_known_distance():
    # Mumbai to Pune ≈ 120 km
    d = haversine_km(19.076, 72.8777, 18.5204, 73.8567)
    assert 110 < d < 135


def test_zero_distance():
    assert haversine_km(10, 10, 10, 10) == 0


def test_bearing_north():
    b = bearing_deg(10, 70, 11, 70)
    assert abs(b - 0) < 1


def test_destination_point_roundtrip():
    dest = destination_point(18.62, 72.35, 270, 50)
    back = round(haversine_km(18.62, 72.35, dest[0], dest[1]), 1)
    assert abs(back - 50.0) < 0.5
    assert dest[1] < 72.35  # due west → longitude decreases


def test_polygon_area_positive():
    ring = [(18.6, 72.3), (18.6, 72.4), (18.65, 72.4), (18.65, 72.3)]
    a = polygon_area_km2(ring)
    assert 20 < a < 80  # ~0.05° x 0.1° box ≈ 55 km²


def test_nearest_port():
    d, name = nearest_port_km(18.62, 72.35)
    assert "Mumbai" in name or "JNPT" in name
