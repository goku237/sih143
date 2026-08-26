import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { History } from 'lucide-react'
import { api } from '../api/client'
import type { IncidentListItem } from '../types'
import { DEMO_INCIDENTS } from '../lib/demoData'
import { EmptyState, Loading, Panel, SeverityBadge, StatusDot, fmtTime } from '../components/ui'

export default function HistoricalIncidents() {
  const [severity, setSeverity] = useState('')
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const q = useQuery({
    queryKey: ['incidents', severity, status, search],
    queryFn: () => api.get<{ total: number; items: IncidentListItem[] }>(
      `/api/incidents?${new URLSearchParams({ ...(severity && { severity }), ...(status && { status }), ...(search && { search }) })}`),
    retry: false,
  })

  const items = q.data?.items ?? DEMO_INCIDENTS
  const filtered = items.filter(i =>
    (!severity || i.severity === severity) &&
    (!status || i.status === status) &&
    (!search || i.code.toLowerCase().includes(search.toLowerCase()) || i.title.toLowerCase().includes(search.toLowerCase()))
  )

  return (
    <div className="space-y-3">
      <h1 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-slate-400">
        <History size={14} /> Historical Incidents ({q.data?.total ?? filtered.length})
      </h1>
      <Panel>
        <div className="mb-3 flex flex-wrap gap-2 text-xs">
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search code or title…"
            className="w-52 rounded border border-navy-600 bg-navy-800 px-2 py-1.5 outline-none focus:border-accent/60" />
          <select value={severity} onChange={e => setSeverity(e.target.value)}
            className="rounded border border-navy-600 bg-navy-800 px-2 py-1.5 outline-none">
            <option value="">All severities</option>{['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map(s => <option key={s}>{s}</option>)}
          </select>
          <select value={status} onChange={e => setStatus(e.target.value)}
            className="rounded border border-navy-600 bg-navy-800 px-2 py-1.5 outline-none">
            <option value="">All statuses</option>
            {['DETECTED', 'UNDER_REVIEW', 'CONFIRMED_FOR_INVESTIGATION', 'INCONCLUSIVE', 'REJECTED', 'CLOSED'].map(s =>
              <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
          </select>
        </div>
        {q.isLoading && <Loading message="Querying incident database…" />}
        {!q.isLoading && filtered.length === 0 &&
          <EmptyState title="No incidents match the filters" />}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-navy-600/60 font-mono text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                {['Incident', 'Detected', 'Region', 'Area km²', 'Severity', 'Status', 'Top candidate', 'Confidence', ''].map(h =>
                  <th key={h} className="px-2 py-2">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {filtered.map(i => (
                <tr key={i.id} className="border-b border-navy-600/30 transition hover:bg-navy-800/40">
                  <td className="px-2 py-2"><Link to={`/investigation/${i.id}`} className="font-mono font-semibold text-accent hover:underline">{i.code}</Link>
                    <div className="max-w-[220px] truncate text-[10px] text-slate-500">{i.title}</div></td>
                  <td className="px-2 py-2 font-mono text-[10px] text-slate-400">{fmtTime(i.detected_at)}</td>
                  <td className="px-2 py-2 text-[10px] text-slate-400">{i.region}</td>
                  <td className="px-2 py-2 font-mono">{Number(i.area_km2).toFixed(1)}</td>
                  <td className="px-2 py-2"><SeverityBadge level={i.severity} /></td>
                  <td className="px-2 py-2"><StatusDot status={i.status} /></td>
                  <td className="max-w-[140px] truncate px-2 py-2 text-[10px] text-slate-400">{i.top_suspect_vessel || '—'}</td>
                  <td className="px-2 py-2 font-mono text-teal">{i.attribution_confidence != null ? `${Math.round(i.attribution_confidence)}%` : `${Math.round(i.detection_confidence * 100)}% det.`}</td>
                  <td className="px-2 py-2"><Link to={`/investigation/${i.id}`} className="text-[10px] text-accent hover:underline">Open →</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  )
}
