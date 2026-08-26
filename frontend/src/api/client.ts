// Typed API client — all dashboard data flows from these endpoints (§51)
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message); this.status = status
  }
}

export const api = {
  token: () => localStorage.getItem('oiltrace_token') || '',

  async request<T>(path: string, opts: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = { ...(opts.headers as any) }
    if (!(opts.body instanceof FormData)) headers['Content-Type'] = 'application/json'
    if (this.token()) headers.Authorization = `Bearer ${this.token()}`
    let res: Response
    try {
      res = await fetch(path, { ...opts, headers })
    } catch {
      throw new ApiError(0, 'Cannot reach OILTRACE backend — is it running on :8000?')
    }
    if (res.status === 401 && !path.includes('/auth/login')) {
      if (this.token()) {
        localStorage.removeItem('oiltrace_token')
        window.dispatchEvent(new Event('oiltrace_logout'))
      }
      throw new ApiError(401, 'Session expired — please sign in again')
    }
    const text = await res.text()
    const data = text ? JSON.parse(text) : null
    if (!res.ok) throw new ApiError(res.status, (data as any)?.detail || `HTTP ${res.status}`)
    return data as T
  },

  get<T>(path: string) { return this.request<T>(path) },
  post<T>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'POST', body: body instanceof FormData ? body : JSON.stringify(body ?? {}) })
  },
  put<T>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PUT', body: JSON.stringify(body ?? {}) })
  },
}

export async function downloadFile(path: string, filename: string) {
  const headers: Record<string, string> = {}
  if (api.token()) headers.Authorization = `Bearer ${api.token()}`
  const res = await fetch(path, { headers })
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}
