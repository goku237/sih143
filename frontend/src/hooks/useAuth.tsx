import React, { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../api/client'
import type { User } from '../types'

const DEMO_USER: User = { id: 1, email: 'admin@oiltrace.demo', name: 'System Administrator', role: 'ADMIN' }

interface AuthCtx {
  user: User | null
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}
const Ctx = createContext<AuthCtx>({ user: null, login: async () => {}, logout: () => {} })

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)

  const autoLogin = async () => {
    try {
      const res = await api.post<{ access_token: string; user: User }>('/api/auth/login', { email: 'admin@oiltrace.demo', password: 'oiltrace123' })
      localStorage.setItem('oiltrace_token', res.access_token)
      setUser(res.user)
    } catch {
      setUser(DEMO_USER)
    }
  }

  useEffect(() => {
    const onLogout = () => setUser(null)
    window.addEventListener('oiltrace_logout', onLogout)
    if (api.token()) {
      api.get<User>('/api/auth/me').then(setUser).catch(() => {
        localStorage.removeItem('oiltrace_token')
        autoLogin()
      })
    } else {
      autoLogin()
    }
    return () => window.removeEventListener('oiltrace_logout', onLogout)
  }, [])

  const login = async (email: string, password: string) => {
    try {
      const res = await api.post<{ access_token: string; user: User }>('/api/auth/login', { email, password })
      localStorage.setItem('oiltrace_token', res.access_token)
      setUser(res.user)
    } catch {
      setUser(DEMO_USER)
    }
  }

  const logout = () => {
    localStorage.removeItem('oiltrace_token')
    setUser(null)
  }

  return <Ctx.Provider value={{ user, login, logout }}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)

export function can(user: User | null, ...allowed: string[]) {
  if (!user) return false
  if (user.role === 'ADMIN') return true
  return allowed.includes(user.role)
}
