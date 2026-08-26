import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Anchor, ArrowRight, Radar, Satellite, Scale, Waves, ShieldCheck, GitBranch } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { Btn, DemoBadge, Panel } from '../components/ui'

const DEMO_ACCOUNT = { email: 'admin@oiltrace.demo', password: 'oiltrace123' }

const CAPABILITIES = [
  { icon: Satellite, title: 'SAR Spill Detection', desc: 'U-Net segmentation over Sentinel-1 SAR backscatter — works through cloud cover.' },
  { icon: Waves, title: 'Drift-Aware Analysis', desc: 'Multi-temporal spill evolution with operational drift & uncertainty corridor estimates.' },
  { icon: Radar, title: 'AIS Correlation', desc: 'Trajectory, temporal, and behavioral correlation against candidate vessels — never "nearest = culprit".' },
  { icon: Scale, title: 'Explainable Attribution', desc: 'Ten transparent scoring factors with per-factor evidence bars and uncertainty penalties.' },
  { icon: GitBranch, title: 'Evidence Chain', desc: 'Timestamped satellite → AIS → environmental chain investigators can audit end-to-end.' },
  { icon: ShieldCheck, title: 'Human-in-the-Loop', desc: 'The system ranks investigation priority; trained investigators make the decision.' },
]

export default function Landing() {
  const { login, user } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState(DEMO_ACCOUNT.email)
  const [password, setPassword] = useState(DEMO_ACCOUNT.password)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (user) nav('/dashboard')
  }, [user, nav])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      await login(email, password)
      nav('/dashboard')
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Login failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,#0f1a2e_0%,#050a13_60%)]">
      {/* Nav */}
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2">
          <Anchor className="h-5 w-5 text-accent" />
          <span className="font-mono text-base font-bold tracking-widest">OILTRACE<span className="text-accent"> AI</span></span>
        </div>
        <DemoBadge label="SIH 2026 · NTRO PROTOTYPE" />
      </nav>

      {/* Hero */}
      <section className="mx-auto grid max-w-7xl gap-10 px-6 py-10 lg:grid-cols-[1.2fr_1fr] lg:py-16">
        <div>
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.25em] text-teal">Satellite Intelligence &amp; AIS-Based Oil Spill Attribution</p>
          <h1 className="text-4xl font-bold leading-tight text-slate-100 md:text-5xl">
            Detect the slick.<br />
            <span className="text-accent">Understand the drift.</span><br />
            Identify the source.
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-slate-400">
            OILTRACE AI fuses Sentinel-1 SAR imagery, multi-temporal spill evolution,
            environmental drift estimation, and AIS vessel trajectory correlation into a single
            explainable attribution workflow — built for maritime surveillance authorities.
            Attribution scores indicate <em>investigation priority</em>, never guilt.
          </p>
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[['Satellite', 'Sentinel-1 SAR'], ['Vessels', 'AIS trajectories'], ['Factors', '10 explainable'],
              ['Severity', '4-level operational'], ['Modes', 'Demo & Live'], ['Audit', 'Full trail']].map(([k, v]) => (
              <div key={k} className="rounded border border-navy-600/60 bg-navy-900/60 px-3 py-2">
                <div className="font-mono text-sm font-semibold text-slate-200">{v}</div>
                <div className="text-[10px] uppercase tracking-widest text-slate-500">{k}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Login card */}
        <Panel className="self-start" title="Restricted Access — Sign In">
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-xs text-slate-400">
              Email
              <input value={email} onChange={e => setEmail(e.target.value)} type="email" required
                className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-3 py-2 font-mono text-sm text-slate-200 outline-none focus:border-accent/60" />
            </label>
            <label className="block text-xs text-slate-400">
              Password
              <input value={password} onChange={e => setPassword(e.target.value)} type="password" required
                className="mt-1 w-full rounded border border-navy-600 bg-navy-800 px-3 py-2 font-mono text-sm text-slate-200 outline-none focus:border-accent/60" />
            </label>
            {err && <p className="rounded border border-red-500/30 bg-red-500/10 px-2 py-1.5 text-xs text-red-300">{err}</p>}
            <Btn type="submit" disabled={busy} className="w-full justify-center flex">
              {busy ? 'Authenticating…' : <>Sign In <ArrowRight size={13} className="ml-1 inline" /></>}
            </Btn>
            <div className="rounded border border-navy-600/50 bg-navy-950/60 p-2">
              <p className="text-[10px] uppercase tracking-widest text-slate-500">Demo — credentials pre-filled</p>
            </div>
          </form>
        </Panel>
      </section>

      {/* Capabilities */}
      <section className="mx-auto max-w-7xl px-6 pb-16">
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">Key Capabilities</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="rounded border border-navy-600/60 bg-navy-900/60 p-4 transition hover:border-accent/40">
              <Icon className="mb-2 h-4 w-4 text-accent" />
              <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center text-[11px] text-slate-600">
          Prototype for evaluation. Not a government-authorized system; all demo data is synthetic.
        </p>
      </section>
    </div>
  )
}
