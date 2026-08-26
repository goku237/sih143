import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AreaChart, Area, BarChart, Bar, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts'
import { api } from '../api/client'
import type { DashboardSummary, IncidentListItem, MapFeature, TimelinePoint } from '../types'
import { DEMO_SUMMARY, DEMO_INCIDENTS, DEMO_MAP_FEATURES, DEMO_TIMELINE } from '../lib/demoData'
import MapView from '../components/MapView'
import { Btn, DemoBadge, ErrorState, Kpi, Loading, Panel, SeverityBadge, StatusDot, fmtTime } from '../components/ui'

const tooltipStyle = { background: '#0f1a2e', border: '1px solid #1e3050', fontSize: 11, borderRadius: 4 }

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
    <div className="space-y-3">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
        <Kpi label="Active Spills" value={k.active_spills} />
        <Kpi label="High Severity" value={k.high_severity_spills} accent="text-red-400" />
        <Kpi label="Investigations" value={k.investigations_in_progress} accent="text-amber-300" />
        <Kpi label="Suspect Vessels" value={k.suspect_vessels} />
        <Kpi label="Confirmed Attr." value={k.confirmed_attributions} accent="text-teal" />
        <Kpi label="Det. Confidence" value={k.detection_accuracy_pct} unit="%" />
        <Kpi label="Avg Investigation" value={k.avg_investigation_hours} unit="h*" />
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_340px]">
        {/* Map */}
        <Panel title="Maritime Situation — Indian EEZ (demo)" actions={<Link to="/map"><Btn variant="ghost">Open full map</Btn></Link>}>
          <div className="h-[420px]">
            {mapData.isLoading ? <Loading message="Loading AIS tracks…" /> :
              <MapView features={map} fitPoints={[[22.5, 69], [9.5, 84]]} />}
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-500">
            {[['#ef4444', 'Critical spill'], ['#fb923c', 'High'], ['#fbbf24', 'Medium'], ['#34d399', 'Low'], ['#38bdf8', 'Vessel position']].map(([c, l]) => (
              <span key={l} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span>
            ))}
          </div>
        </Panel>

        {/* Priority investigations */}
        <Panel title="Priority Investigations" actions={<DemoBadge />}>
          <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
            {incidents.isLoading && <Loading message="Loading incidents…" />}
            {priority.map(i => (
              <Link key={i.id} to={`/investigation/${i.id}`}
                className="block rounded border border-navy-600/50 bg-navy-800/50 p-2.5 transition hover:border-accent/40">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-slate-200">{i.code}</span>
                  <SeverityBadge level={i.severity} />
                </div>
                <p className="mt-1 truncate text-xs text-slate-400">{i.title}</p>
                <div className="mt-1.5 grid grid-cols-2 gap-x-3 text-[10px] text-slate-500">
                  <span>{fmtTime(i.detected_at)}</span>
                  <span className="text-right">{Number(i.area_km2).toFixed(1)} km²</span>
                  <span className="truncate">{i.top_suspect_vessel ? `Top: ${i.top_suspect_vessel}` : 'No attribution yet'}</span>
                  <span className="text-right">{i.attribution_confidence != null ? `${Math.round(i.attribution_confidence)}% likelihood` : ''}</span>
                </div>
                <div className="mt-1.5"><StatusDot status={i.status} /></div>
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      {/* Bottom charts */}
      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Spill Severity & Area Timeline">
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={tl}>
              <defs>
                <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.35} /><stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#16243d" strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 9 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 9 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Area type="monotone" dataKey="area" name="Area km²" stroke="#38bdf8" fill="url(#ag)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Vessel Activity Near Incidents (AIS pings)">
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={tl}>
              <CartesianGrid stroke="#16243d" strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 9 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 9 }} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#16243d55' }} />
              <Bar dataKey="vessels" name="AIS positions" fill="#2dd4bf" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Severity Distribution">
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={Object.entries(s.severity_breakdown).map(([name, count]) => ({ name, count }))}>
              <CartesianGrid stroke="#16243d" strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 9 }} />
              <YAxis tick={{ fill: '#64748b', fontSize: 9 }} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#16243d55' }} />
              <Bar dataKey="count" name="Incidents" fill="#fbbf24" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-2 flex flex-wrap gap-2 text-[10px]">
            {Object.entries(s.severity_breakdown).map(([name, count]) => (
              <span key={name} className="rounded bg-navy-800/60 px-1.5 py-0.5 text-slate-400">{name}: {count}</span>
            ))}
          </div>
        </Panel>
      </div>
      <p className="text-[10px] text-slate-600">* Avg investigation time and detection confidence are demo/illustrative metrics.</p>
    </div>
  )
}
