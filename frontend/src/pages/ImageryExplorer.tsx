import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '../api/client'
import { can, useAuth } from '../hooks/useAuth'
import { Btn, DemoBadge, ErrorState, Panel } from '../components/ui'

export default function ImageryExplorer() {
  const { user } = useAuth()
  const [bbox, setBbox] = useState('72.0,18.3,72.9,19.0')
  const [imgId, setImgId] = useState<string | null>(null)
  const [info, setInfo] = useState<any>(null)

  const load = useMutation({
    mutationFn: async () => {
      const up = await api.post<{ image_id: string; size_px: number[] }>(`/api/satellite/upload?bbox=${encodeURIComponent(bbox)}`)
      setImgId(up.image_id)
      return api.get(`/api/satellite/info/${up.image_id}`)
    },
    onSuccess: setInfo,
  })
  const editable = can(user, 'ANALYST')

  return (
    <div className="space-y-3">
      <h1 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-slate-400">
        Satellite Imagery Explorer <DemoBadge />
      </h1>
      <div className="grid gap-3 lg:grid-cols-[300px_1fr]">
        <Panel title="Scene Selection">
          <div className="space-y-3 text-xs">
            <label className="block text-slate-400">Sensor
              <select disabled className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5">
                <option>Sentinel-1 SAR C-band (demo)</option>
              </select>
            </label>
            <label className="block text-slate-400">Acquisition (demo)
              <input disabled value="26 Aug 2026 05:42 UTC" className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5" />
            </label>
            <label className="block text-slate-400">AOI (W,S,E,N)
              <input value={bbox} onChange={e => setBbox(e.target.value)} disabled={!editable}
                className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-2 py-1.5 font-mono" />
            </label>
            <Btn onClick={() => load.mutate()} disabled={!editable || load.isPending} className="w-full">
              {load.isPending ? 'Fetching scene…' : 'Load Demo Scene'}
            </Btn>
            <p className="text-[10px] leading-snug text-slate-600">
              Live Sentinel Hub / Copernicus retrieval activates when SATELLITE_API_URL is configured (.env).
            </p>
          </div>
        </Panel>

        <div className="space-y-3">
          {load.error && <ErrorState error={load.error} retry={load.reset} />}
          {imgId && (
            <Panel title="Raw SAR Backscatter vs Detection Overlay"
              actions={<span className="font-mono text-[10px] text-slate-500">{imgId}</span>}>
              <div className="grid gap-3 md:grid-cols-2">
                <figure>
                  <img src={`/api/satellite/preview/${imgId}`} alt="SAR raw" className="w-full rounded border border-navy-600/50" />
                  <figcaption className="mt-1 text-center text-[10px] text-slate-500">Raw preprocessed backscatter</figcaption>
                </figure>
                <figure>
                  <img src={`/api/satellite/preview/${imgId}`} alt="SAR processed"
                    className="w-full rounded border border-navy-600/50 contrast-200 saturate-150 hue-rotate-180 invert" />
                  <figcaption className="mt-1 text-center text-[10px] text-slate-500">Enhanced view (dark slicks emphasized)</figcaption>
                </figure>
              </div>
            </Panel>
          )}
          {info && (
            <Panel title="Processing Metadata (provenance)">
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-navy-950 p-2 font-mono text-[10px] text-slate-400">{JSON.stringify(info, null, 2)}</pre>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}
