import { useParams, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import type { EvidenceItem as EvItem, IncidentListItem } from '../types'
import { DemoBadge, ErrorState, Loading, Panel, fmtTime } from '../components/ui'

const CAT_COLORS: Record<string, string> = {
  SATELLITE: 'text-accent border-accent/40', AIS: 'text-teal border-teal/40',
  TEMPORAL: 'text-violet-300 border-violet-400/40', SPATIAL: 'text-sky-300 border-sky-400/40',
  ENVIRONMENTAL: 'text-emerald-300 border-emerald-400/40', TRAJECTORY: 'text-amber-300 border-amber-400/40',
}

const catIcon: Record<string, string> = {
  SATELLITE: '🛰️', AIS: '📡', TEMPORAL: '⏱️', SPATIAL: '📍', ENVIRONMENTAL: '🌊',
}

export default function EvidencePage() {
  const { id } = useParams()
  const nav = useNavigate()
  const incidents = useQuery({ queryKey: ['incidents', 'ev'], queryFn: () => api.get<{ items: IncidentListItem[] }>('/api/incidents?limit=50') })
  const ev = useQuery({
    queryKey: ['evidence', id],
    queryFn: () => api.get<{ items: EvItem[]; chain_events: { time: string; label: string; category: string }[]; incident: string }>(`/api/incidents/${id}/evidence`),
    enabled: !!id,
  })

  if (!id) {
    return (
      <Panel title="Evidence & Explainability — select an incident">
        <div className="space-y-2">
          {(incidents.data?.items || []).map(i => (
            <button key={i.id} onClick={() => nav(`/evidence/${i.id}`)}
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
      <h1 className="flex items-center gap-2 font-mono text-lg font-bold">
        Evidence Chain — {id && ev.data?.incident} <DemoBadge />
      </h1>
      {ev.isLoading && <Loading message="Generating evidence chain…" />}
      {ev.error && <ErrorState error={ev.error} retry={ev.refetch} />}

      <div className="grid gap-3 lg:grid-cols-[1fr_360px]">
        <Panel title="Evidence Items — every claim carries source & confidence">
          <div className="space-y-2">
            {(ev.data?.items || []).map(item => (
              <div key={item.id} className={`rounded border-l-2 bg-navy-800/50 p-2.5 ${CAT_COLORS[item.category]?.split(' ')[1] || 'border-navy-600'}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${CAT_COLORS[item.category] || ''}`}>
                    {catIcon[item.category]} {item.category}
                  </span>
                  <span className="text-[10px] text-slate-500">{item.source}</span>
                  <span className="ml-auto font-mono text-[10px] text-slate-500">{fmtTime(item.timestamp)}</span>
                  <ConfidenceChip level={item.confidence} />
                </div>
                <p className="mt-1.5 text-xs text-slate-200">{item.value}</p>
                <p className="mt-1 text-[10px] leading-snug text-slate-500">{item.explanation}</p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Chronological Evidence Timeline">
          <ol className="relative space-y-3 border-l border-navy-600 pl-4">
            {(ev.data?.chain_events || []).map((e, i) => (
              <li key={i} className="relative fade-up" style={{ animationDelay: `${i * 70}ms` }}>
                <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-accent" />
                <p className="font-mono text-[10px] text-slate-500">
                  {new Date(e.time).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false })} UTC
                </p>
                <p className="text-xs text-slate-300">{e.label}</p>
                <p className="font-mono text-[9px] uppercase tracking-wider text-slate-600">{e.category}</p>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </div>
  )
}

function ConfidenceChip({ level }: { level: string }) {
  const map: Record<string, string> = {
    HIGH: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    MEDIUM: 'bg-amber-400/10 text-amber-300 border-amber-400/25',
    LOW: 'bg-red-500/10 text-red-300 border-red-500/30',
  }
  return <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold ${map[level]}`}>{level}</span>
}
