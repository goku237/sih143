import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldAlert } from 'lucide-react'
import { api } from '../api/client'
import type { User } from '../types'
import { can, useAuth } from '../hooks/useAuth'
import { Btn, ErrorState, GuardedBtn, Loading, Panel, ROLE_SCOPE, fmtTime } from '../components/ui'

const ROLE_DESC: Record<string, string> = {
  ADMIN: 'Full control: users, settings, audit',
  ANALYST: 'Detection runs, uploads, attribution runs',
  INVESTIGATOR: 'Evidence review, decisions, reports',
  VIEWER: 'Read-only dashboards & evidence',
}

const EMPTY_FORM = { email: '', name: '', role: 'VIEWER', password: '' }

export default function AdminPanel() {
  const qc = useQueryClient()
  const { user } = useAuth()
  const [tab, setTab] = useState<'users' | 'weights' | 'audit'>('users')
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editForm, setEditForm] = useState<{ name: string; role: string; password: string }>({ name: '', role: '', password: '' })
  const [formMsg, setFormMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin'] })
    qc.invalidateQueries({ queryKey: ['audit'] })
  }
  const createUser = useMutation({
    mutationFn: () => api.post('/api/admin/users', form),
    onSuccess: (u: any) => {
      setFormMsg({ ok: true, text: `Created ${u.email} (${u.role})` })
      setForm(EMPTY_FORM); invalidate()
    },
    onError: e => setFormMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed to create user' }),
  })
  const updateUser = useMutation({
    mutationFn: () => api.put(`/api/admin/users/${editingId}`, {
      ...(editForm.name.trim() && { name: editForm.name }),
      ...(editForm.role && { role: editForm.role }),
      ...(editForm.password && { password: editForm.password }),
    }),
    onSuccess: () => {
      setFormMsg({ ok: true, text: 'User updated & audited' })
      setEditingId(null); invalidate()
    },
    onError: e => setFormMsg({ ok: false, text: e instanceof Error ? e.message : 'Failed to update user' }),
  })
  const adminQ = useQuery({
    queryKey: ['admin'],
    queryFn: () => api.get<{ settings: Record<string, any>; users: (User & { active: boolean })[] }>('/api/admin/settings'),
    enabled: can(user, 'ADMIN') && tab !== 'audit',
  })
  const auditQ = useQuery({
    queryKey: ['audit'], queryFn: () => api.get<any[]>('/api/admin/audit-logs'),
    enabled: can(user, 'ADMIN') && tab === 'audit', refetchInterval: 10000,
  })
  const toggle = useMutation({
    mutationFn: (id: number) => api.post(`/admin/users/${id}/toggle`.replace('/admin', '/api/admin')),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  })
  const saveWeights = useMutation({
    mutationFn: (w: any) => api.put(`/api/admin/settings/attribution_weights`, { value: w }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  })

  if (!can(user, 'ADMIN')) {
    return (
      <Panel title="Access restricted">
        <p className="flex items-center gap-2 p-4 text-xs text-slate-400"><ShieldAlert size={16} className="text-red-400" />
          Admin role required. You are signed in as <b className="text-slate-200">{user?.role}</b>.</p>
      </Panel>
    )
  }

  const weights = adminQ.data?.settings?.attribution_weights

  return (
    <div className="space-y-3">
      <h1 className="text-sm font-semibold uppercase tracking-widest text-slate-400">Admin Panel</h1>
      <div className="flex gap-2">
        {(['users', 'weights', 'audit'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`rounded border px-3 py-1.5 font-mono text-[11px] uppercase ${tab === t ? 'border-accent/50 text-accent' : 'border-navy-600 text-slate-500'}`}>
            {t === 'users' ? 'Users & Roles' : t === 'weights' ? 'Attribution Weights' : 'Audit Logs'}
          </button>
        ))}
      </div>

      {(adminQ.error) && <ErrorState error={adminQ.error} retry={adminQ.refetch} />}
      {adminQ.isLoading && <Loading message="Loading system configuration…" />}

      {tab === 'users' && adminQ.data && (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            {/* Create user */}
            <Panel title="Create User">
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="email@agency.gov.in" value={form.email}
                  onChange={e => setForm({ ...form, email: e.target.value })}
                  className="rounded border border-navy-600 bg-navy-800 px-2 py-1.5 font-mono text-xs outline-none focus:border-accent/60" />
                <input placeholder="Full name" value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  className="rounded border border-navy-600 bg-navy-800 px-2 py-1.5 text-xs outline-none focus:border-accent/60" />
                <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}
                  className="rounded border border-navy-600 bg-navy-800 px-2 py-1.5 text-xs outline-none">
                  {Object.keys(ROLE_SCOPE).map(r => <option key={r}>{r}</option>)}
                </select>
                <input placeholder="Password (min 8 chars)" type="password" value={form.password}
                  onChange={e => setForm({ ...form, password: e.target.value })}
                  className="rounded border border-navy-600 bg-navy-800 px-2 py-1.5 font-mono text-xs outline-none focus:border-accent/60" />
              </div>
              <GuardedBtn className="mt-2 w-full text-center" allowed={!!(form.email && form.name && form.password.length >= 8)}
                reason="Email, name and an 8+ character password are required"
                onClick={() => createUser.mutate()}>
                {createUser.isPending ? 'Creating…' : 'Create User'}
              </GuardedBtn>
            </Panel>

            {/* Edit user */}
            <Panel title="Edit User">
              {!editingId ? (
                <p className="p-2 text-center text-xs text-slate-500">Select ✎ on a user row to rename, change role or reset password.</p>
              ) : (() => {
                const target = adminQ.data.users.find(u => u.id === editingId)
                return (
                  <div className="space-y-2">
                    <p className="font-mono text-xs text-slate-300">{target?.email}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <input placeholder={target?.name} value={editForm.name}
                        onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                        className="rounded border border-navy-600 bg-navy-800 px-2 py-1.5 text-xs outline-none focus:border-accent/60" />
                      <select value={editForm.role || target?.role || ''} onChange={e => setEditForm({ ...editForm, role: e.target.value })}
                        className="rounded border border-navy-600 bg-navy-800 px-2 py-1.5 text-xs outline-none">
                        {Object.keys(ROLE_SCOPE).map(r => <option key={r}>{r}</option>)}
                      </select>
                      <input placeholder="New password (optional)" type="password" value={editForm.password}
                        onChange={e => setEditForm({ ...editForm, password: e.target.value })}
                        className="col-span-2 rounded border border-navy-600 bg-navy-800 px-2 py-1.5 font-mono text-xs outline-none focus:border-accent/60" />
                    </div>
                    <div className="flex gap-2">
                      <Btn onClick={() => updateUser.mutate()} disabled={!editForm.name.trim() && !editForm.role && !editForm.password}>
                        {updateUser.isPending ? 'Saving…' : 'Save Changes'}
                      </Btn>
                      <Btn variant="ghost" onClick={() => setEditingId(null)}>Cancel</Btn>
                    </div>
                  </div>
                )
              })()}
            </Panel>
          </div>
          {formMsg && (
            <p className={`rounded border px-3 py-1.5 text-xs ${formMsg.ok ? 'border-teal/30 bg-teal/10 text-teal-300' : 'border-red-500/30 bg-red-500/10 text-red-300'}`}>
              {formMsg.text}
            </p>
          )}

          <Panel title="User Accounts">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-navy-600/60 font-mono text-[10px] uppercase text-slate-500">
                <tr><th className="px-2 py-2">Email</th><th className="px-2 py-2">Name</th><th className="px-2 py-2">Role</th><th className="px-2 py-2">Status</th><th /></tr>
              </thead>
              <tbody>
                {adminQ.data.users.map(u => (
                  <tr key={u.id} className="border-b border-navy-600/30">
                    <td className="px-2 py-1.5 font-mono">{u.email}</td>
                    <td className="px-2 py-1.5">{u.name}</td>
                    <td className="px-2 py-1.5"><span className="rounded border border-accent/30 px-1.5 py-0.5 font-mono text-[9px] text-accent">{u.role}</span></td>
                    <td className="px-2 py-1.5">{u.active ? <span className="text-teal">active</span> : <span className="text-red-400">disabled</span>}</td>
                    <td className="px-2 py-1.5">
                      <div className="flex gap-1">
                        <Btn variant="ghost" onClick={() => { setEditingId(u.id); setEditForm({ name: u.name, role: u.role, password: '' }); setFormMsg(null) }}>✎ Edit</Btn>
                        <Btn variant="ghost" onClick={() => toggle.mutate(u.id)} disabled={u.email === user!.email}>Toggle</Btn>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
          <Panel title="Role Permissions Matrix">
            <div className="grid gap-2 md:grid-cols-4">
              {Object.entries(ROLE_DESC).map(([r, desc]) => (
                <div key={r} className="rounded border border-navy-600/50 p-2">
                  <p className="font-mono text-[11px] font-bold text-accent">{r}</p>
                  <p className="mt-1 text-[10px] leading-snug text-slate-500">{desc}</p>
                </div>
              ))}
            </div>
          </Panel>
        </>
      )}

      {tab === 'weights' && weights && (
        <Panel title="Attribution Scoring Weights (must sum ≈ 1.00)">
          <div className="space-y-2">
            {(Object.entries(weights as unknown as Record<string, number>)).map(([k, v]) => (
              <label key={k} className="flex items-center gap-3 text-xs">
                <span className="w-44 text-slate-400 capitalize">{k.replaceAll('_', ' ')}</span>
                <input type="range" min={0} max={0.4} step={0.01} value={v} className="flex-1 accent-cyan-400"
                  onChange={e => saveWeights.mutate({ ...weights, [k]: Number(e.target.value) }, { onSuccess: undefined })}
                  onMouseUp={() => saveWeights.mutate(weights)} />
                <span className="w-12 text-right font-mono text-slate-300">{(v * 100).toFixed(0)}%</span>
              </label>
            ))}
          </div>
          <p className="mt-2 font-mono text-[11px] text-slate-500">
            Sum: {(Object.values(weights as Record<string, number>).reduce((a, b) => a + b, 0)).toFixed(2)} · changes are audited.
          </p>
        </Panel>
      )}

      {tab === 'audit' && (
        <Panel title="Audit Trail (append-only)">
          {auditQ.isLoading && <Loading message="Loading audit trail…" />}
          <div className="max-h-[60vh] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-navy-600/60 bg-navy-900 font-mono text-[10px] uppercase text-slate-500">
                <tr><th className="px-2 py-2">Time</th><th className="px-2 py-2">Actor</th><th className="px-2 py-2">Action</th><th className="px-2 py-2">Target</th><th className="px-2 py-2">Detail</th></tr>
              </thead>
              <tbody>
                {(auditQ.data || []).map((a, i) => (
                  <tr key={i} className="border-b border-navy-600/30">
                    <td className="px-2 py-1.5 font-mono text-[10px] text-slate-500">{fmtTime(a.time)}</td>
                    <td className="px-2 py-1.5 font-mono text-[10px]">{a.actor}</td>
                    <td className="px-2 py-1.5 text-accent">{a.action}</td>
                    <td className="px-2 py-1.5 text-[10px] text-slate-400">{a.target}</td>
                    <td className="max-w-[220px] truncate px-2 py-1.5 font-mono text-[10px] text-slate-500">{a.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  )
}
