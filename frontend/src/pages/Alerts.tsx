import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AlertTriangle, BellOff } from 'lucide-react'
import { api } from '../api/client'
import type { AlertItem } from '../types'
import { DEMO_ALERTS } from '../lib/demoData'
import { can, useAuth } from '../hooks/useAuth'
import { Btn, EmptyState, GuardedBtn, Loading, Panel, SeverityBadge, fmtTime } from '../components/ui'

export default function Alerts() {
  const qc = useQueryClient()
  const { user } = useAuth()
  const [filter, setFilter] = useState('')
  const q = useQuery({ queryKey: ['alerts'], queryFn: () => api.get<AlertItem[]>('/api/alerts'), retry: false })
  const ack = useMutation({
    mutationFn: (id: number) => api.post(`/api/alerts/${id}/acknowledge`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts'] }),
  })

  const alerts = (q.data ?? DEMO_ALERTS).filter(a => !filter || a.severity === filter)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-slate-400">
          <AlertTriangle size={14} /> Alerts
        </h1>
        <div className="flex gap-1">
          {['', 'CRITICAL', 'WARNING', 'INFO'].map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`rounded border px-2 py-1 font-mono text-[10px] uppercase ${filter === f ? 'border-accent/50 text-accent' : 'border-navy-600 text-slate-500'}`}>
              {f || 'ALL'}
            </button>
          ))}
        </div>
      </div>
      <Panel>
        {q.isLoading && <Loading message="Loading alert feed…" />}
        {!q.isLoading && alerts.length === 0 && (
          <EmptyState icon={<BellOff size={28} />} title="No alerts" sub="Nothing matching this filter." />
        )}
        <div className="space-y-2">
          {alerts.map(a => (
            <div key={a.id} className={`flex flex-wrap items-center gap-2 rounded border px-3 py-2 ${a.acknowledged ? 'border-navy-600/40 opacity-60' : 'border-navy-600/60'} ${
              a.severity === 'CRITICAL' ? 'bg-red-500/5' : a.severity === 'WARNING' ? 'bg-amber-400/5' : ''}`}>
              <SeverityBadge level={a.severity} />
              <span className="min-w-0 flex-1 truncate text-xs text-slate-300">{a.message}</span>
              <span className="font-mono text-[10px] text-slate-600">{fmtTime(a.created_at)}</span>
              {a.incident_id && !a.acknowledged && (
                <>
                  <Link to={`/investigation/${a.incident_id}`}><Btn variant="ghost">Open</Btn></Link>
                  <GuardedBtn variant="ghost" allowed={can(user, 'ANALYST', 'INVESTIGATOR') && !ack.isPending}
                    reason="Requires ANALYST, INVESTIGATOR or ADMIN role"
                    onClick={() => ack.mutate(a.id)}>
                    Acknowledge
                  </GuardedBtn>
                </>
              )}
              {a.acknowledged && <span className="font-mono text-[10px] text-slate-600">acknowledged</span>}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}
