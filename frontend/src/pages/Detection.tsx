import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api, downloadFile } from '../api/client'
import type { AnalysisResult } from '../types'
import { can, useAuth } from '../hooks/useAuth'
import { Btn, ConfidenceBar, DemoBadge, ErrorState, GuardedBtn, Loading, Panel, SeverityBadge } from '../components/ui'

const PIPELINE_STAGES = [
  'image loading', 'normalization', 'noise reduction', 'speckle filtering (SAR)',
  'geometric/geospatial handling', 'band preparation', 'tiling', 'model inference',
]

export default function Detection() {
  const { user } = useAuth()
  const [file, setFile] = useState<File | null>(null)
  const [bbox, setBbox] = useState('72.0,18.3,72.9,19.0')
  const [threshold, setThreshold] = useState(0.35)
  const [result, setResult] = useState<AnalysisResult | null>(null)

  const analyze = useMutation({
    mutationFn: async () => {
      let imageId: string
      if (file) {
        const fd = new FormData()
        fd.append('file', file)
        const up = await api.post<{ image_id: string }>(`/api/satellite/upload?bbox=${bbox}`, fd)
        imageId = up.image_id
      } else {
        const up = await api.post<{ image_id: string }>(`/api/satellite/upload?bbox=${bbox}`)
        imageId = up.image_id
      }
      return api.post<AnalysisResult>(`/api/satellite/analyze?image_id=${imageId}&confidence_threshold=${threshold}`)
    },
    onSuccess: setResult,
  })

  const editable = can(user, 'ANALYST')

  return (
    <div className="space-y-3">
      <h1 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-slate-400">
        Oil Spill Detection <DemoBadge label="demo inference — replace with trained model" />
      </h1>

      <div className="grid gap-3 lg:grid-cols-[340px_1fr]">
        <div className="space-y-3">
          <Panel title="Acquisition Setup">
            <div className="space-y-3 text-xs">
              <label className="block text-slate-400">Satellite image (PNG/JPEG) or leave empty for synthetic SAR tile
                <input type="file" accept="image/*" disabled={!editable}
                  onChange={e => setFile(e.target.files?.[0] || null)}
                  className="mt-1 w-full rounded border border-navy-600 bg-navy-800 p-1.5 text-[11px] file:mr-2 file:border-0 file:bg-navy-700 file:text-slate-300" />
              </label>
              <label className="block text-slate-400">Area of interest (W,S,E,N)
                <input value={bbox} onChange={e => setBbox(e.target.value)} disabled={!editable}
                  className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5 font-mono" />
              </label>
              <label className="block text-slate-400">Detection confidence threshold: <span className="font-mono text-accent">{threshold.toFixed(2)}</span>
                <input type="range" min={0.15} max={0.7} step={0.05} value={threshold}
                  disabled={!editable} onChange={e => setThreshold(Number(e.target.value))} className="mt-1 w-full accent-cyan-400" />
              </label>
              <GuardedBtn allowed={editable && !analyze.isPending} className="w-full text-center"
                reason="Requires ANALYST or ADMIN role to run detection"
                onClick={() => analyze.mutate()}>
                {analyze.isPending ? 'Processing SAR imagery…' : 'Run Detection Pipeline'}
              </GuardedBtn>
              {!editable && <p className="text-[10px] text-amber-300/70">Your role ({user?.role}) cannot run detection.</p>}
            </div>
          </Panel>

          <Panel title="Preprocessing Pipeline">
            <ol className="space-y-1">
              {PIPELINE_STAGES.map((s, i) => (
                <li key={s} className={`flex items-center gap-2 font-mono text-[11px] ${result ? 'text-teal' : 'text-slate-500'}`}>
                  <span className={`flex h-4 w-4 items-center justify-center rounded-full border text-[9px] ${result ? 'border-teal text-teal' : 'border-navy-600 text-slate-600'}`}>
                    {i + 1}</span>{s}
                  {result && <span className="ml-auto">✓</span>}
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="space-y-3">
          {analyze.error && <ErrorState error={analyze.error} retry={analyze.reset} />}
          {analyze.isPending && (
            <Panel><Loading message="Extracting spill features…" /></Panel>
          )}
          {result && (
            <>
              <Panel title="Detection Result" actions={<DemoBadge label="synthetic demo tile" />}>
                <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
                  <div className="text-center">
                    <div className="font-mono text-5xl font-bold text-accent">{result.confidence != null ? `${Math.round(result.confidence * 100)}%` : '—'}</div>
                    <p className="text-[10px] uppercase tracking-widest text-slate-600">detection confidence</p>
                    <div className="mt-2"><SeverityBadge level={(result.model && result.confidence! > 0.85) ? 'HIGH' : 'MEDIUM'} /></div>
                  </div>
                  <dl className="space-y-1 text-[11px]">
                    {[['Model', `${result.model?.model_name} v${result.model?.version}`],
                      ['Inference time', `${result.inference_time_ms} ms`],
                      ['Centroid', result.centroid ? `${result.centroid[0]}, ${result.centroid[1]}` : 'no slick found'],
                      ['Area', result.area_km2 ? `${result.area_km2} km²` : '—'],
                      ['Perimeter', result.perimeter_km ? `${result.perimeter_km} km` : '—'],
                      ['Slick pixels', String(result.pixel_count ?? 0)]].map(([k, v]) => (
                      <div key={k} className="flex justify-between border-b border-navy-600/30 pb-0.5">
                        <dt className="text-slate-500">{k}</dt><dd className="font-mono text-slate-300">{v}</dd>
                      </div>
                    ))}
                  </dl>
                  {(result.elongation_ratio != null || result.compactness_index != null) && (
                    <div className="mt-2 border-t border-navy-600/30 pt-2">
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Shape Descriptors</p>
                      <dl className="space-y-0.5 text-[11px]">
                        {[
                          ['Elongation ratio', result.elongation_ratio != null ? `${result.elongation_ratio}x` : '—', result.elongation_ratio != null && result.elongation_ratio > 2 ? 'text-amber-400' : ''],
                          ['Compactness', result.compactness_index != null ? result.compactness_index.toFixed(3) : '—', ''],
                          ['Orientation', result.orientation_deg != null ? `${result.orientation_deg}°` : '—', ''],
                        ].map(([k, v, cls]) => (
                          <div key={k} className="flex justify-between">
                            <dt className="text-slate-500">{k}</dt>
                            <dd className={`font-mono text-slate-300 ${cls || ''}`}>{v}</dd>
                          </div>
                        ))}
                      </dl>
                      <p className="mt-1 text-[9px] text-slate-600">Elongation &gt;2 indicates elongated slick (typical for oil). Compactness 1.0 = circle.</p>
                    </div>
                  )}
                </div>
                {result.polygon_geojson && (
                  <div className="mt-3 flex gap-2">
                    <Btn variant="ghost" onClick={() =>
                      downloadBlob(JSON.stringify(result.polygon_geojson, null, 2), 'spill_polygon.geojson')}>
                      Export GeoJSON polygon
                    </Btn>
                  </div>
                )}
              </Panel>
              <Panel title="Model Card">
                <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-navy-950 p-2 font-mono text-[10px] leading-relaxed text-slate-400">
{JSON.stringify(result.model, null, 2)}
                </pre>
              </Panel>
            </>
          )}
          {!result && !analyze.isPending && !analyze.error && (
            <Panel title="Satellite Imagery Explorer">
              <p className="p-4 text-center text-xs text-slate-500">
                Configure acquisition parameters and run the pipeline.<br />
                In demo mode a deterministic synthetic Sentinel-1-style SAR tile is generated and segmented.
              </p>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}

function downloadBlob(data: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}
