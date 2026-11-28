'use client'

// ─── Typed fetch wrapper for the Sellora API ─────────────────────────────────
// All requests carry cookies (httpOnly session). 403s surface as the same
// 'aim-denied' UX the client-side permission gate uses.

export class ApiError extends Error {
  status: number
  permission?: string
  code?: string
  constructor(status: number, message: string, permission?: string, code?: string) {
    super(message)
    this.status = status
    this.permission = permission
    this.code = code
  }
}

export async function api<T = Record<string, unknown>>(
  path: string,
  opts?: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown },
): Promise<T> {
  const res = await fetch(path, {
    method: opts?.method ?? 'GET',
    headers: opts?.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: 'include',
  })
  let payload: Record<string, unknown> = {}
  try {
    payload = await res.json()
  } catch { /* empty body */ }

  if (!res.ok) {
    if (res.status === 403 && typeof window !== 'undefined') {
      const permission = typeof payload.permission === 'string' ? payload.permission : 'unknown'
      window.dispatchEvent(new CustomEvent('aim-denied', { detail: { permission, action: permission } }))
    }
    if (res.status === 401 && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('aim-unauthorized'))
    }
    throw new ApiError(res.status, typeof payload.error === 'string' ? payload.error : `Request failed (${res.status})`, typeof payload.permission === 'string' ? payload.permission : undefined, typeof payload.code === 'string' ? payload.code : undefined)
  }
  return payload as T
}

let tempCounter = Date.now() % 1000000
/** Optimistic temp ids are marked so reconcile can find them. */
export const tempId = (prefix: string) => `${prefix}-tmp-${++tempCounter}`
export const isTempId = (id: string) => id.includes('-tmp-')
