import type { DashboardSummary, IncidentListItem, MapFeature, TimelinePoint, AlertItem, OriginReconstruction, WhatIfResult } from '../types'

export const DEMO_SUMMARY: DashboardSummary = {
  kpis: {
    active_spills: 4,
    high_severity_spills: 2,
    investigations_in_progress: 1,
    suspect_vessels: 4,
    confirmed_attributions: 1,
    detection_accuracy_pct: 88.3,
    avg_investigation_hours: 18.4,
  },
  mode: 'DEMO',
  recent_alerts: [
    { id: 1, type: 'new_spill_detected', severity: 'CRITICAL', message: 'New CRITICAL slick detected west of Mumbai approaches', created_at: new Date().toISOString() },
    { id: 2, type: 'high_confidence_attribution', severity: 'WARNING', message: 'High-confidence candidate 87% — MV Samudra Lakshmi', created_at: new Date().toISOString() },
  ],
  severity_breakdown: { CRITICAL: 1, HIGH: 1, MEDIUM: 2, LOW: 1 },
  status_breakdown: { UNDER_REVIEW: 1, CONFIRMED_FOR_INVESTIGATION: 1, INCONCLUSIVE: 1, CLOSED: 1, REJECTED: 1 },
}

export const DEMO_INCIDENTS: IncidentListItem[] = [
  { id: 1, code: 'INC-2026-0826-01', title: 'Slick west of Mumbai approaches', region: 'Arabian Sea — Off Mumbai', latitude: 18.62, longitude: 72.35, detected_at: '2026-08-26T05:42:00Z', severity: 'CRITICAL', area_km2: 14.6, detection_confidence: 0.94, status: 'UNDER_REVIEW', investigation_status: 'UNDER_REVIEW', top_suspect_vessel: 'MV Samudra Lakshmi', attribution_confidence: 87, is_demo: true, flagship: true, notes_count: 0 },
  { id: 2, code: 'INC-2026-0820-02', title: 'Slick near Gulf of Kutch shipping lane', region: 'Arabian Sea — Kutch', latitude: 22.45, longitude: 69.30, detected_at: '2026-08-20T05:42:00Z', severity: 'CRITICAL', area_km2: 26.4, detection_confidence: 0.90, status: 'CONFIRMED_FOR_INVESTIGATION', investigation_status: 'CONFIRMED_FOR_INVESTIGATION', top_suspect_vessel: 'MT Arabian Pearl', attribution_confidence: 81, is_demo: true, flagship: false, notes_count: 0 },
  { id: 3, code: 'INC-2026-0812-03', title: 'Sheen off Kochi coast', region: 'Arabian Sea — Kochi', latitude: 9.75, longitude: 75.90, detected_at: '2026-08-12T05:42:00Z', severity: 'HIGH', area_km2: 7.9, detection_confidence: 0.83, status: 'INCONCLUSIVE', investigation_status: 'INCONCLUSIVE', top_suspect_vessel: null, attribution_confidence: 44, is_demo: true, flagship: false, notes_count: 0 },
  { id: 4, code: 'INC-2026-0804-04', title: 'Small patch in Bay of Bengal lane', region: 'Bay of Bengal', latitude: 15.80, longitude: 82.60, detected_at: '2026-08-04T05:42:00Z', severity: 'MEDIUM', area_km2: 5.2, detection_confidence: 0.87, status: 'CLOSED', investigation_status: 'CLOSED', top_suspect_vessel: 'MT Crimson Tide', attribution_confidence: 67, is_demo: true, flagship: false, notes_count: 0 },
  { id: 5, code: 'INC-2026-0729-05', title: 'Low-confidence look-alike, off Chennai', region: 'Bay of Bengal — Chennai', latitude: 13.35, longitude: 80.55, detected_at: '2026-07-29T05:42:00Z', severity: 'LOW', area_km2: 2.8, detection_confidence: 0.61, status: 'REJECTED', investigation_status: 'REJECTED', top_suspect_vessel: null, attribution_confidence: 21, is_demo: true, flagship: false, notes_count: 0 },
]

function _ellipticalPolygon(lat: number, lon: number, semiMajorDeg: number, semiMinorDeg: number, rotation = 0, points = 24): [number, number][] {
  const coords: [number, number][] = []
  for (let i = 0; i < points; i++) {
    const angle = (2 * Math.PI * i) / points
    const x = semiMajorDeg * Math.cos(angle)
    const y = semiMinorDeg * Math.sin(angle)
    const rotX = x * Math.cos(rotation) - y * Math.sin(rotation)
    const rotY = x * Math.sin(rotation) + y * Math.cos(rotation)
    coords.push([lon + rotX, lat + rotY])
  }
  return coords
}

function _irregularPolygon(lat: number, lon: number, radiusDeg: number, seed: number, points = 20): [number, number][] {
  const coords: [number, number][] = []
  let v = seed
  for (let i = 0; i < points; i++) {
    v = (v * 16807 + 0) % 2147483647
    const jitter = 0.6 + (v % 1000) / 1667
    const angle = (2 * Math.PI * i) / points
    coords.push([
      lon + radiusDeg * jitter * Math.cos(angle),
      lat + radiusDeg * jitter * 0.7 * Math.sin(angle),
    ])
  }
  return coords
}

const _kmToDeg = (km: number) => km / 111

export const DEMO_MAP_FEATURES: MapFeature[] = [
  // === Incidents with polygon shapes ===
  {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [_ellipticalPolygon(18.62, 72.35, _kmToDeg(8), _kmToDeg(5.5), 0.4)] },
    properties: { kind: 'incident', incident_id: 1, code: 'INC-2026-0826-01', title: 'Slick west of Mumbai approaches', severity: 'CRITICAL', status: 'UNDER_REVIEW', area_km2: 14.6, confidence: 0.94 },
  },
  {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [_irregularPolygon(22.45, 69.30, _kmToDeg(12), 42)] },
    properties: { kind: 'incident', incident_id: 2, code: 'INC-2026-0820-02', title: 'Slick near Gulf of Kutch shipping lane', severity: 'CRITICAL', status: 'CONFIRMED_FOR_INVESTIGATION', area_km2: 26.4, confidence: 0.90 },
  },
  {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [_ellipticalPolygon(9.75, 75.90, _kmToDeg(5), _kmToDeg(3), 1.2)] },
    properties: { kind: 'incident', incident_id: 3, code: 'INC-2026-0812-03', title: 'Sheen off Kochi coast', severity: 'HIGH', status: 'INCONCLUSIVE', area_km2: 7.9, confidence: 0.83 },
  },
  {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [_ellipticalPolygon(15.80, 82.60, _kmToDeg(3.5), _kmToDeg(2), 0.8)] },
    properties: { kind: 'incident', incident_id: 4, code: 'INC-2026-0804-04', title: 'Small patch in Bay of Bengal lane', severity: 'MEDIUM', status: 'CLOSED', area_km2: 5.2, confidence: 0.87 },
  },
  {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [_ellipticalPolygon(13.35, 80.55, _kmToDeg(2.2), _kmToDeg(1.5), 2.0)] },
    properties: { kind: 'incident', incident_id: 5, code: 'INC-2026-0729-05', title: 'Low-confidence look-alike, off Chennai', severity: 'LOW', status: 'REJECTED', area_km2: 2.8, confidence: 0.61 },
  },

  // === Vessels — 5 key vessels near flagship incident ===
  { type: 'Feature', geometry: { type: 'Point', coordinates: [72.38, 18.63] }, properties: { kind: 'vessel', vessel_id: 1, mmsi: '419001234', name: 'MV Samudra Lakshmi', type: 'Oil Tanker', flag: 'IN', destination: 'Kandla', speed_kn: 5.5, course_deg: 45, nav_status: 'Under way using engine', timestamp: '2026-08-26T05:31:00Z' } },
  { type: 'Feature', geometry: { type: 'Point', coordinates: [72.42, 18.64] }, properties: { kind: 'vessel', vessel_id: 2, mmsi: '419002567', name: 'MT Coral Empress', type: 'Chemical Tanker', flag: 'PA', destination: 'Mumbai', speed_kn: 10.0, course_deg: 72, nav_status: 'Under way using engine', timestamp: '2026-08-26T01:47:00Z' } },
  { type: 'Feature', geometry: { type: 'Point', coordinates: [72.10, 18.20] }, properties: { kind: 'vessel', vessel_id: 3, mmsi: '419003891', name: 'Sea Falcon', type: 'Cargo', flag: 'SG', destination: 'Jebel Ali', speed_kn: 13.0, course_deg: 340, nav_status: 'Under way using engine', timestamp: '2026-08-26T04:50:00Z' } },
  { type: 'Feature', geometry: { type: 'Point', coordinates: [72.34, 18.60] }, properties: { kind: 'vessel', vessel_id: 6, mmsi: '419006772', name: 'MT Blue Horizon', type: 'Oil Tanker', flag: 'MH', destination: 'Mundra', speed_kn: 9.0, course_deg: 55, nav_status: 'Under way using engine', timestamp: '2026-08-26T00:02:00Z' } },
  { type: 'Feature', geometry: { type: 'Point', coordinates: [72.86, 18.88] }, properties: { kind: 'vessel', vessel_id: 5, mmsi: '419005336', name: 'Ocean Grace', type: 'General Cargo', flag: 'LR', destination: 'Kochi', speed_kn: 8.5, course_deg: 190, nav_status: 'Under way using engine', timestamp: '2026-08-26T05:42:00Z' } },
]

export const DEMO_TIMELINE: TimelinePoint[] = [
  { incident_id: 1, code: 'INC-2026-0826-01', time: '2026-08-26T05:42:00Z', severity: 'CRITICAL', area_km2: 14.6, vessel_activity: 12, confidence: 94 },
  { incident_id: 2, code: 'INC-2026-0820-02', time: '2026-08-20T05:42:00Z', severity: 'CRITICAL', area_km2: 26.4, vessel_activity: 8, confidence: 90 },
  { incident_id: 3, code: 'INC-2026-0812-03', time: '2026-08-12T05:42:00Z', severity: 'HIGH', area_km2: 7.9, vessel_activity: 5, confidence: 83 },
  { incident_id: 4, code: 'INC-2026-0804-04', time: '2026-08-04T05:42:00Z', severity: 'MEDIUM', area_km2: 5.2, vessel_activity: 3, confidence: 87 },
  { incident_id: 5, code: 'INC-2026-0729-05', time: '2026-07-29T05:42:00Z', severity: 'LOW', area_km2: 2.8, vessel_activity: 1, confidence: 61 },
]

export const DEMO_ALERTS: AlertItem[] = [
  { id: 1, type: 'new_spill_detected', severity: 'CRITICAL', message: 'New CRITICAL slick detected west of Mumbai approaches (INC-2026-0826-01)', incident_id: 1, acknowledged: false, created_at: '2026-08-26T05:42:00Z' },
  { id: 2, type: 'high_confidence_attribution', severity: 'WARNING', message: 'High-confidence candidate 87% — MV Samudra Lakshmi', incident_id: 1, acknowledged: false, created_at: '2026-08-26T06:10:00Z' },
  { id: 3, type: 'critical_spill', severity: 'CRITICAL', message: '[INC-2026-0820-02] Slick near Gulf of Kutch shipping lane', incident_id: 2, acknowledged: true, created_at: '2026-08-20T05:42:00Z' },
  { id: 4, type: 'new_spill_detected', severity: 'WARNING', message: '[INC-2026-0812-03] Sheen off Kochi coast', incident_id: 3, acknowledged: true, created_at: '2026-08-12T05:42:00Z' },
]

function _originTrajectorySteps(): OriginReconstruction['trajectory_steps'] {
  const steps: OriginReconstruction['trajectory_steps'] = []
  let lat = 18.62, lon = 72.35
  const baseTime = new Date('2026-08-26T05:42:00Z')
  for (let i = 0; i < 12; i++) {
    const t = new Date(baseTime.getTime() - (i + 1) * 6 * 3600000)
    const windDir = 250 + 10 * Math.sin(i * 0.5)
    const windSpd = 10 + 3 * Math.cos(i * 0.7)
    const currDir = 240 + 8 * Math.sin(i * 0.3)
    const currSpd = 0.5 + 0.15 * Math.cos(i * 0.4)
    const toRad = (d: number) => d * Math.PI / 180
    lat += 0.03 * Math.cos(toRad(windDir + 180)) + 0.01 * Math.cos(toRad(currDir + 180))
    lon += 0.03 * Math.sin(toRad(windDir + 180)) / Math.cos(toRad(lat)) + 0.01 * Math.sin(toRad(currDir + 180)) / Math.cos(toRad(lat))
    steps.push({
      lat: +lat.toFixed(4), lon: +lon.toFixed(4), time: t.toISOString(),
      wind_dir: +windDir.toFixed(1), wind_speed_kn: +windSpd.toFixed(1),
      current_dir: +currDir.toFixed(1), current_speed_kn: +currSpd.toFixed(2),
      cumulative_km: +((i + 1) * 2.8).toFixed(2),
    })
  }
  return steps
}

export const DEMO_ORIGIN: OriginReconstruction = {
  reconstructed: true,
  origin_lat: 19.21,
  origin_lon: 71.82,
  release_earliest: '2026-08-23T05:42:00Z',
  release_latest: '2026-08-25T23:42:00Z',
  confidence: 'MEDIUM',
  origin_region: {
    type: 'Polygon',
    coordinates: [[[71.55, 19.42], [71.70, 19.55], [71.95, 19.50], [72.10, 19.35], [72.05, 19.10], [71.85, 18.98], [71.60, 19.05], [71.48, 19.22], [71.55, 19.42]]],
  },
  trajectory_steps: _originTrajectorySteps(),
  method_notes: 'Hindcast traced 12 steps (72h) back from detection. Simulated wind/current data used — NOT operational ocean model output. Uncertainty radius: 7.5 km.',
  disclaimer: 'Origin reconstruction uses SIMULATED environmental data. Results indicate probable origin region, NOT confirmed source.',
}

function _whatifSteps(): WhatIfResult['trajectory_steps'] {
  const steps: WhatIfResult['trajectory_steps'] = []
  let lat = 18.66, lon = 72.30
  const baseTime = new Date('2026-08-26T01:47:00Z')
  for (let i = 0; i < 8; i++) {
    const t = new Date(baseTime.getTime() + (i + 1) * 6 * 3600000)
    const toRad = (d: number) => d * Math.PI / 180
    lat += 0.025 * Math.cos(toRad(72))
    lon += 0.025 * Math.sin(toRad(72)) / Math.cos(toRad(lat))
    steps.push({
      lat: +lat.toFixed(4), lon: +lon.toFixed(4), time: t.toISOString(),
      cumulative_km: +((i + 1) * 2.5).toFixed(2),
    })
  }
  return steps
}

export const DEMO_WHATIF: WhatIfResult = {
  vessel_id: 2,
  vessel_name: 'MT Coral Empress',
  release_lat: 18.66,
  release_lon: 72.30,
  release_time: '2026-08-26T01:47:00Z',
  hours_forward: 48,
  trajectory_steps: _whatifSteps(),
  final_lat: 18.86,
  final_lon: 72.50,
  total_drift_km: 20.0,
  match_score: 0.72,
  observed_lat: 18.62,
  observed_lon: 72.35,
  distance_to_observed_km: 12.3,
  disclaimer: 'What-if simulation uses SIMULATED environmental data. This is a DEMO tool for investigative hypothesis testing.',
}
