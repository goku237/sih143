import { useQuery } from '@tanstack/react-query'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { LineChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts'
import { api } from '../api/client'
import type { AttributionCandidate, Trajectory, VesselInfo } from '../types'
import { ConfidenceBar, DemoBadge, ErrorState, Loading, Panel, BandBadge, fmtTime, factorLabel } from '../components/ui'
import MapView from '../components/MapView'

const tooltipStyle = { background: '#0f1a2e', border: '1px solid #1e3050', fontSize: 11, borderRadius: 4 }

export default function VesselDetail() {
  const { vesselId } = useParams()
  const [sp] = useSearchParams()
  const incidentId = sp.get('incident')

  const v = useQuery({ queryKey: ['vessel', vesselId], queryFn: () => api.get<VesselInfo>(`/api/vessels/${vesselId}`) })
  const track = useQuery({ queryKey: ['trajectory', vesselId], queryFn: () => api.get<Trajectory>(`/api/vessels/${vesselId}/trajectory`) })
  const attr = useQuery({
    queryKey: ['attribution', incidentId],
    queryFn: () => api.get<{ candidates: AttributionCandidate[] }>(`/api/attribution/${incidentId}`),
    enabled: !!incidentId,
  })

  if (v.isLoading) return <Loading message="Loading vessel dossier…" />
  if (v.error) return <ErrorState error={v.error} retry={v.refetch} />
  const d = v.data!
  const cand = attr.data?.candidates.find(c => c.vessel_id === Number(vesselId))

  let acc = 0
  const cum = (track.data?.points || []).map((p, i) => {
    if (i > 0) {
      const prev = track.data!.points[i - 1]
      const R = 6371
      const dLat = (p.lat - prev.lat) * Math.PI / 180, dLon = (p.lon - prev.lon) * Math.PI / 180
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(prev.lat * Math.PI / 180) * Math.cos(p.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2
      acc += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    }
    return { t: new Date(p.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false }), speed: p.speed_kn, course: p.course_deg, dist: +acc.toFixed(1) }
  })

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-mono text-lg font-bold">{d.name}</h1>
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <span>MMSI <b className="text-slate-300">{d.mmsi}</b></span>
          <span>IMO <b className="text-slate-300">{d.imo || '—'}</b></span>
          <span>{d.type}</span>
          <span>Flag {d.flag}</span>
          {cand && <BandBadge band={cand.likelihood_band} />}
        </div>
      </div>

      {incidentId && (
        <Link to={`/investigation/${incidentId}`} className="inline-block text-xs text-accent hover:underline">← Back to investigation</Link>
      )}

      <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <Panel title="Full AIS Trajectory">
            {track.isLoading && <Loading message="Loading AIS tracks…" />}
            {track.data && (
              <div style={{ height: 340 }}>
                <MapView features={[]} zoom={8}
                  center={[(track.data.coordinates[0]?.[1]) ?? 18, (track.data.coordinates[0]?.[0]) ?? 72]}
                  tracks={[{ ...(track.data as any), color: '#22d3ee' }] as any}
                  fitPoints={track.data.coordinates.slice(0, 30).map(([lon, lat]) => [lat, lon])} />
              </div>
            )}
          </Panel>
          <div className="grid gap-3 md:grid-cols-3">
            <Panel title="Speed (kn)"><ResponsiveContainer width="100%" height={120}><LineChart data={cum}>
              <CartesianGrid stroke="#16243d" strokeDasharray="3 3" /><XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 8 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 8 }} /><Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="speed" stroke="#22d3ee" dot={false} strokeWidth={1.5} /></LineChart></ResponsiveContainer></Panel>
            <Panel title="Course (°)"><ResponsiveContainer width="100%" height={120}><LineChart data={cum}>
              <CartesianGrid stroke="#16243d" strokeDasharray="3 3" /><XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 8 }} />
              <YAxis domain={[0, 360]} tick={{ fill: '#64748b', fontSize: 8 }} /><Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="course" stroke="#a78bfa" dot={false} strokeWidth={1.5} /></LineChart></ResponsiveContainer></Panel>
            <Panel title="Cumulative distance (km)"><ResponsiveContainer width="100%" height={120}><LineChart data={cum}>
              <CartesianGrid stroke="#16243d" strokeDasharray="3 3" /><XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 8 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 8 }} /><Tooltip contentStyle={tooltipStyle} />
              <Line type="monotone" dataKey="dist" stroke="#34d399" dot={false} strokeWidth={1.5} /></LineChart></ResponsiveContainer></Panel>
          </div>
        </div>

        <div className="space-y-3">
          <Panel title="Vessel Profile">
            <dl className="space-y-1 text-[11px]">
              {[['Destination', d.destination || '—'], ['Length', d.length_m ? `${d.length_m} m` : '—'],
                ['Beam', d.beam_m ? `${d.beam_m} m` : '—'], ['Nav status', d.last_position?.nav_status || '—'],
                ['Last SOG', d.last_position ? `${d.last_position.speed_kn} kn` : '—'],
                ['Last COG', d.last_position ? `${d.last_position.course_deg}°` : '—'],
                ['Last position', d.last_position ? `${d.last_position.latitude.toFixed(3)}, ${d.last_position.longitude.toFixed(3)}` : '—'],
                ['Last ping', fmtTime(d.last_position?.timestamp)]].map(([k, val]) => (
                <div key={k} className="flex justify-between border-b border-navy-600/30 pb-0.5">
                  <dt className="text-slate-500">{k}</dt><dd className="font-mono text-slate-300">{String(val)}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          {cand ? (
            <Panel title={`Attribution — ${Math.round(cand.score)}% likelihood`} actions={<DemoBadge label="priority ≠ guilt" />}>
              <div className="space-y-1.5">
                {Object.entries(cand.factors).map(([k, val]) => (
                  <ConfidenceBar key={k} label={factorLabel(k)} value={val} />
                ))}
              </div>
              <ul className="mt-3 space-y-1 border-t border-navy-600/50 pt-2">
                {cand.explanation.map((e, i) => (
                  <li key={i} className="flex gap-1.5 text-[10px] leading-snug text-slate-400"><span className="text-accent">▸</span>{e}</li>
                ))}
              </ul>
            </Panel>
          ) : incidentId ? (
            <Panel><p className="p-3 text-center text-xs text-slate-500">Not an attribution candidate for this incident.</p></Panel>
          ) : null}
        </div>
      </div>
    </div>
  )
}
