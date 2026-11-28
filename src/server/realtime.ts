import { REALTIME_EMIT_PORT, REALTIME_SECRET } from './config'

// ─── Realtime fan-out (server → socket.io mini-service → browsers) ──────────
// Best-effort: if the realtime service is down, business logic continues
// unaffected. Events are dropped, never queued — clients refetch on reconnect.

export type RealtimeEvent =
  | 'notification:new'
  | 'inbox:message'
  | 'comments:new'
  | 'content:published'
  | 'content:scheduled'
  | 'content:updated'
  | 'destination:updated'
  | 'leads:new'
  | 'orders:new'
  | 'approvals:new'
  | 'approvals:resolved'
  | 'followup:executed'
  | 'worker:tick'

let lastError = ''
let lastOkAt = 0

export function realtimeHealth() {
  return { ok: lastOkAt > 0, lastOkAt: lastOkAt || null, lastError: lastError || null }
}

/** Fire-and-forget emit into a workspace room. Never throws. */
export function emitRealtime(workspaceId: string, event: RealtimeEvent, payload: unknown): void {
  const port = REALTIME_EMIT_PORT()
  const body = JSON.stringify({ secret: REALTIME_SECRET(), workspaceId, event, payload, at: new Date().toISOString() })
  fetch(`http://127.0.0.1:${port}/emit`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    signal: AbortSignal.timeout(2000),
  })
    .then(res => {
      if (res.ok) { lastOkAt = Date.now(); lastError = '' } else { lastError = `emit ${res.status}` }
    })
    .catch((e: unknown) => { lastError = e instanceof Error ? e.message : 'emit failed' })
}
