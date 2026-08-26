import { useQuery } from '@tanstack/react-query'
import { Activity, Database, Radio, Satellite, Waves } from 'lucide-react'
import { api } from '../api/client'
import { DemoBadge, ErrorState, Kpi, Loading, Panel, fmtTime } from '../components/ui'

export default function SystemMonitoring() {
  const health = useQuery({ queryKey: ['health'], queryFn: () => api.get<any>('/api/system/health'), refetchInterval: 15000 })

  if (health.error) return <ErrorState error={health.error} retry={health.refetch} />

  const h = health.data
  const sources = [
    { icon: Satellite, name: 'Satellite imagery', key: 'satellite_api', desc: 'Sentinel Hub / Copernicus (demo: synthetic SAR)' },
    { icon: Radio, name: 'AIS feed', key: 'ais_api', desc: 'AIS provider / MarineCadastre import (demo: synthetic tracks)' },
    { icon: Waves, name: 'Weather & currents', key: 'weather_api', desc: 'Wind/current provider (demo: fixed vectors)' },
  ]

  return (
    <div className="space-y-3">
      <h1 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-slate-400">
        <Activity size={14} /> System Monitoring
      </h1>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Kpi label="API Status" value={h?.status === 'ok' ? 'HEALTHY' : 'DEGRADED'} accent={h?.status === 'ok' ? 'text-teal' : 'text-red-400'} />
        <Kpi label="Database" value={h?.database === 'connected' ? 'CONNECTED' : 'DOWN'} />
        <Kpi label="Mode" value={h?.mode || '…'} accent="text-violet-300" />
        <Kpi label="Server time" value={h ? new Date(h.time).toLocaleTimeString('en-IN', { hour12: false }) : '—'} unit="UTC+0 local" />
      </div>

      <Panel title="Data Sources">
        <div className="grid gap-2 md:grid-cols-3">
          {sources.map(({ icon: Icon, name, key, desc }) => {
            const live = !!h?.external_sources?.[key]
            return (
              <div key={key} className={`rounded border p-3 ${live ? 'border-teal/40 bg-teal/5' : 'border-navy-600/50 bg-navy-800/40'}`}>
                <div className="flex items-center justify-between">
                  <Icon size={16} className={live ? 'text-teal' : 'text-slate-500'} />
                  <span className={`flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${live ? 'border-teal/40 text-teal' : 'border-violet-500/40 text-violet-300'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${live ? 'bg-teal pulse-dot' : 'bg-violet-400'}`} />
                    {live ? 'LIVE' : 'DEMO'}
                  </span>
                </div>
                <p className="mt-2 text-xs font-medium text-slate-200">{name}</p>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-500">{desc}</p>
              </div>
            )
          })}
        </div>
      </Panel>

      <Panel title="Background Processing Architecture">
        <div className="space-y-1.5 font-mono text-[11px] leading-relaxed text-slate-400">
          <p>▸ Detection & attribution run as FastAPI background-capable tasks; heavy ML is isolated from request handlers.</p>
          <p>▸ Demo mode executes lightweight synchronous inference (&lt;100 ms) — no external workers needed.</p>
          <p>▸ Production path: Celery + Redis workers for tiling, batch inference and drift re-projection.</p>
          <p>▸ Database indexes active on timestamp / latitude / longitude / incident_id / mmsi / imo.</p>
        </div>
      </Panel>
    </div>
  )
}
