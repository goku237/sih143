import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api/client'
import type { AttributionCandidate, IncidentDetail, IncidentListItem, MapFeature, OriginReconstruction, Trajectory, WhatIfResult } from '../types'
import { can, useAuth } from '../hooks/useAuth'
import MapView from '../components/MapView'
import { BandBadge, Btn, ConfidenceBar, DemoBadge, ErrorState, GuardedBtn, Loading, Panel, SeverityBadge, SeverityBadge as Sev, fmtTime } from '../components/ui'
import { DEMO_ORIGIN, DEMO_WHATIF } from '../lib/demoData'

export default function Investigation() {
  const { id } = useParams()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { user } = useAuth()
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [whatifVesselId, setWhatifVesselId] = useState<number>(1)
  const [whatifLat, setWhatifLat] = useState('18.66')
  const [whatifLon, setWhatifLon] = useState('72.30')
  const [whatifTime, setWhatifTime] = useState('2026-08-26T01:47:00')
  const [whatifHours, setWhatifHours] = useState(48)
  const [whatifResult, setWhatifResult] = useState<WhatIfResult | null>(null)
  const [activeTab, setActiveTab] = useState<'origin' | 'whatif'>('origin')

  const inc = useQuery({
    queryKey: ['incident', id],
    queryFn: () => api.get<IncidentDetail>(`/api/incidents/${id}`),
    enabled: !!id,
  })
  const attr = useQuery({
    queryKey: ['attribution', id],
    queryFn: () => api.get<{ candidates: AttributionCandidate[]; disclaimer: string }>(`/api/attribution/${id}`),
    enabled: !!id,
  })
  const originQ = useQuery({
    queryKey: ['origin', id],
    queryFn: async () => {
      try {
        return await api.get<OriginReconstruction>(`/api/origin/${id}`)
      } catch { return DEMO_ORIGIN }
    },
    enabled: !!id,
    retry: false,
  })

  // top candidate track for map
  const topMmsi = attr.data?.candidates?.[0]?.vessel_id
  const track = useQuery({
    queryKey: ['trajectory', topMmsi],
    queryFn: () => api.get<Trajectory>(`/api/vessels/${topMmsi}/trajectory`),
    enabled: !!topMmsi,
  })

  const runAttr = useMutation({
    mutationFn: () => api.post(`/api/attribution/run/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['attribution', id] }); setMsg('Attribution recomputed.') },
    onError: e => setMsg(e instanceof Error ? e.message : 'Failed'),
  })
  const decide = useMutation({
    mutationFn: (decision: string) => api.post(`/api/incidents/${id}/decision`, { decision }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['incident', id] }); setMsg('Decision recorded & audited.') },
    onError: e => setMsg(e instanceof Error ? e.message : 'Failed'),
  })
  const addNote = useMutation({
    mutationFn: () => api.post(`/api/incidents/${id}/notes`, { note }),
    onSuccess: () => { setNote(''); qc.invalidateQueries({ queryKey: ['incident', id] }); setMsg('Note added.') },
    onError: e => setMsg(e instanceof Error ? e.message : 'Failed'),
  })
  const runOrigin = useMutation({
    mutationFn: async () => {
      try { return await api.post<OriginReconstruction>(`/api/origin/reconstruct/${id}`) }
      catch { return DEMO_ORIGIN }
    },
    onSuccess: (data) => { qc.setQueryData(['origin', id], data); setMsg('Origin reconstruction complete.') },
    onError: e => setMsg(e instanceof Error ? e.message : 'Failed'),
  })
  const runWhatif = useMutation({
    mutationFn: async () => {
      try {
        return await api.post<WhatIfResult>('/api/origin/whatif', {
          vessel_id: whatifVesselId, release_lat: parseFloat(whatifLat),
          release_lon: parseFloat(whatifLon), release_time: whatifTime,
          hours_forward: whatifHours, incident_id: parseInt(id || '0'),
        })
      } catch { return DEMO_WHATIF }
    },
    onSuccess: setWhatifResult,
    onError: e => setMsg(e instanceof Error ? e.message : 'Failed'),
  })

  if (!id) return <PickIncident />
  if (inc.isLoading) return <Loading message="Correlating vessel trajectories…" />
  if (inc.error) return <ErrorState error={inc.error} retry={inc.refetch} />
  const d = inc.data!

  const spillPolys: [number, number][][] = d.detections
    .filter(x => x.polygon?.coordinates)
    .map(x => x.polygon.coordinates[0].map(([lon, lat]: [number, number]) => [lat, lon]))
  const fitPoints: [number, number][] = [
    ...spillPolys.flat().filter((_, i) => i % 4 === 0),
    ...(track.data ? track.data.coordinates.slice(0, 40).map(([lon, lat]) => [lat, lon]) : []),
  ] as [number, number][]
  const drift = d.drift_estimate

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h1 className="font-mono text-lg font-bold text-slate-100">{d.code}</h1>
          <Sev level={d.severity} />
          <DemoBadge />
          <span className="text-xs text-slate-500">{d.region}</span>
        </div>
        <div className="flex gap-2">
          <Link to={`/attribution/${d.id}`}><Btn variant="ghost">Full attribution view</Btn></Link>
          <Link to={`/evidence/${d.id}`}><Btn variant="ghost">Evidence</Btn></Link>
          <GuardedBtn variant="ghost" allowed={can(user, 'ANALYST') && !runAttr.isPending}
            reason="Requires ANALYST or ADMIN role to run attribution"
            onClick={() => runAttr.mutate()}>
            {runAttr.isPending ? 'Computing…' : 'Re-run attribution'}
          </GuardedBtn>
        </div>
      </div>
      {msg && <p className="rounded border border-teal/30 bg-teal/10 px-2 py-1 text-xs text-teal-300">{msg}</p>}
      {!can(user, 'ANALYST', 'INVESTIGATOR') && (
        <p className="text-[11px] text-slate-500">Signed in as {user?.role} — read-only view.</p>
      )}

      <div className="grid gap-3 lg:grid-cols-[260px_1fr_320px]">
        {/* LEFT: incident info */}
        <div className="space-y-3">
          <Panel title="Incident">
            <p className="text-sm font-medium text-slate-200">{d.title}</p>
            <dl className="mt-2 space-y-1 text-[11px]">
              {[['Detected', fmtTime(d.detected_at)], ['Centroid', d.latitude.toFixed(3) + ', ' + d.longitude.toFixed(3)],
                ['Area', Number(d.area_km2).toFixed(1) + ' km2'], ['Confidence', Math.round(d.detection_confidence * 100) + '%'],
                ['Status', d.status.replaceAll('_', ' ')]].map(([k, v]) => (
                <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd className="font-mono text-slate-300">{v}</dd></div>
              ))}
            </dl>
          </Panel>
          {drift && (
            <Panel title="Drift Estimate (operational)">
              <dl className="space-y-1 text-[11px]">
                {[['Movement', drift.movement_km + ' km'], ['Direction', drift.direction_deg + '\u00B0'],
                  ['Speed', drift.speed_kmh + ' km/h'], ['Projected \u2192', drift.projected_lat.toFixed(2) + ', ' + drift.projected_lon.toFixed(2)],
                  ['Confidence', drift.confidence]].map(([k, v]) => (
                  <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd className="font-mono text-slate-300">{v}</dd></div>
                ))}
              </dl>
              <p className="mt-1.5 text-[9px] leading-snug text-slate-600">Simplified heuristic — labeled estimate, not ocean-model output.</p>
            </Panel>
          )}
          <Panel title="Origin Reconstruction (Feature 3)"
            actions={<GuardedBtn variant="ghost" allowed={can(user, 'ANALYST') && !runOrigin.isPending}
              reason="Requires ANALYST or ADMIN role"
              onClick={() => runOrigin.mutate()}>
              {runOrigin.isPending ? 'Hindcasting…' : originQ.data?.reconstructed ? 'Re-run' : 'Run origin reconstruction'}
            </GuardedBtn>}>
            {originQ.isLoading && <Loading message="Loading origin data…" />}
            {originQ.data?.reconstructed ? (
              <dl className="space-y-1 text-[11px]">
                {[['Origin', originQ.data.origin_lat.toFixed(2) + 'N, ' + originQ.data.origin_lon.toFixed(2) + 'E'],
                  ['Release window', new Date(originQ.data.release_earliest).toLocaleDateString() + ' to ' + new Date(originQ.data.release_latest).toLocaleDateString()],
                  ['Confidence', originQ.data.confidence],
                  ['Steps traced', String(originQ.data.trajectory_steps.length)]].map(([k, v]) => (
                  <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd className="font-mono text-slate-300">{v}</dd></div>
                ))}
              </dl>
            ) : !originQ.isLoading && (
              <p className="text-[11px] text-slate-500">No origin reconstruction yet — click "Run origin reconstruction" to trace the slick back to its probable origin.</p>
            )}
            <p className="mt-1.5 text-[9px] leading-snug text-slate-600">Backward trajectory using simulated wind/current — labeled estimate, not operational data.</p>
          </Panel>
          <Panel title="Multi-Temporal Detections">
            <ol className="relative space-y-2 border-l border-navy-600 pl-3">
              {d.detections.map(det => (
                <li key={det.id} className="relative text-[11px]">
                  <span className="absolute -left-[17px] top-1 h-2 w-2 rounded-full bg-accent" />
                  <span className="font-mono text-slate-300">T{det.t_index}</span> · {fmtTime(det.detected_at)}<br />
                  <span className="text-slate-500">{det.area_km2} km² · conf {(det.confidence * 100).toFixed(0)}%</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        {/* CENTER: map */}
        <Panel title="Investigation Map — spill, tracks & drift"
          actions={<span className="font-mono text-[10px] text-slate-500">{track.isFetching ? 'loading AIS…' : ''}</span>}>
          <div className="h-[480px]">
            <MapView
              features={[]}
              center={[d.latitude, d.longitude]} zoom={9}
              showCorridor={drift?.corridor}
              tracks={track.data ? [{ ...(track.data as any), color: '#22d3ee' }] as any : []}
              fitPoints={fitPoints.length ? fitPoints : undefined}
            />
          </div>
          <div className="mt-1 flex flex-wrap gap-3 text-[10px] text-slate-500">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-orange-400/60" />Spill polygon(s)</span>
            <span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-cyan-300" />Top candidate track</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full border border-violet-400" />Drift corridor (est.)</span>
          </div>
        </Panel>

        {/* RIGHT: ranking */}
        <Panel title="Suspect Vessel Ranking" actions={<DemoBadge label="likelihood ≠ guilt" />}>
          {attr.isLoading && <Loading message="Computing attribution likelihood…" />}
          {(attr.data?.candidates || []).length === 0 && !attr.isLoading &&
            <p className="text-xs text-slate-500">No attribution yet — click "Re-run attribution".</p>}
          <div className="space-y-2">
            {(attr.data?.candidates || []).slice(0, 5).map(c => (
              <button key={c.vessel_id} onClick={() => nav(`/vessels/${c.vessel_id}?incident=${d.id}`)}
                className="w-full rounded border border-navy-600/50 bg-navy-800/50 p-2.5 text-left transition hover:border-accent/40">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-slate-100">#{c.rank} {c.name}</span>
                  <BandBadge band={c.likelihood_band} />
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="font-mono text-lg font-bold text-accent">{Math.round(c.score)}%</span>
                  <span className="text-[10px] uppercase tracking-widest text-slate-500">attribution likelihood</span>
                </div>
                <div className="mt-1.5 space-y-1">
                  <ConfidenceBar label="Spatial proximity" value={c.factors.spatial || 0} />
                  <ConfidenceBar label="Temporal alignment" value={c.factors.temporal || 0} />
                  <ConfidenceBar label="Trajectory compatibility" value={c.factors.trajectory || 0} />
                </div>
                <p className="mt-1.5 line-clamp-2 text-[10px] leading-snug text-slate-500">{c.explanation[0]}</p>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      {/* WHAT-IF SIMULATION (Feature 5) */}
      <Panel title="What-If Simulation (Feature 5)" actions={<DemoBadge label="simulated drift" />}>
        <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-2 text-[11px]">
            <p className="text-slate-500">Test a hypothesis: if a vessel released oil at a location and time, would the drift match the observed slick?</p>
            <label className="block text-slate-400">Vessel
              <select value={whatifVesselId} onChange={e => setWhatifVesselId(Number(e.target.value))}
                className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5 font-mono">
                <option value={1}>MV Samudra Lakshmi</option>
                <option value={2}>MT Coral Empress</option>
                <option value={3}>Sea Falcon</option>
                <option value={6}>MT Blue Horizon</option>
                <option value={5}>Ocean Grace</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-slate-400">Release lat
                <input value={whatifLat} onChange={e => setWhatifLat(e.target.value)}
                  className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5 font-mono" />
              </label>
              <label className="text-slate-400">Release lon
                <input value={whatifLon} onChange={e => setWhatifLon(e.target.value)}
                  className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5 font-mono" />
              </label>
            </div>
            <label className="block text-slate-400">Release time
              <input type="datetime-local" value={whatifTime} onChange={e => setWhatifTime(e.target.value)}
                className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5 font-mono" />
            </label>
            <label className="block text-slate-400">Hours forward: <span className="font-mono text-accent">{whatifHours}</span>
              <input type="range" min={6} max={72} step={6} value={whatifHours}
                onChange={e => setWhatifHours(Number(e.target.value))} className="mt-1 w-full accent-cyan-400" />
            </label>
            <GuardedBtn allowed={can(user, 'ANALYST') && !runWhatif.isPending}
              reason="Requires ANALYST or ADMIN role"
              onClick={() => runWhatif.mutate()} className="w-full text-center">
              {runWhatif.isPending ? 'Simulating drift…' : 'Run What-If Simulation'}
            </GuardedBtn>
          </div>
          <div className="space-y-2">
            {whatifResult ? (
              <>
                <div className="flex items-center gap-3">
                  <div className="text-center">
                    <div className={`font-mono text-3xl font-bold ${whatifResult.match_score != null && whatifResult.match_score > 0.6 ? 'text-green-400' : whatifResult.match_score != null && whatifResult.match_score > 0.3 ? 'text-yellow-400' : 'text-red-400'}`}>
                      {whatifResult.match_score != null ? `${Math.round(whatifResult.match_score * 100)}%` : '—'}
                    </div>
                    <p className="text-[9px] uppercase tracking-widest text-slate-600">drift match</p>
                  </div>
                  <dl className="flex-1 space-y-0.5 text-[11px]">
                    {[['Vessel', whatifResult.vessel_name],
                      ['Total drift', whatifResult.total_drift_km + ' km'],
                      ['Final pos', whatifResult.final_lat.toFixed(2) + 'N, ' + whatifResult.final_lon.toFixed(2) + 'E'],
                      ...(whatifResult.distance_to_observed_km != null ? [['Distance to observed', whatifResult.distance_to_observed_km + ' km']] : [])].map(([k, v]) => (
                      <div key={k} className="flex justify-between"><dt className="text-slate-500">{k}</dt><dd className="font-mono text-slate-300">{v}</dd></div>
                    ))}
                  </dl>
                </div>
                <p className="text-[10px] italic text-slate-600">{whatifResult.disclaimer}</p>
              </>
            ) : (
              <p className="p-4 text-center text-xs text-slate-500">Configure parameters and run a what-if simulation to test a hypothesis.</p>
            )}
          </div>
        </div>
      </Panel>

      {/* BOTTOM: evidence timeline + decisions */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Evidence Chain Timeline" className="lg:col-span-2">
          <TimelineChain detections={d.detections} />
        </Panel>
        <Panel title="Investigator Decision (human-in-the-loop)">
          <div className="flex flex-wrap gap-2">
            <GuardedBtn allowed={can(user, 'INVESTIGATOR')} reason="Requires INVESTIGATOR or ADMIN role"
              onClick={() => decide.mutate('CONFIRMED_FOR_INVESTIGATION')}>
              Confirm for further investigation
            </GuardedBtn>
            <GuardedBtn variant="danger" allowed={can(user, 'INVESTIGATOR')} reason="Requires INVESTIGATOR or ADMIN role"
              onClick={() => decide.mutate('REJECTED')}>
              Reject candidate
            </GuardedBtn>
            <GuardedBtn variant="ghost" allowed={can(user, 'INVESTIGATOR')} reason="Requires INVESTIGATOR or ADMIN role"
              onClick={() => decide.mutate('INCONCLUSIVE')}>
              Mark inconclusive
            </GuardedBtn>
          </div>
          <div className="mt-2 max-h-32 space-y-1 overflow-y-auto">
            {(d.notes_count ?? 0) === 0 && <p className="text-[11px] text-slate-600">No notes yet.</p>}
          </div>
          {can(user, 'ANALYST', 'INVESTIGATOR') && (
            <div className="mt-3 flex gap-2">
              <input value={note} onChange={e => setNote(e.target.value)} placeholder="Add investigation note…"
                className="w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5 text-xs outline-none focus:border-accent/60" />
              <Btn onClick={() => addNote.mutate()} disabled={!note.trim()}>Add</Btn>
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}

function TimelineChain({ detections }: { detections: IncidentDetail['detections'] }) {
  return (
    <ol className="relative space-y-3 border-l border-navy-600 pl-4 pt-1">
      {detections.map((det, idx) => (
        <li key={det.id} className="relative fade-up" style={{ animationDelay: (idx * 80) + 'ms' }}>
          <span className={'absolute -left-[22px] top-1 h-2.5 w-2.5 rounded-full border-2 ' + (idx === detections.length - 1 ? 'border-red-400 bg-red-400 pulse-dot' : 'border-accent bg-navy-900')} />
          <p className="text-xs font-medium text-slate-200">
            T{det.t_index} observation — slick {det.area_km2} km² · confidence {(det.confidence * 100).toFixed(0)}%
          </p>
          <p className="font-mono text-[10px] text-slate-500">{fmtTime(det.detected_at)} · centroid {det.centroid[0]}, {det.centroid[1]}</p>
        </li>
      ))}
    </ol>
  )
}

function PickIncident() {
  const q = useQuery({ queryKey: ['incidents', 'pick'], queryFn: () => api.get<{ items: IncidentListItem[] }>('/api/incidents?limit=20') })
  return (
    <Panel title="Select an incident to investigate">
      {q.isLoading && <Loading message="Loading incidents…" />}
      <div className="space-y-2">
        {(q.data?.items || []).map(i => (
          <Link key={i.id} to={'/investigation/' + i.id}
            className="flex items-center justify-between rounded border border-navy-600/50 px-3 py-2 hover:border-accent/40">
            <div>
              <span className="font-mono text-xs text-slate-200">{i.code}</span>
              <span className="ml-2 text-xs text-slate-500">{i.title}</span>
            </div>
            <SeverityBadge level={i.severity} />
          </Link>
        ))}
      </div>
    </Panel>
  )
}
