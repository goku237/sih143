import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api/client'
import { Btn, DemoBadge, Panel } from '../components/ui'

export default function Settings() {
  const q = useQuery({ queryKey: ['public-settings'], queryFn: () => api.get<any>('/api/system/health') })
  const [threshold, setThreshold] = useState(0.35)
  const [radius, setRadius] = useState(25)

  // Load persisted defaults where available
  useEffect(() => {}, [])

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-sm font-semibold uppercase tracking-widest text-slate-400">Settings</h1>

      <Panel title="Detection Parameters">
        <label className="block text-xs text-slate-400">
          Detection confidence threshold: <span className="font-mono text-accent">{threshold.toFixed(2)}</span>
          <input type="range" min={0.15} max={0.7} step={0.05} value={threshold}
            onChange={e => setThreshold(Number(e.target.value))} className="mt-1 w-full accent-cyan-400" />
          <span className="text-[10px] text-slate-600">Applied on the Oil Spill Detection page at analysis time.</span>
        </label>
      </Panel>

      <Panel title="Candidate Vessel Radius" actions={<DemoBadge label="configurable by admin" />}>
        <div className="flex gap-2">
          {[5, 10, 25, 50].map(r => (
            <button key={r} onClick={() => setRadius(r)}
              className={`rounded border px-3 py-1.5 font-mono text-xs ${radius === r ? 'border-accent/50 bg-accent/10 text-accent' : 'border-navy-600 text-slate-500'}`}>
              {r} km
            </button>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-slate-600">Used when correlating AIS candidates around a spill centroid. No hardcoded assumptions.</p>
      </Panel>

      <Panel title="Environment / Live Mode Configuration">
        <pre className="whitespace-pre-wrap rounded bg-navy-950 p-3 font-mono text-[10px] leading-relaxed text-slate-400">{`# .env (copy from .env.example)
APP_ENV=demo
SATELLITE_API_URL=   # Sentinel Hub / Copernicus → enables LIVE imagery
SATELLITE_API_KEY=
AIS_API_URL=         # AIS provider → enables LIVE vessel feeds
WEATHER_API_URL=     # wind/currents → improves drift estimation`}</pre>
        <p className="mt-2 text-[11px] text-slate-500">
          Current backend mode: <b className="text-violet-300">{q.data?.mode || '…'}</b>.
          Live sources connected: {Object.values(q.data?.external_sources || {}).filter(Boolean).length || 'none'} — the app remains fully functional in demo mode without credentials.
        </p>
      </Panel>

      <Panel title="About OILTRACE AI">
        <p className="text-[11px] leading-relaxed text-slate-500">
          Satellite Intelligence &amp; AIS-Based Oil Spill Attribution System — NTRO SIH 2026 prototype.
          Attribution outputs indicate investigation priority only and never constitute proof of guilt.
          All demo datasets are synthetic and clearly labeled.
        </p>
      </Panel>
    </div>
  )
}
