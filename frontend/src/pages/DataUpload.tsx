import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { CheckCircle2, Upload as UploadIcon } from 'lucide-react'
import { api } from '../api/client'
import { can, useAuth } from '../hooks/useAuth'
import { Btn, DemoBadge, ErrorState, GuardedBtn, Panel, SeverityBadge } from '../components/ui'

const STAGES = ['Uploading', 'Validating', 'Preprocessing', 'Running inference',
  'Generating spill polygon', 'Correlating AIS', 'Generating attribution', 'Complete']

export default function DataUpload() {
  const { user } = useAuth()
  const [tab, setTab] = useState<'satellite' | 'ais'>('ais')
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<any>(null)
  const [stage, setStage] = useState(-1)
  const fileRef = useRef<HTMLInputElement>(null)

  const uploadAis = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Choose a CSV first')
      const fd = new FormData()
      fd.append('file', file)
      // simulate visible pipeline stages (real work is server-side; demo pacing)
      for (let i = 0; i <= 7; i++) { setStage(i); await new Promise(r => setTimeout(r, 220)) }
      return api.post('/api/ais/upload', fd)
    },
    onSuccess: setResult,
    onError: () => setStage(-1),
  })

  const editable = can(user, 'ANALYST')

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-slate-400">
        <UploadIcon size={14} /> Data Upload
      </h1>
      {!editable && <p className="text-[11px] text-amber-300/80">Role {user?.role} cannot upload data — sign in as ANALYST or ADMIN.</p>}

      <Panel title="Source Type" actions={<DemoBadge label="MarineCadastre format supported" />}>
        <div className="flex gap-2">
          {(['ais', 'satellite'] as const).map(t => (
            <button key={t} onClick={() => { setTab(t); setResult(null); setStage(-1) }}
              className={`rounded border px-3 py-1.5 font-mono text-xs uppercase ${tab === t ? 'border-accent/50 bg-accent/10 text-accent' : 'border-navy-600 text-slate-500'}`}>
              {t === 'ais' ? 'AIS CSV' : 'Satellite Image'}
            </button>
          ))}
        </div>
      </Panel>

      {tab === 'ais' && (
        <>
          <Panel title="AIS CSV Upload">
            <p className="mb-2 rounded border border-navy-600/50 bg-navy-950/60 p-2 font-mono text-[10px] leading-relaxed text-slate-500">
              Accepted headers — generic:<br />timestamp,mmsi,vessel_name,latitude,longitude,speed,course,heading,vessel_type<br />
              or MarineCadastre AccessAIS:<br />MMSI,BaseDateTime,LAT,LON,SOG,COG,Heading,VesselName,IMO,VesselType<br />
              Required: timestamp/MMSI/lat/lon. Invalid rows are rejected with line numbers.
            </p>
            <input ref={fileRef} type="file" accept=".csv" disabled={!editable}
              onChange={e => { setFile(e.target.files?.[0] || null); setResult(null); setStage(-1) }}
              className="w-full rounded border border-navy-600 bg-navy-800 p-2 text-xs file:mr-2 file:border-0 file:bg-navy-700 file:text-slate-300" />
            <div className="mt-3">
              <GuardedBtn className="w-full text-center"
                allowed={editable && !!file && !uploadAis.isPending}
                reason={!file ? 'Choose a CSV file first' : 'Requires ANALYST or ADMIN role to ingest data'}
                onClick={() => uploadAis.mutate()}>
                {uploadAis.isPending ? 'Processing…' : 'Validate & Ingest'}
              </GuardedBtn>
            </div>
          </Panel>

          {stage >= 0 && (
            <Panel title="Processing Pipeline">
              <ol className="space-y-1">
                {STAGES.map((s, i) => (
                  <li key={s} className={`flex items-center gap-2 font-mono text-[11px] ${i <= stage ? (i === 7 ? 'text-teal' : 'text-accent') : 'text-slate-600'}`}>
                    {i === 7 && i <= stage ? <CheckCircle2 size={12} /> :
                      <span className={`h-1.5 w-1.5 rounded-full ${i <= stage ? 'bg-accent' : 'bg-navy-600'}`} />}
                    {s}{i === stage && i < 7 && <span className="ml-auto animate-pulse">…</span>}
                  </li>
                ))}
              </ol>
            </Panel>
          )}
          {uploadAis.error && <ErrorState error={uploadAis.error} retry={() => uploadAis.reset()} />}
          {result && (
            <Panel title="Ingestion Result">
              <p className="text-xs text-teal-300">{result.inserted} AIS positions ingested successfully.</p>
              {result.total_errors > 0 && (
                <div className="mt-2">
                  <SeverityBadge level="WARNING" />
                  <span className="ml-2 text-xs text-amber-300">{result.total_errors} rows rejected:</span>
                  <ul className="mt-1 max-h-32 overflow-auto rounded bg-navy-950 p-2 font-mono text-[10px] text-red-300">
                    {(result.errors || []).map((e: any, i: number) => <li key={i}>line {e.line}: {e.error}</li>)}
                  </ul>
                </div>
              )}
            </Panel>
          )}
        </>
      )}

      {tab === 'satellite' && (
        <Panel title="Satellite Image Upload">
          <p className="text-xs leading-relaxed text-slate-400">
            Satellite imagery can be uploaded and analyzed from the{' '}
            <a href="/detection" onClick={e => { e.preventDefault(); location.assign('/detection') }} className="text-accent hover:underline">Oil Spill Detection</a>{' '}
            module — it runs the full preprocessing → inference → polygon pipeline with progress stages.
            GeoJSON and historical observations can be exported from the Reports page.
          </p>
        </Panel>
      )}
    </div>
  )
}
