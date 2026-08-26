import { useState, useEffect, useRef } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'motion/react'
import { animate } from 'animejs'
import {
  Anchor, AlertTriangle, BarChart3, FileText,
  LayoutDashboard, LogOut, Map as MapIcon,
  Satellite, Landmark, X, ChevronRight, Waves, Shield,
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { ROLE_SCOPE } from '../components/ui'

const NAV: { to: string; label: string; icon: any; desc: string; roles?: string[] }[] = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, desc: 'Command center overview' },
  { to: '/detection', label: 'Detection', icon: Satellite, desc: 'Oil spill detection pipelines', roles: ['ANALYST', 'ADMIN'] },
  { to: '/incidents', label: 'Incidents', icon: Landmark, desc: 'Active incident tracking' },
  { to: '/map', label: 'Maritime Map', icon: MapIcon, desc: 'Geospatial situational awareness' },
  { to: '/reports', label: 'Reports', icon: FileText, desc: 'Intelligence reports & exports' },
  { to: '/alerts', label: 'Alerts', icon: AlertTriangle, desc: 'Real-time alert feed' },
]

function SidebarNavItem({ to, label, icon: Icon, desc, index }: {
  to: string; label: string; icon: any; desc: string; index: number
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.06, duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
    >
      <NavLink
        to={to}
        end
        className={({ isActive }) =>
          `group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-all duration-300 ${
            isActive
              ? 'bg-gradient-to-r from-accent/15 to-accent/5 text-accent shadow-glow'
              : 'text-slate-400 hover:bg-navy-800/60 hover:text-slate-200 hover:shadow-sm'
          }`
        }
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <motion.div
                layoutId="sidebar-active"
                className="absolute inset-0 rounded-lg bg-gradient-to-r from-accent/10 to-transparent border border-accent/20"
                transition={{ type: 'spring', stiffness: 350, damping: 30 }}
              />
            )}
            <div className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-md transition-all duration-300 ${
              isActive
                ? 'bg-accent/20 shadow-sm'
                : 'bg-navy-800/60 group-hover:bg-navy-700/60'
            }`}>
              <Icon className={`h-4 w-4 ${isActive ? 'text-accent' : ''}`} />
            </div>
            <div className="relative z-10 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{label}</span>
              </div>
              <p className="truncate text-[10px] text-slate-500 group-hover:text-slate-400 transition-colors">{desc}</p>
            </div>
            <ChevronRight className={`relative z-10 h-3.5 w-3.5 opacity-0 transition-all duration-300 ${
              isActive ? 'opacity-60 text-accent' : 'group-hover:opacity-40'
            }`} />
          </>
        )}
      </NavLink>
    </motion.div>
  )
}

export default function DashboardLayout() {
  const { user, logout } = useAuth()
  const nav = useNavigate()
  const [bannerOpen, setBannerOpen] = useState(() =>
    !sessionStorage.getItem('oiltrace_banner_dismissed'))
  const logoRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (logoRef.current) {
      animate(logoRef.current, {
        opacity: [0, 1],
        y: [-8, 0],
        duration: 0.6,
        ease: 'outCubic',
      })
    }
  }, [])

  const filteredNav = NAV.filter(item => !item.roles || item.roles.includes(user?.role || ''))

  return (
    <div className="flex h-screen overflow-hidden bg-navy-950">
      {/* Sidebar */}
      <aside className="hidden w-[260px] shrink-0 flex-col glass-strong md:flex">
        {/* Logo */}
        <div ref={logoRef} className="border-b border-navy-600/30 px-4 py-4 opacity-0">
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent/20 to-teal/10 border border-accent/20">
              <Anchor className="h-4.5 w-4.5 text-accent" />
              <div className="absolute inset-0 rounded-xl bg-accent/5 animate-pulse-glow" />
            </div>
            <div>
              <h1 className="font-mono text-sm font-bold tracking-wider text-gradient">OILTRACE AI</h1>
              <p className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Maritime Surveillance</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          <div className="mb-2 px-2">
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-slate-600">Navigation</p>
          </div>
          <div className="stagger">
            {filteredNav.map((item, i) => (
              <SidebarNavItem key={item.to} {...item} index={i} />
            ))}
          </div>

          {user && (
            <div className="mt-4 rounded-lg border border-navy-600/30 bg-navy-800/30 p-3">
              <div className="flex items-center gap-2 mb-1.5">
                <Shield className="h-3 w-3 text-accent/60" />
                <p className="text-[10px] font-semibold text-slate-400">Role Access</p>
              </div>
              <p className="text-[10px] leading-relaxed text-slate-500">
                Signed in as <span className="font-mono text-accent/80">{user.role}</span> — {ROLE_SCOPE[user.role]}
              </p>
            </div>
          )}
        </nav>

        {/* Footer */}
        <div className="border-t border-navy-600/30 p-3">
          <div className="flex items-center gap-2 rounded-lg bg-navy-800/40 px-3 py-2">
            <Waves size={13} className="text-teal/60" />
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-medium text-slate-400">SIH 2026 Prototype</p>
              <p className="text-[9px] text-slate-600">Demo environment</p>
            </div>
            <div className="h-1.5 w-1.5 rounded-full bg-teal/60 animate-pulse" />
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="glass-strong flex items-center justify-between border-b border-navy-600/30 px-4 py-2.5">
          <div className="flex items-center gap-3 md:hidden">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-accent/20 to-teal/10">
              <Anchor className="h-3.5 w-3.5 text-accent" />
            </div>
            <span className="font-mono text-sm font-bold text-gradient">OILTRACE AI</span>
          </div>
          <div className="hidden items-center gap-3 md:flex">
            <div className="flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1">
              <div className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-pulse" />
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wide text-violet-300">Demo Mode</span>
            </div>
            <span className="text-[11px] text-slate-500">Synthetic evaluation data — no live intelligence</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-[11px] font-medium text-slate-300">{user?.name}</p>
              <p className="text-[10px] text-slate-500">{user?.role}</p>
            </div>
            <div className="h-7 w-px bg-navy-600/50 hidden sm:block" />
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => { logout(); nav('/') }}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-600/50 text-slate-400 transition-colors hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400"
              title="Sign out"
            >
              <LogOut size={14} />
            </motion.button>
          </div>
        </header>

        {/* Content */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            {user && bannerOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="glass flex items-center gap-x-3 gap-y-1 border-b border-accent/10 px-4 py-2.5">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="text-[11px] text-slate-300">
                      Welcome back, <b className="text-slate-100">{user.name}</b>
                    </span>
                    <span className="shrink-0 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wide text-accent">
                      {user.role}
                    </span>
                    <span className="hidden text-[11px] text-slate-500 sm:inline">{ROLE_SCOPE[user.role]}</span>
                  </div>
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => { setBannerOpen(false); sessionStorage.setItem('oiltrace_banner_dismissed', '1') }}
                    className="shrink-0 rounded-md p-1 text-slate-500 hover:bg-navy-800 hover:text-slate-300 transition-colors"
                    title="Dismiss"
                  >
                    <X size={12} />
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <motion.div
            key="content"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
            className="p-3 md:p-4"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  )
}
