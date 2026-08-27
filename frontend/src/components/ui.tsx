import React, { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { animate } from 'animejs'

/* ─── Panel (Glass Command Container) ─── */
export function Panel({ title, actions, className = '', children, animate = true }: {
  title?: React.ReactNode; actions?: React.ReactNode; className?: string; children?: React.ReactNode; animate?: boolean
}) {
  const content = (
    <div className={`glass-card overflow-hidden ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between border-b border-slate-800/80 px-6 py-4 bg-slate-900/40">
          <h3 className="font-mono text-xs font-semibold uppercase tracking-widest text-sky-400 flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-400" />
            </span>
            {title}
          </h3>
          {actions}
        </div>
      )}
      <div className="p-6">{children}</div>
    </div>
  )
  if (!animate) return content
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
    >
      {content}
    </motion.div>
  )
}

/* ─── Severity Badge ─── */
const sevColor: Record<string, string> = {
  CRITICAL: 'bg-rose-500/10 text-rose-400 border-rose-500/30 shadow-[0_0_12px_rgba(244,63,94,0.2)]',
  HIGH: 'bg-amber-500/10 text-amber-400 border-amber-500/30 shadow-[0_0_12px_rgba(245,158,11,0.2)]',
  MEDIUM: 'bg-sky-500/10 text-sky-300 border-sky-500/30 shadow-[0_0_12px_rgba(56,189,248,0.2)]',
  LOW: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.2)]',
  WARNING: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  INFO: 'bg-sky-500/10 text-sky-300 border-sky-500/30',
}

export function SeverityBadge({ level }: { level: string }) {
  return (
    <motion.span
      whileHover={{ scale: 1.05 }}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider backdrop-blur-md transition-all ${sevColor[level] || sevColor.MEDIUM}`}
    >
      {level === 'CRITICAL' && (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-400" />
        </span>
      )}
      {level}
    </motion.span>
  )
}

/* ─── Confidence Bar ─── */
export function ConfidenceBar({ label, value, hint }: { label: string; value: number; hint?: string }) {
  const pct = Math.round(value * 100)
  const barRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (barRef.current) {
      animate(barRef.current, {
        width: `${pct}%`,
        duration: 0.8,
        ease: 'outCubic',
      })
    }
  }, [pct])

  return (
    <div title={hint}>
      <div className="mb-2 flex justify-between font-mono text-xs">
        <span className="text-slate-400 uppercase tracking-wide">{label}</span>
        <span className="font-semibold text-sky-400">{pct}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/80 border border-slate-700/50">
        <div ref={barRef} className="h-full rounded-full bg-gradient-to-r from-sky-400 to-teal-400 shadow-glow" style={{ width: '0%' }} />
      </div>
    </div>
  )
}

/* ─── Band Badge ─── */
export function BandBadge({ band }: { band: string }) {
  const map: Record<string, string> = {
    HIGH: 'text-teal-300 border-teal-500/30 bg-teal-500/10 shadow-[0_0_12px_rgba(45,212,191,0.15)]',
    MEDIUM: 'text-sky-300 border-sky-500/30 bg-sky-500/10 shadow-[0_0_12px_rgba(56,189,248,0.15)]',
    LOW: 'text-slate-400 border-slate-600/30 bg-slate-800/40',
  }
  return (
    <motion.span
      whileHover={{ scale: 1.05 }}
      className={`inline-flex items-center rounded-full border px-3 py-1 font-mono text-[10px] font-bold uppercase backdrop-blur-md ${map[band]}`}
    >
      {band}
    </motion.span>
  )
}

/* ─── Demo Badge ─── */
export function DemoBadge({ label = 'DEMO DATA' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-violet-300 shadow-[0_0_12px_rgba(139,92,246,0.15)]">
      <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
      {label}
    </span>
  )
}

/* ─── KPI Card ─── */
export function Kpi({ label, value, unit, accent = 'text-sky-400' }: {
  label: string; value: number | string; unit?: string; accent?: string
}) {
  const numRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (numRef.current && typeof value === 'number') {
      const obj = { val: 0 }
      animate(obj, {
        val: value,
        duration: 1,
        ease: 'outCubic',
        round: true,
        onUpdate: () => {
          if (numRef.current) numRef.current.textContent = String(Math.round(obj.val))
        },
      })
    }
  }, [value])

  return (
    <motion.div
      whileHover={{ y: -3, scale: 1.01 }}
      className="glass-card px-5 py-4 relative overflow-hidden"
    >
      <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">{label}</div>
      <div className={`mt-2 font-mono text-3xl font-extrabold ${accent}`}>
        {typeof value === 'number' ? <span ref={numRef}>0</span> : value}
        {unit && <span className="ml-1.5 text-xs font-normal text-slate-400">{unit}</span>}
      </div>
    </motion.div>
  )
}

/* ─── Status Dot ─── */
export function StatusDot({ status }: { status: string }) {
  const map: Record<string, { bg: string; glow?: string }> = {
    DETECTED: { bg: 'bg-rose-400', glow: 'shadow-[0_0_8px_rgba(244,63,94,0.4)]' },
    UNDER_REVIEW: { bg: 'bg-amber-400', glow: 'shadow-[0_0_8px_rgba(245,158,11,0.4)]' },
    CONFIRMED_FOR_INVESTIGATION: { bg: 'bg-teal-400', glow: 'shadow-[0_0_8px_rgba(45,212,191,0.4)]' },
    INCONCLUSIVE: { bg: 'bg-slate-400' },
    REJECTED: { bg: 'bg-slate-500' },
    CLOSED: { bg: 'bg-sky-400' },
  }
  const s = map[status] || { bg: 'bg-slate-400' }
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <span className="relative flex h-2 w-2">
        {status === 'DETECTED' && <span className={`absolute inline-flex h-full w-full rounded-full ${s.bg} opacity-75 animate-ping`} />}
        <span className={`relative inline-flex h-2 w-2 rounded-full ${s.bg} ${s.glow || ''}`} />
      </span>
      <span className="text-slate-300 font-medium">{status.replaceAll('_', ' ').toLowerCase()}</span>
    </span>
  )
}

/* ─── Loading ─── */
export function Loading({ message }: { message: string }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex items-center gap-3 p-6 text-sm text-sky-400"
      role="status"
    >
      <div className="relative h-5 w-5">
        <div className="absolute inset-0 rounded-full border-2 border-sky-500/20" />
        <div className="absolute inset-0 rounded-full border-2 border-sky-400 border-t-transparent animate-spin" />
      </div>
      <span className="font-mono">{message}</span>
    </motion.div>
  )
}

/* ─── Error State ─── */
export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const msg = error instanceof Error ? error.message : String(error)
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="m-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm backdrop-blur-md"
    >
      <div className="flex items-center gap-2 mb-2">
        <div className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
        <p className="font-semibold text-rose-300">Something went wrong</p>
      </div>
      <p className="ml-4 text-rose-300/80 text-xs">{msg}</p>
      {retry && (
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={retry}
          className="mt-4 ml-4 rounded-xl border border-rose-500/40 bg-rose-500/20 px-4 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/30"
        >
          Retry
        </motion.button>
      )}
    </motion.div>
  )
}

/* ─── Empty State ─── */
export function EmptyState({ icon, title, sub }: { icon?: React.ReactNode; title: string; sub?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center p-12 text-center"
    >
      {icon && (
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/60 text-slate-500">
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold text-slate-300">{title}</p>
      {sub && <p className="mt-2 max-w-xs text-xs text-slate-500 leading-relaxed">{sub}</p>}
    </motion.div>
  )
}

/* ─── Button ─── */
const btnStyles = {
  primary: 'bg-gradient-to-r from-sky-500 to-teal-400 text-slate-950 font-bold shadow-lg shadow-sky-500/20 hover:shadow-sky-500/30 border border-sky-400/30',
  ghost: 'border border-slate-800 bg-slate-900/60 text-slate-300 hover:bg-slate-800/80 hover:text-white hover:border-slate-700',
  danger: 'bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30',
}

export function Btn({ variant = 'primary', className = '', disabled, onClick, type = 'button', title, children, id, name, value, form, style }: {
  variant?: 'primary' | 'ghost' | 'danger'; className?: string; disabled?: boolean
  onClick?: React.MouseEventHandler<HTMLButtonElement>; type?: 'button' | 'submit' | 'reset'
  title?: string; children?: React.ReactNode; id?: string; name?: string; value?: string
  form?: string; style?: React.CSSProperties
}) {
  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      disabled={disabled}
      onClick={onClick}
      type={type}
      title={title}
      id={id}
      name={name}
      value={value}
      form={form}
      style={style}
      className={`rounded-xl px-4 py-2 text-xs transition-all duration-200 disabled:opacity-40 disabled:pointer-events-none ${btnStyles[variant]} ${className}`}
    >
      {children}
    </motion.button>
  )
}

/* ─── Role Scope Map ─── */
export const ROLE_SCOPE: Record<string, string> = {
  ADMIN: 'Full system control — users, attribution weights, audit trail',
  ANALYST: 'Run detection pipelines, upload data, launch attribution runs',
  INVESTIGATOR: 'Review evidence, rank candidates, record investigation decisions',
  VIEWER: 'Read-only situational awareness — no mutations permitted',
}

/* ─── Guarded Button ─── */
export function GuardedBtn({ allowed, reason, variant = 'primary', className = '', onClick, children }: {
  allowed: boolean; reason?: string; variant?: 'primary' | 'ghost' | 'danger'
  className?: string; onClick?: () => void; children: React.ReactNode
}) {
  if (allowed) {
    return <Btn variant={variant} className={className} onClick={onClick}>{children}</Btn>
  }
  return (
    <span className="group relative inline-block">
      <span aria-disabled className={`cursor-not-allowed rounded-xl px-4 py-2 text-xs opacity-40 ${btnStyles[variant]} ${className}`}>
        {children}
      </span>
      <span role="tooltip" className="pointer-events-none invisible absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-xl border border-amber-500/30 bg-slate-900 px-3 py-1.5 font-mono text-[10px] text-amber-300 opacity-0 shadow-2xl transition-all group-hover:visible group-hover:opacity-100">
        🔒 {reason || "Your role doesn't permit this action"}
      </span>
    </span>
  )
}

/* ─── Utility Functions ─── */
export function fmtTime(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', hour12: false }) + ' UTC'
}

export function factorLabel(k: string) {
  const map: Record<string, string> = {
    spatial: 'Spatial proximity', temporal: 'Temporal alignment', trajectory: 'Trajectory intersection',
    drift: 'Drift compatibility', direction: 'Course compatibility', speed: 'Speed compatibility',
    residence: 'Residence time', historical_route: 'Historical route consistency', behavior: 'Behavior anomaly',
  }
  return map[k] || k
}
