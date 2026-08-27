// Maritime map (§24): Leaflet + dark tiles + GeoJSON overlays.
import React, { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, CircleMarker, Circle, Polygon, Polyline, Popup, LayersControl, useMap, useMapEvents } from 'react-leaflet'
import type { MapFeature } from '../types'

export function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length > 1) {
      const bounds = L.latLngBounds(points.map(([lat, lon]) => L.latLng(lat, lon)))
      map.fitBounds(bounds.pad(0.25))
    } else if (points.length === 1) {
      map.setView(points[0], 8)
    }
  }, [points])
  return null
}

function ZoomTracker({ onZoom }: { onZoom: (z: number) => void }) {
  const map = useMapEvents({ zoomend: () => onZoom(map.getZoom()), load: () => onZoom(map.getZoom()) })
  return null
}

const sevColor: Record<string, { outer: string; mid: string; inner: string; glow: string }> = {
  CRITICAL: { outer: '#ef444480', mid: '#ef4444b0', inner: '#ef4444', glow: '#ef444440' },
  HIGH:     { outer: '#fb923c80', mid: '#fb923cb0', inner: '#fb923c', glow: '#fb923c40' },
  MEDIUM:   { outer: '#fbbf2480', mid: '#fbbf24b0', inner: '#fbbf24', glow: '#fbbf2440' },
  LOW:      { outer: '#34d39980', mid: '#34d399b0', inner: '#34d399', glow: '#34d39940' },
}

const vesselColor: Record<string, string> = {
  'Oil Tanker': '#f97316',
  'Chemical Tanker': '#a855f7',
  'Crude Tanker': '#ef4444',
  'Product Tanker': '#fb923c',
  'Bulk Carrier': '#3b82f6',
  'Container Ship': '#06b6d4',
  'Cargo': '#64748b',
  'General Cargo': '#6b7280',
  'Fishing': '#22c55e',
  'Tug': '#eab308',
  'Supply Vessel': '#14b8a6',
  'Research': '#8b5cf6',
  'Pilot': '#ec4899',
}

function SpillOverlay({ lat, lon, areaKm2, severity, code, title, confidence, polygon, zoom }: {
  lat: number; lon: number; areaKm2: number; severity: string; code: string; title: string; confidence: number
  polygon?: [number, number][]; zoom: number
}) {
  const c = sevColor[severity] || sevColor.MEDIUM
  const radiusKm = Math.sqrt(areaKm2 / Math.PI)
  const radiusM = radiusKm * 1000
  const showPolygon = zoom >= 9 && polygon && polygon.length > 2

  const rings = [
    { factor: 1.0, color: c.outer, opacity: 0.10, weight: 0.5 },
    { factor: 0.78, color: c.mid, opacity: 0.18, weight: 1 },
    { factor: 0.55, color: c.mid, opacity: 0.30, weight: 1.5 },
    { factor: 0.35, color: c.inner, opacity: 0.45, weight: 2 },
    { factor: 0.18, color: c.inner, opacity: 0.65, weight: 2.5 },
  ]

  return (
    <React.Fragment>
      {/* Concentric rings */}
      {rings.map((ring, i) => (
        <Circle
          key={`ring-${code}-${i}`}
          center={[lat, lon]}
          radius={radiusM * ring.factor}
          pathOptions={{
            color: ring.color,
            fillColor: ring.color,
            fillOpacity: ring.opacity,
            weight: ring.weight,
            className: i === 0 ? 'spill-ring-outer' : undefined,
          }}
        />
      ))}

      {/* Actual spill polygon — visible when zoomed in */}
      {showPolygon && (
        <Polygon
          positions={polygon.map(([lon, lat]) => [lat, lon])}
          pathOptions={{
            color: c.inner,
            fillColor: c.inner,
            fillOpacity: 0.35,
            weight: 2,
            dashArray: '6 3',
            className: 'spill-polygon-edge',
          }}
        >
          <Popup>
            <div style={{ fontFamily: 'monospace', fontSize: 12 }}>
              <b style={{ color: c.inner }}>{code}</b><br />
              {title}<br />
              <span style={{ color: '#94a3b8' }}>
                Severity: {severity}<br />
                Spill area: <b>{areaKm2.toFixed(1)} km²</b><br />
                Radius: ~{radiusKm.toFixed(1)} km<br />
                Confidence: {(confidence * 100).toFixed(0)}%<br />
                <span style={{ color: c.inner, fontSize: 10 }}>▼ Actual spill boundary (SAR-detected)</span>
              </span>
            </div>
          </Popup>
        </Polygon>
      )}

      {/* Center pulse marker */}
      <CircleMarker
        center={[lat, lon]}
        radius={6}
        pathOptions={{ color: c.inner, fillColor: c.inner, fillOpacity: 0.9, weight: 2, className: 'spill-pulse' }}
      >
        <Popup>
          <div style={{ fontFamily: 'monospace', fontSize: 12 }}>
            <b style={{ color: c.inner }}>{code}</b><br />
            {title}<br />
            <span style={{ color: '#94a3b8' }}>
              Severity: {severity}<br />
              Spill area: <b>{areaKm2.toFixed(1)} km²</b><br />
              Radius: ~{radiusKm.toFixed(1)} km<br />
              Confidence: {(confidence * 100).toFixed(0)}%
            </span>
          </div>
        </Popup>
      </CircleMarker>
    </React.Fragment>
  )
}

function VesselMarker({ f, zoom }: { f: MapFeature; zoom: number }) {
  const p = f.properties
  const color = vesselColor[p.type] || '#38bdf8'
  const showLabel = zoom >= 9

  return (
    <CircleMarker
      key={`v${p.vessel_id}`}
      center={[f.geometry.coordinates[1], f.geometry.coordinates[0]]}
      radius={zoom >= 10 ? 5 : zoom >= 8 ? 4 : 3}
      pathOptions={{ color, fillColor: color, fillOpacity: 0.85, weight: 1.5 }}
    >
      <Popup>
        <div style={{ fontFamily: 'monospace', fontSize: 12, minWidth: 200 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block' }} />
            <b style={{ color }}>{p.name}</b>
          </div>
          <div style={{ color: '#94a3b8', lineHeight: 1.6 }}>
            <div><span style={{ color: '#64748b' }}>MMSI:</span> {p.mmsi}</div>
            <div><span style={{ color: '#64748b' }}>Type:</span> {p.type}</div>
            {p.flag && <div><span style={{ color: '#64748b' }}>Flag:</span> 🏴 {p.flag}</div>}
            {p.destination && <div><span style={{ color: '#64748b' }}>Destination:</span> {p.destination}</div>}
            <div style={{ borderTop: '1px solid #1e3050', marginTop: 4, paddingTop: 4 }}>
              <span style={{ color: '#64748b' }}>Speed:</span> {p.speed_kn} kn &nbsp;|&nbsp;
              <span style={{ color: '#64748b' }}>Course:</span> {p.course_deg}°
            </div>
            {p.nav_status && <div style={{ fontSize: 10, color: '#64748b' }}>{p.nav_status}</div>}
            <div style={{ fontSize: 10, color: '#475569', marginTop: 2 }}>AIS: {new Date(p.timestamp).toLocaleString()}</div>
          </div>
        </div>
      </Popup>
      {showLabel && (
        <div className="leaflet-tooltip" style={{ background: 'rgba(15,26,46,0.9)', color, border: `1px solid ${color}40`, fontSize: 9, fontFamily: 'monospace', padding: '2px 5px', borderRadius: 3, whiteSpace: 'nowrap' }}>
          {p.name}
        </div>
      )}
    </CircleMarker>
  )
}

const TILE_SERVICEMAP = [
  { id: 'ocean', name: '🌊 Esri Ocean Base', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}', attr: 'Esri World Ocean' },
  { id: 'osm', name: '🌐 OpenStreetMap', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '&copy; OpenStreetMap contributors' },
  { id: 'satellite', name: '🛰️ Esri Satellite', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: 'Esri World Imagery' },
  { id: 'dark', name: '🌌 Esri Dark Canvas', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', attr: 'Esri Dark Canvas' },
]

export default function MapView({
  features,
  tracks = [],
  center = [18.6, 72.4] as [number, number],
  zoom = 7,
  fitPoints,
  height = '100%',
  showCorridor,
}: {
  features: MapFeature[]
  tracks?: MapFeature[]
  center?: [number, number]
  zoom?: number
  fitPoints?: [number, number][]
  height?: string
  showCorridor?: any | null
}) {
  const [currentZoom, setCurrentZoom] = useState(zoom)
  const [activeTileId, setActiveTileId] = useState('ocean')

  const activeTile = useMemo(() => TILE_SERVICEMAP.find(t => t.id === activeTileId) || TILE_SERVICEMAP[0], [activeTileId])
  const incidents = useMemo(() => features.filter(f => f.properties?.kind === 'incident'), [features])
  const vessels = useMemo(() => features.filter(f => f.properties?.kind === 'vessel'), [features])

  return (
    <div className="relative w-full border border-slate-800/80 shadow-2xl overflow-hidden rounded-2xl" style={{ height }}>
      {/* Sleek Glass Floating Layer Switcher Bar */}
      <div className="absolute top-4 left-4 z-[1000] flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-700/60 bg-slate-900/80 p-1.5 backdrop-blur-xl shadow-2xl">
        <span className="px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
          MAP BASAL:
        </span>
        {TILE_SERVICEMAP.map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTileId(t.id)}
            className={`rounded-xl px-3 py-1.5 font-mono text-[11px] font-semibold transition-all ${
              activeTileId === t.id
                ? 'bg-gradient-to-r from-sky-500 to-teal-400 text-slate-950 shadow-md shadow-sky-500/20 font-bold'
                : 'bg-slate-800/60 text-slate-300 hover:bg-slate-700/80 hover:text-white'
            }`}
          >
            {t.name}
          </button>
        ))}
      </div>

      <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} preferCanvas>
        <ZoomTracker onZoom={setCurrentZoom} />
        <TileLayer url={activeTile.url} attribution={activeTile.attr} maxZoom={19} />

        {/* Spill overlays — concentric rings + polygon on zoom */}
        {incidents.map(f => {
          const p = f.properties
          const geom = f.geometry
          const poly = geom.type === 'Polygon' ? (geom.coordinates[0] as [number, number][]) : undefined
          const centerCoords: [number, number] = geom.type === 'Polygon'
            ? [geom.coordinates[0].reduce((s: number, c: number[]) => s + c[1], 0) / geom.coordinates[0].length,
               geom.coordinates[0].reduce((s: number, c: number[]) => s + c[0], 0) / geom.coordinates[0].length]
            : [geom.coordinates[1], geom.coordinates[0]]

          return (
            <SpillOverlay
              key={`spill-${p.incident_id}`}
              lat={centerCoords[0]}
              lon={centerCoords[1]}
              areaKm2={p.area_km2 || 10}
              severity={p.severity}
              code={p.code}
              title={p.title}
              confidence={p.confidence || 0.8}
              polygon={poly}
              zoom={currentZoom}
            />
          )
        })}

        {/* Vessel positions */}
        {vessels.map(f => (
          <VesselMarker key={`v${f.properties.vessel_id}`} f={f} zoom={currentZoom} />
        ))}

        {/* Vessel trajectories */}
        {tracks.map((t, i) => (
          <Polyline key={`t${i}`}
            positions={(t as any).coordinates.map(([lon, lat]: [number, number]) => [lat, lon])}
            pathOptions={{ color: (t as any).color || '#00FF66', weight: 3, opacity: 0.9 }} />
        ))}

        {/* Drift uncertainty corridor */}
        {showCorridor && (
          <Polygon positions={showCorridor}
            pathOptions={{ color: '#FF5388', dashArray: '6 4', fillOpacity: 0.15, weight: 2 }}>
            <Popup>Predicted drift uncertainty corridor — operational estimate</Popup>
          </Polygon>
        )}

        {fitPoints && <FitBounds points={fitPoints} />}
      </MapContainer>
    </div>
  )
}

import L from 'leaflet'

