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

const NAV_COLORS = ['#FFE600', '#00FF66', '#00E5FF', '#FF5388', '#FF9F1C', '#9D4EDD']

function SidebarNavItem({ to, label, icon: Icon, desc, index }: {
  to: string; label: string; icon: any; desc: string; index: number
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.05, duration: 0.3 }}
    >
      <NavLink
        to={to}
        end
        className={({ isActive }) =>
          `group relative flex items-center gap-3.5 rounded-2xl px-4 py-3 font-sans transition-all duration-300 ${
            isActive
              ? 'bg-gradient-to-r from-sky-500/20 to-teal-500/10 text-sky-400 border border-sky-500/30 shadow-lg shadow-sky-500/10'
              : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200 border border-transparent'
          }`
        }
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <motion.div
                layoutId="sidebar-active"
                className="absolute inset-0 rounded-2xl bg-gradient-to-r from-sky-500/15 to-transparent border border-sky-400/20"
                transition={{ type: 'spring', stiffness: 350, damping: 30 }}
              />
            )}
            <div
              className={`relative z-10 flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-300 ${
                isActive
                  ? 'bg-sky-500/20 text-sky-400 border border-sky-400/30 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 group-hover:bg-slate-700/60 group-hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
            </div>
            <div className="relative z-10 min-w-0 flex-1">
              <span className="truncate text-xs font-semibold tracking-wide block">{label}</span>
              <p className="truncate text-[10px] text-slate-500 group-hover:text-slate-400 transition-colors">{desc}</p>
            </div>
            <ChevronRight className={`relative z-10 h-3.5 w-3.5 transition-all duration-300 ${isActive ? 'text-sky-400 opacity-100 translate-x-0.5' : 'opacity-0 group-hover:opacity-60'}`} />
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
  const [utcTime, setUtcTime] = useState('')

  useEffect(() => {
    const updateTime = () => {
      setUtcTime(new Date().toISOString().replace('T', ' ').substring(0, 19) + ' UTC')
    }
    updateTime()
    const timer = setInterval(updateTime, 1000)
    return () => clearInterval(timer)
  }, [])

  const filteredNav = NAV.filter(item => !item.roles || item.roles.includes(user?.role || ''))

  return (
    <div className="flex h-screen overflow-hidden bg-[#070a12] text-slate-100 font-sans">
      {/* Sidebar */}
      <aside className="hidden w-[280px] shrink-0 flex-col bg-slate-950/70 border-r border-slate-800/80 backdrop-blur-2xl z-20 md:flex">
        {/* Logo */}
        <div className="border-b border-slate-800/80 p-5">
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500/20 via-teal-500/10 to-transparent border border-sky-400/30 shadow-lg shadow-sky-500/10">
              <Anchor className="h-5 w-5 text-sky-400" />
              <div className="absolute inset-0 rounded-2xl bg-sky-400/10 animate-pulse" />
            </div>
            <div>
              <h1 className="font-mono text-base font-extrabold tracking-wider text-gradient">OILTRACE AI</h1>
              <p className="font-mono text-[9px] font-semibold uppercase tracking-widest text-slate-500">NTRO SIH 2026 SURVEILLANCE</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto p-4">
          <div className="mb-3 px-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-500">Navigation Menu</p>
          </div>
          <div className="space-y-1.5">
            {filteredNav.map((item, i) => (
              <SidebarNavItem key={item.to} {...item} index={i} />
            ))}
          </div>

          {user && (
            <div className="mt-8 rounded-2xl border border-slate-800/80 bg-slate-900/40 p-4 backdrop-blur-xl">
              <div className="flex items-center gap-2 mb-2">
                <Shield className="h-4 w-4 text-sky-400" />
                <p className="font-mono text-[11px] font-semibold text-slate-300">Role Permissions</p>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Logged in as <span className="font-mono text-sky-400 font-semibold">{user.role}</span>
              </p>
              <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">{ROLE_SCOPE[user.role]}</p>
            </div>
          )}
        </nav>

        {/* Footer */}
        <div className="border-t border-slate-800/80 p-4">
          <div className="flex items-center gap-3 rounded-xl border border-slate-800/60 bg-slate-900/40 px-3.5 py-2.5">
            <Waves size={16} className="text-teal-400 shrink-0" />
            <div className="flex-1 min-w-0 font-mono text-[11px] text-slate-400 truncate">
              <span>SYSTEM: ONLINE</span>
            </div>
            <div className="h-2 w-2 rounded-full bg-teal-400 animate-pulse shadow-[0_0_8px_rgba(45,212,191,0.5)]" />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header Bar */}
        <header className="flex items-center justify-between border-b border-slate-800/80 bg-slate-950/60 px-6 py-4 backdrop-blur-2xl z-10 shadow-lg">
          <div className="flex items-center gap-3 md:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/10 border border-sky-400/30 text-sky-400">
              <Anchor className="h-4.5 w-4.5" />
            </div>
            <span className="font-mono text-base font-bold text-gradient">OILTRACE AI</span>
          </div>

          <div className="hidden items-center gap-4 md:flex font-mono text-xs">
            <div className="flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3.5 py-1 text-violet-300 shadow-[0_0_12px_rgba(139,92,246,0.15)]">
              <div className="h-2 w-2 rounded-full bg-violet-400 animate-pulse" />
              <span className="font-semibold uppercase tracking-wider text-[10px]">Demo Mode • Synthetic Intelligence</span>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/60 px-3.5 py-1 text-slate-300">
              <span className="text-[#38bdf8]">⏱️</span>
              <span className="font-semibold">{utcTime}</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-slate-200">{user?.name}</p>
              <span className="text-[10px] text-sky-400 font-mono font-medium">{user?.role}</span>
            </div>
            <div className="h-8 w-px bg-slate-800 hidden sm:block" />
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => { logout(); nav('/') }}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/60 text-slate-400 transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
              title="Sign out"
            >
              <LogOut size={16} />
            </motion.button>
          </div>
        </header>

        {/* Banner Alert Ticker */}
        {user && bannerOpen && (
          <AnimatePresence>
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="border-b border-sky-500/20 bg-sky-500/10 px-6 py-2.5 text-slate-300 text-xs flex items-center justify-between backdrop-blur-md"
            >
              <div className="flex items-center gap-3">
                <span className="rounded-full border border-sky-400/30 bg-sky-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-300">Notice</span>
                <span>Logged in as <b>{user.name}</b> ({user.role}) — {ROLE_SCOPE[user.role]}</span>
              </div>
              <button
                onClick={() => { setBannerOpen(false); sessionStorage.setItem('oiltrace_banner_dismissed', '1') }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 transition-colors"
              >
                <X size={14} />
              </button>
            </motion.div>
          </AnimatePresence>
        )}

        {/* Content Viewport */}
        <main className="min-h-0 flex-1 overflow-y-auto p-6 md:p-8 bg-[#070a12]">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
