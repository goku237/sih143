import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AreaChart, Area, BarChart, Bar, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts'
import { api } from '../api/client'
import type { DashboardSummary, IncidentListItem, MapFeature, TimelinePoint } from '../types'
import { DEMO_SUMMARY, DEMO_INCIDENTS, DEMO_MAP_FEATURES, DEMO_TIMELINE } from '../lib/demoData'
import MapView from '../components/MapView'
import { Btn, DemoBadge, ErrorState, Kpi, Loading, Panel, SeverityBadge, StatusDot, fmtTime } from '../components/ui'

const tooltipStyle = { background: '#0f172a', border: '1px solid rgba(56,189,248,0.3)', borderRadius: 8, fontSize: 11, color: '#f8fafc' }

export default function Dashboard() {
  const summary = useQuery({ queryKey: ['summary'], queryFn: () => api.get<DashboardSummary>('/api/dashboard/summary'), retry: false })
  const mapData = useQuery({ queryKey: ['map'], queryFn: () => api.get<{ features: MapFeature[] }>('/api/dashboard/map'), retry: false })
  const incidents = useQuery({ queryKey: ['incidents', 'priority'], queryFn: () => api.get<{ items: IncidentListItem[] }>('/api/incidents?limit=50'), retry: false })
  const timeline = useQuery({ queryKey: ['timeline'], queryFn: () => api.get<TimelinePoint[]>('/api/dashboard/timeline'), retry: false })

  const s = summary.data ?? DEMO_SUMMARY
  const inc = incidents.data?.items ?? DEMO_INCIDENTS
  const map = mapData.data?.features ?? DEMO_MAP_FEATURES
  const tl = (timeline.data ?? DEMO_TIMELINE).map(t => ({
    ...t,
    label: t.code.slice(4), area: t.area_km2, vessels: t.vessel_activity,
    date: new Date(t.time).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
  }))

  const k = s.kpis
  const priority = inc
    .filter(i => i.status !== 'CLOSED' && i.status !== 'REJECTED')
    .sort((a, b) => ({ CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }[a.severity] - { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 }[b.severity]))

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
        <Kpi label="Active Spills" value={k.active_spills} accent="text-sky-400" />
        <Kpi label="High Severity" value={k.high_severity_spills} accent="text-rose-400" />
        <Kpi label="Investigations" value={k.investigations_in_progress} accent="text-amber-400" />
        <Kpi label="Suspect Vessels" value={k.suspect_vessels} accent="text-violet-400" />
        <Kpi label="Confirmed Attr." value={k.confirmed_attributions} accent="text-teal-400" />
        <Kpi label="Det. Confidence" value={k.detection_accuracy_pct} unit="%" accent="text-teal-300" />
        <Kpi label="Avg Invest." value={k.avg_investigation_hours} unit="h*" accent="text-sky-300" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Map */}
        <Panel title="Maritime Situation — Indian EEZ Surveillance" actions={<Link to="/map"><Btn variant="primary">Full Map View ➔</Btn></Link>}>
          <div className="h-[460px]">
            {mapData.isLoading ? <Loading message="Loading AIS tracks & SAR imagery…" /> :
              <MapView features={map} fitPoints={[[22.5, 69], [9.5, 84]]} />}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-medium text-slate-400">
            {[
              ['#f43f5e', 'Critical Spill'],
              ['#f59e0b', 'High Severity'],
              ['#38bdf8', 'Medium'],
              ['#10b981', 'Low Severity'],
              ['#2dd4bf', 'AIS Vessel Position'],
            ].map(([c, l]) => (
              <span key={l} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}80` }} />
                {l}
              </span>
            ))}
          </div>
        </Panel>

        {/* Priority investigations */}
        <Panel title="Priority Investigations" actions={<DemoBadge />}>
          <div className="max-h-[480px] space-y-3 overflow-y-auto pr-1">
            {incidents.isLoading && <Loading message="Loading incidents…" />}
            {priority.map(i => (
              <Link key={i.id} to={`/investigation/${i.id}`}
                className="block rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4 backdrop-blur-md transition-all hover:border-sky-500/40 hover:bg-slate-800/60 hover:shadow-lg">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-sky-400">{i.code}</span>
                  <SeverityBadge level={i.severity} />
                </div>
                <p className="mt-1.5 truncate text-xs font-semibold text-slate-200">{i.title}</p>
                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 border-t border-slate-800/60 pt-2 font-mono">
                  <span>📅 {fmtTime(i.detected_at)}</span>
                  <span className="text-right text-sky-300 font-medium">{Number(i.area_km2).toFixed(1)} km²</span>
                  <span className="truncate text-teal-400">{i.top_suspect_vessel ? `🚢 ${i.top_suspect_vessel}` : 'No suspect'}</span>
                  <span className="text-right text-amber-300">{i.attribution_confidence != null ? `${Math.round(i.attribution_confidence)}% match` : ''}</span>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  <StatusDot status={i.status} />
                  <span className="text-[10px] font-mono font-medium text-sky-400 hover:underline">Details ➔</span>
                </div>
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      {/* Bottom charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Spill Severity & Area Timeline">
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={tl}>
              <defs>
                <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Area type="monotone" dataKey="area" name="Area km²" stroke="#38bdf8" fill="url(#ag)" strokeWidth={2.5} />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="AIS Vessel Activity Density">
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={tl}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="vessels" name="AIS positions" fill="#2dd4bf" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>

        <Panel title="Severity Breakdown">
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={Object.entries(s.severity_breakdown).map(([name, count]) => ({ name, count }))}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" name="Incidents" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
      </div>
      <p className="text-[11px] text-slate-500 text-center font-mono">* Intelligence metrics generated dynamically by OILTRACE AI Attribution Engine.</p>
    </div>
  )
}


