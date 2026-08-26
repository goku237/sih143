import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import type { AttributionCandidate, IncidentListItem } from '../types'
import { BandBadge, Btn, ConfidenceBar, DemoBadge, ErrorState, Loading, Panel, factorLabel } from '../components/ui'

export default function Attribution() {
  const params = useParams()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const incidentId = params.id || sp.get('incident')
  const incidents = useQuery({ queryKey: ['incidents', 'all'], queryFn: () => api.get<{ items: IncidentListItem[] }>('/api/incidents?limit=50') })
  const attr = useQuery({
    queryKey: ['attribution', incidentId],
    queryFn: () => api.get<{ candidates: AttributionCandidate[]; disclaimer: string; incident: string }>(`/api/attribution/${incidentId}`),
    enabled: !!incidentId,
  })

  if (!incidentId) {
    return (
      <Panel title="Vessel Attribution — choose an incident">
        <div className="space-y-2">
          {(incidents.data?.items || []).map(i => (
            <button key={i.id} onClick={() => nav(`/attribution/${i.id}`)}
              className="flex w-full items-center justify-between rounded border border-navy-600/50 px-3 py-2 text-left hover:border-accent/40">
              <span className="font-mono text-xs text-slate-200">{i.code}</span>
              <span className="text-xs text-slate-500">{i.title}</span>
            </button>
          ))}
        </div>
      </Panel>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-mono text-lg font-bold">Attribution — {attr.data?.incident || `#${incidentId}`}</h1>
        <DemoBadge label="investigation priority only" />
      </div>
      {attr.error && <ErrorState error={attr.error} retry={attr.refetch} />}
      {attr.isLoading && <Loading message="Computing attribution likelihood…" />}
      <p className="text-[11px] italic text-slate-500">{attr.data?.disclaimer}</p>

      <div className="grid gap-3 xl:grid-cols-2">
        {(attr.data?.candidates || []).map((c, idx) => (
          <Panel key={c.vessel_id}
            title={`#${c.rank} ${c.name}`}
            actions={<span className="flex items-center gap-2"><BandBadge band={c.likelihood_band} />
              <Btn variant="ghost" onClick={() => nav(`/vessels/${c.vessel_id}?incident=${incidentId}`)}>Details</Btn></span>}>
            <div className="flex items-start gap-4">
              <div className="text-center">
                <div className={`font-mono text-4xl font-bold ${idx === 0 ? 'text-accent' : 'text-slate-300'}`}>
                  {Math.round(c.score)}<span className="text-base">%</span>
                </div>
                <p className="mt-0.5 text-[9px] uppercase tracking-widest text-slate-600">likelihood</p>
                {Object.keys(c.penalties).length > 0 && (
                  <p className="mt-1 font-mono text-[9px] text-red-400">-{Math.round(Object.values(c.penalties).reduce((a, b) => a + b, 0) * 100)}% penalties</p>
                )}
              </div>
              <div className="w-full space-y-1.5">
                {Object.entries(c.factors).map(([k, v]) => (
                  <ConfidenceBar key={k} label={factorLabel(k)} value={v} hint={k} />
                ))}
              </div>
            </div>
            <div className="mt-3 border-t border-navy-600/50 pt-2">
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Why ranked #{c.rank}</p>
              <ul className="space-y-1">
                {c.explanation.map((e, i) => (
                  <li key={i} className="flex gap-1.5 text-[11px] leading-snug text-slate-400">
                    <span className="text-accent">▸</span>{e}
                  </li>
                ))}
              </ul>
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 border-t border-navy-600/50 pt-2 text-[10px]">
              <div><dt className="inline text-slate-500">MMSI </dt><dd className="inline font-mono text-slate-300">{c.mmsi}</dd></div>
              <div><dt className="inline text-slate-500">IMO </dt><dd className="inline font-mono text-slate-300">{c.imo || '—'}</dd></div>
              <div><dt className="inline text-slate-500">Type </dt><dd className="inline text-slate-300">{c.type}</dd></div>
              <div><dt className="inline text-slate-500">Flag </dt><dd className="inline text-slate-300">{c.flag}</dd></div>
            </dl>
          </Panel>
        ))}
      </div>
    </div>
  )
}
