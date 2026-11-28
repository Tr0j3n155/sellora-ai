import { createHmac, timingSafeEqual } from 'crypto'

// ─── OAuth state (CSRF-safe, HMAC-signed, PKCE-capable) ──────────────────────

export interface OAuthStatePayload {
  workspaceId: string
  userId: string
  ts: number
  platform: string
  pkce?: string // PKCE verifier, encrypted before embedding (x adapter)
  nonce: string
}

const STATE_TTL_MS = 10 * 60_000

function stateSecret(): string {
  return process.env.WEBHOOK_SECRET || process.env.REALTIME_SECRET || 'sellora-dev-state'
}

export function signState(payload: OAuthStatePayload): string {
  const json = JSON.stringify(payload)
  const enc = Buffer.from(json).toString('base64url')
  return `${enc}.${createHmac('sha256', stateSecret()).update(enc).digest('base64url')}`
}

export function verifyState(state: string): OAuthStatePayload | null {
  const [enc, sig] = state.split('.')
  if (!enc || !sig) return null
  const expected = createHmac('sha256', stateSecret()).update(enc).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const payload = JSON.parse(Buffer.from(enc, 'base64url').toString()) as OAuthStatePayload
    if (Date.now() - payload.ts > STATE_TTL_MS) return null
    return payload
  } catch {
    return null
  }
}
