import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { MapFeature, Trajectory } from '../types'
import { DEMO_MAP_FEATURES } from '../lib/demoData'
import MapView from '../components/MapView'
import { DemoBadge, Loading, Panel } from '../components/ui'

export default function MaritimeMap() {
  const mapData = useQuery({ queryKey: ['map'], queryFn: () => api.get<{ features: MapFeature[] }>('/api/dashboard/map'), retry: false })
  const [showVessels, setShowVessels] = useState(true)
  const [showSpills, setShowSpills] = useState(true)
  const [trackMmsi, setTrackMmsi] = useState<number | ''>('')
  const track = useQuery({
    queryKey: ['trajectory', trackMmsi],
    queryFn: () => api.get<Trajectory>(`/api/vessels/${trackMmsi}/trajectory`),
    enabled: !!trackMmsi,
    retry: false,
  })

  const allFeatures = mapData.data?.features ?? DEMO_MAP_FEATURES
  const features = useMemo(() => allFeatures.filter(f =>
    f.properties.kind === 'incident' ? showSpills : showVessels), [allFeatures, showVessels, showSpills])
  const vessels = useMemo(() => allFeatures.filter(f => f.properties.kind === 'vessel'), [allFeatures])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="text-sm font-semibold uppercase tracking-widest text-slate-400">Live Maritime Map</h1>
        <DemoBadge />
      </div>
      <Panel>
        <div className="mb-2 flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-1.5 text-slate-400">
            <input type="checkbox" checked={showSpills} onChange={e => setShowSpills(e.target.checked)} className="accent-cyan-400" /> Spill overlays
          </label>
          <label className="flex items-center gap-1.5 text-slate-400">
            <input type="checkbox" checked={showVessels} onChange={e => setShowVessels(e.target.checked)} className="accent-cyan-400" /> Vessel positions
          </label>
          <label className="flex items-center gap-2 text-slate-400">
            Track replay:
            <select value={trackMmsi} onChange={e => setTrackMmsi(Number(e.target.value) || '')}
              className="rounded border border-navy-600 bg-navy-800 px-2 py-1 text-xs outline-none">
              <option value="">— select vessel —</option>
              {vessels.map((f: any) => (
                <option key={f.properties.vessel_id} value={f.properties.vessel_id}>{f.properties.name}</option>
              ))}
            </select>
          </label>
          {track.isFetching && <span className="text-[10px] text-slate-500">Loading AIS tracks…</span>}
        </div>
        <div style={{ height: 'calc(100vh - 220px)' }}>
          {mapData.isLoading ? <Loading message="Loading maritime layers…" /> :
            <MapView
              features={features}
              tracks={track.data ? [{ ...(track.data as any), color: '#22d3ee' }] as any : []}
              fitPoints={[[22.6, 69], [9.5, 84]]}
            />}
        </div>
      </Panel>
    </div>
  )
}
