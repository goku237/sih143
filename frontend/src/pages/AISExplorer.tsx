import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { LineChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts'
import { api } from '../api/client'
import type { MapFeature, Trajectory, VesselInfo } from '../types'
import MapView from '../components/MapView'
import { ErrorState, Loading, Panel, fmtTime } from '../components/ui'

const tooltipStyle = { background: '#0f1a2e', border: '1px solid #1e3050', fontSize: 11, borderRadius: 4 }

export default function AISExplorer() {
  const vessels = useQuery({ queryKey: ['vessels'], queryFn: () => api.get<VesselInfo[]>('/api/vessels') })
  const [selected, setSelected] = useState<number | null>(null)
  const [typeFilter, setTypeFilter] = useState('')
  const track = useQuery({
    queryKey: ['trajectory', selected],
    queryFn: () => api.get<Trajectory>(`/api/vessels/${selected}/trajectory`),
    enabled: !!selected,
  })

  const types = useMemo(() => [...new Set((vessels.data || []).map(v => v.type))].sort(), [vessels.data])
  const filtered = (vessels.data || []).filter(v => !typeFilter || v.type === typeFilter)

  const sel = (vessels.data || []).find(v => v.id === selected)
  const speedData = (track.data?.points || []).map(p => ({
    t: new Date(p.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false }),
    speed: p.speed_kn,
  }))

  return (
    <div className="grid gap-3 lg:grid-cols-[280px_1fr]">
      <Panel title="Vessels (AIS)">
        {vessels.isLoading && <Loading message="Loading AIS registry…" />}
        {vessels.error && <ErrorState error={vessels.error} retry={vessels.refetch} />}
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
          className="mb-2 w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5 text-xs outline-none">
          <option value="">All vessel types</option>
          {types.map(t => <option key={t}>{t}</option>)}
        </select>
        <div className="max-h-[60vh] space-y-1 overflow-y-auto pr-1">
          {filtered.map(v => (
            <button key={v.id} onClick={() => setSelected(v.id)}
              className={`w-full rounded px-2 py-1.5 text-left text-xs transition ${selected === v.id ? 'bg-accent/10 text-accent' : 'text-slate-400 hover:bg-navy-800'}`}>
              <span className="block truncate font-medium">{v.name}</span>
              <span className="font-mono text-[10px] text-slate-500">{v.mmsi} · {v.type}</span>
            </button>
          ))}
        </div>
      </Panel>

      <div className="space-y-3">
        {!selected && <Panel><p className="p-6 text-center text-xs text-slate-500">Select a vessel to reconstruct its AIS trajectory.</p></Panel>}
        {sel && (
          <Panel title={`${sel.name} — ${sel.mmsi}`} actions={<span className="font-mono text-[10px] text-slate-500">{sel.flag || '—'} · IMO {sel.imo || '—'}</span>}>
            {track.error && <ErrorState error={track.error} retry={track.refetch} />}
            {track.isLoading && <Loading message="Reconstructing trajectory…" />}
            {track.data && (
              <>
                <div style={{ height: 320 }}>
                  <MapView features={[] as MapFeature[]} zoom={8}
                    center={[(track.data.coordinates[0]?.[1]) ?? 18, (track.data.coordinates[0]?.[0]) ?? 72]}
                    tracks={[{ ...(track.data as any), color: '#22d3ee' }] as any}
                    fitPoints={track.data.coordinates.slice(0, 30).map(([lon, lat]) => [lat, lon])}
                  />
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="mb-1 text-[10px] uppercase tracking-widest text-slate-500">Speed over time (kn)</p>
                    <ResponsiveContainer width="100%" height={140}>
                      <LineChart data={speedData}>
                        <CartesianGrid stroke="#16243d" strokeDasharray="3 3" />
                        <XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 9 }} />
                        <YAxis tick={{ fill: '#64748b', fontSize: 9 }} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Line type="monotone" dataKey="speed" stroke="#22d3ee" dot={false} strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <dl className="grid grid-cols-2 content-start gap-x-4 gap-y-1 pt-1 text-[11px]">
                    {[['Destination', sel.destination || '—'], ['Length', sel.length_m ? `${sel.length_m} m` : '—'],
                      ['Beam', sel.beam_m ? `${sel.beam_m} m` : '—'], ['Nav status', sel.last_position?.nav_status || '—'],
                      ['Last position', sel.last_position ? `${sel.last_position.latitude.toFixed(3)}, ${sel.last_position.longitude.toFixed(3)}` : '—'],
                      ['Last AIS ping', fmtTime(sel.last_position?.timestamp)]].map(([k, v]) => (
                      <div key={k}><dt className="inline text-slate-500">{k}: </dt><dd className="inline font-mono text-slate-300">{String(v)}</dd></div>
                    ))}
                  </dl>
                </div>
              </>
            )}
          </Panel>
        )}
      </div>
    </div>
  )
}
