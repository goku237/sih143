import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileDown, FileText } from 'lucide-react'
import { api, downloadFile } from '../api/client'
import type { IncidentListItem, ReportData } from '../types'
import { DEMO_INCIDENTS } from '../lib/demoData'
import { can, useAuth } from '../hooks/useAuth'
import { Btn, DemoBadge, EmptyState, GuardedBtn, Loading, Panel, fmtTime } from '../components/ui'

const DEMO_REPORT: ReportData = {
  id: 1, title: 'Investigation Report — INC-2026-0826-01',
  content: { status: 'draft', summary: 'Demo investigation report for the flagship incident west of Mumbai.', generated_on_seed: true },
  generated_at: new Date().toISOString(),
}

export default function Reports() {
  const { incidentId } = useParams()
  const qc = useQueryClient()
  const { user } = useAuth()
  const incidents = useQuery({ queryKey: ['incidents', 'reports'], queryFn: () => api.get<{ items: IncidentListItem[] }>('/api/incidents?limit=50'), retry: false })
  const report = useQuery({
    queryKey: ['report', incidentId],
    queryFn: () => api.get<ReportData>(`/api/reports/${incidentId}`),
    enabled: !!incidentId,
    retry: false,
  })
  const generate = useMutation({
    mutationFn: () => api.post(`/api/reports/${incidentId}/generate`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['report', incidentId] }),
  })

  const items = incidents.data?.items ?? DEMO_INCIDENTS
  const reportData = report.data ?? (incidentId ? DEMO_REPORT : null)

  return (
    <div className="space-y-3">
      <h1 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-slate-400">
        <FileText size={14} /> Investigation Reports
      </h1>

      {!incidentId && (
        <Panel title="Select incident">
          <div className="space-y-2">
            {items.map(i => (
              <Link key={i.id} to={`/reports/${i.id}`}
                className="flex w-full items-center justify-between rounded border border-navy-600/50 px-3 py-2 hover:border-accent/40">
                <span className="font-mono text-xs text-slate-200">{i.code}</span>
                <span className="text-xs text-slate-500">{i.title}</span>
              </Link>
            ))}
          </div>
        </Panel>
      )}

      {incidentId && (
        <>
          <div className="flex flex-wrap gap-2">
            <GuardedBtn allowed={can(user, 'ANALYST', 'INVESTIGATOR') && !generate.isPending}
              reason="Requires ANALYST or INVESTIGATOR role to generate reports"
              onClick={() => generate.mutate()}>
              {generate.isPending ? 'Generating…' : 'Generate / Refresh Report'}
            </GuardedBtn>
            <Btn variant="ghost" disabled={!reportData}
              onClick={() => downloadFile(`/api/reports/${incidentId}/export?fmt=json`, `report_${incidentId}.json`)}>
              <FileDown size={12} className="mr-1 inline" />Export JSON
            </Btn>
            <Btn variant="ghost" disabled={!reportData}
              onClick={() => downloadFile(`/api/reports/${incidentId}/export?fmt=geojson`, `incident_${incidentId}.geojson`)}>
              <FileDown size={12} className="mr-1 inline" />Export GeoJSON
            </Btn>
            <Btn variant="ghost" disabled={!reportData} onClick={() => window.print()}>
              <FileDown size={12} className="mr-1 inline" />Print / PDF
            </Btn>
          </div>
          {generate.error && <p className="text-xs text-red-400">Report generation requires backend connection.</p>}
          {report.isLoading && <Loading message="Generating evidence chain…" />}
          {reportData && (
            <Panel title={reportData.title} actions={<DemoBadge label="demo data basis" />}>
              <p className="mb-2 font-mono text-[10px] text-slate-600">Generated {fmtTime(reportData.generated_at)}</p>
              <div className="space-y-4">
                {Object.entries(reportData.content).map(([key, val]) => {
                  const title = key.replace(/^\d+_/, '').replaceAll('_', ' ').toUpperCase()
                  return (
                    <section key={key}>
                      <h3 className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-accent">{title}</h3>
                      <pre className="whitespace-pre-wrap rounded bg-navy-950/70 p-3 font-mono text-[11px] leading-relaxed text-slate-300">
                        {typeof val === 'string' ? val : JSON.stringify(val, null, 2)}
                      </pre>
                    </section>
                  )
                })}
              </div>
            </Panel>
          )}
          {!reportData && !report.isLoading && (
            <EmptyState icon={<FileText size={28} />} title="No report generated yet"
              sub="Click Generate to compile the structured investigation report." />
          )}
        </>
      )}
    </div>
  )
}
