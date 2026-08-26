import { useQuery } from '@tanstack/react-query'
import { BarChart, Bar, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts'
import { api } from '../api/client'
import { DemoBadge, ErrorState, Loading, Panel } from '../components/ui'

const tooltipStyle = { background: '#0f1a2e', border: '1px solid #1e3050', fontSize: 11, borderRadius: 4 }

export default function ModelPerformance() {
  const q = useQuery({ queryKey: ['modelperf'], queryFn: () => api.get<any[]>('/api/models/performance') })
  if (q.isLoading) return <Loading message="Loading evaluation registry…" />
  if (q.error) return <ErrorState error={q.error} retry={q.refetch} />

  const seg = q.data!.find(m => m.model_name)
  const attr = q.data!.find(m => m.metric_group === 'attribution')
  const chart = [
    { name: 'IoU', value: seg.iou }, { name: 'Dice', value: seg.dice },
    { name: 'Precision', value: seg.precision }, { name: 'Recall', value: seg.recall }, { name: 'F1', value: seg.f1 },
  ]

  return (
    <div className="space-y-3">
      <h1 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-slate-400">
        Model Performance <DemoBadge label="demo / illustrative metrics" />
      </h1>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={`Segmentation — ${seg.model_name} v${seg.version}`}
          actions={<DemoBadge label="not evaluated on real ground truth" />}>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chart}>
              <CartesianGrid stroke="#16243d" strokeDasharray="3 3" />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} />
              <YAxis domain={[0, 1]} tick={{ fill: '#64748b', fontSize: 10 }} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#16243d55' }} />
              <Bar dataKey="value" fill="#38bdf8" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 text-[11px] text-slate-400">
            <div><dt className="inline text-slate-500">Dataset </dt><dd className="inline">{seg.dataset}</dd></div>
            <div><dt className="inline text-slate-500">Training date </dt><dd className="inline">{seg.training_date || '— (untrained demo)'}</dd></div>
          </dl>
          <p className="mt-2 rounded border border-violet-500/30 bg-violet-500/5 p-2 text-[10px] leading-snug text-violet-300/80">
            These values illustrate the reporting format only. Train the U-Net on the Zenodo Sentinel-1 SAR Oil Spill
            Dataset and register the run to replace them with real evaluation metrics.
          </p>
        </Panel>

        <Panel title="Attribution Engine" actions={<DemoBadge label="illustrative" />}>
          <div className="grid grid-cols-3 gap-3 py-4 text-center">
            {[['Top-1 accuracy', `${Math.round(attr.top1_accuracy * 100)}%`],
              ['Top-3 accuracy', `${Math.round(attr.top3_accuracy * 100)}%`],
              ['Ranking quality (c-index)', attr.ranking_quality_cindex]].map(([k, v]) => (
              <div key={String(k)}>
                <div className="font-mono text-2xl font-bold text-teal">{v}</div>
                <div className="mt-1 text-[9px] uppercase tracking-widest text-slate-600">{k}</div>
              </div>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Attribution quality is measured against the synthetic flagship scenario where the ground-truth
            source vessel is known by construction. Real-world evaluation requires adjudicated incident records.
          </p>
        </Panel>
      </div>

      <Panel title="Model Registry & Versioning">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-navy-600/60 font-mono text-[10px] uppercase text-slate-500">
            <tr><th className="px-2 py-2">Model</th><th className="px-2 py-2">Version</th><th className="px-2 py-2">Dataset</th><th className="px-2 py-2">Status</th></tr>
          </thead>
          <tbody>
            <tr className="border-b border-navy-600/30">
              <td className="px-2 py-2 font-mono">{seg.model_name}</td>
              <td className="px-2 py-2 font-mono">{seg.version}</td>
              <td className="px-2 py-2">{seg.dataset}</td>
              <td className="px-2 py-2"><DemoBadge label="demo model" /></td>
            </tr>
          </tbody>
        </table>
      </Panel>
    </div>
  )
}
