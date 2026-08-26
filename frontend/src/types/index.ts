export interface User { id: number; email: string; name: string; role: 'ADMIN' | 'ANALYST' | 'INVESTIGATOR' | 'VIEWER' }

export interface Kpis {
  active_spills: number; high_severity_spills: number; investigations_in_progress: number
  suspect_vessels: number; confirmed_attributions: number; detection_accuracy_pct: number
  avg_investigation_hours: number
}
export interface DashboardSummary {
  kpis: Kpis; mode: string
  recent_alerts: { id: number; type: string; severity: string; message: string; created_at: string }[]
  severity_breakdown: Record<string, number>
  status_breakdown: Record<string, number>
}
export interface IncidentListItem {
  id: number; code: string; title: string; region: string; latitude: number; longitude: number
  detected_at: string; severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; area_km2: number
  detection_confidence: number; status: string; investigation_status: string | null
  top_suspect_vessel: string | null; attribution_confidence: number | null; is_demo: boolean
  flagship: boolean; notes_count: number
}
export interface Detection {
  id: number; t_index: number; centroid: [number, number]; area_km2: number
  perimeter_km: number; confidence: number; severity: string
  severity_factors?: any; detected_at: string; polygon?: any
  elongation_ratio?: number; compactness_index?: number; orientation_deg?: number
}
export interface DriftEstimate {
  movement_km: number; direction_deg: number; speed_kmh: number
  projected_lat: number; projected_lon: number; uncertainty_radius_km: number
  corridor: [number, number][]; confidence: string
}
export interface IncidentDetail extends IncidentListItem {
  observations: { id: number; source: string; sensor: string; resolution_m: number; acquisition_time: string; bbox: number[]; provenance: any }[]
  detections: Detection[]
  drift_estimate: DriftEstimate | null
}
export interface AttributionCandidate {
  rank: number; score: number; likelihood_band: 'HIGH' | 'MEDIUM' | 'LOW'
  vessel_id: number; mmsi: string; imo: string | null; name: string; type: string; flag: string
  factors: Record<string, number>; penalties: Record<string, number>
  explanation: string[]
}
export interface EvidenceItem {
  id: number; category: string; source: string; timestamp: string | null
  value: string; confidence: 'HIGH' | 'MEDIUM' | 'LOW'; explanation: string
}
export interface VesselInfo {
  id: number; mmsi: string; imo: string | null; name: string; type: string; flag: string
  length_m: number | null; beam_m: number | null; destination: string
  last_position?: { latitude: number; longitude: number; timestamp: string; speed_kn: number; course_deg: number; heading_deg: number; nav_status: string }
}
export interface Trajectory {
  type: 'LineString'; coordinates: [number, number][]
  points: { time: string; lat: number; lon: number; speed_kn: number; course_deg: number }[]
}
export interface AlertItem {
  id: number; type: string; severity: 'INFO' | 'WARNING' | 'CRITICAL'
  message: string; incident_id: number | null; acknowledged: boolean; created_at: string
}
export interface ReportData { id: number; title: string; content: Record<string, any>; generated_at: string }
export interface MapFeature {
  type: 'Feature'
  geometry: { type: string; coordinates: any }
  properties: any
}
export interface TimelinePoint {
  incident_id: number; code: string; time: string; severity: string
  area_km2: number; vessel_activity: number; confidence: number
}
export interface AnalysisResult {
  image_id: string; badge?: string; demo_inference?: boolean; model?: any
  preprocessing_stages?: string[]; inference_time_ms?: number
  area_km2?: number; perimeter_km?: number; centroid?: [number, number]
  bbox?: number[]; polygon_geojson?: any; confidence?: number
  pixel_count?: number; persisted_incident_id?: number | null
  elongation_ratio?: number; compactness_index?: number; orientation_deg?: number
}

export interface OriginReconstruction {
  reconstructed: boolean
  origin_lat: number; origin_lon: number
  release_earliest: string; release_latest: string
  confidence: string
  origin_region?: { type: string; coordinates: number[][][] }
  trajectory_steps: { lat: number; lon: number; time: string; wind_dir: number; wind_speed_kn: number; current_dir: number; current_speed_kn: number; cumulative_km: number }[]
  method_notes: string; disclaimer: string
}

export interface WhatIfResult {
  vessel_id: number; vessel_name: string
  release_lat: number; release_lon: number; release_time: string
  hours_forward: number
  trajectory_steps: { lat: number; lon: number; time: string; cumulative_km: number }[]
  final_lat: number; final_lon: number; total_drift_km: number
  match_score: number | null
  observed_lat?: number; observed_lon?: number; distance_to_observed_km?: number
  disclaimer: string
}
