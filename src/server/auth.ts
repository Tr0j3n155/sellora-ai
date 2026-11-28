import { createHash, randomBytes, scryptSync, timingSafeEqual, createHmac } from 'crypto'
import { db } from '@/lib/db'

// ─── Password hashing (scrypt, production-grade, no extra deps) ──────────────

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 64).toString('hex')
  return `scrypt$${salt}$${hash}`
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, salt, hash] = stored.split('$')
    if (scheme !== 'scrypt' || !salt || !hash) return false
    const candidate = scryptSync(password, salt, 64)
    const expected = Buffer.from(hash, 'hex')
    return candidate.length === expected.length && timingSafeEqual(candidate, expected)
  } catch {
    return false
  }
}

// ─── Session tokens ──────────────────────────────────────────────────────────

export const SESSION_COOKIE = 'sellora_session'

export function newSessionToken(): string {
  return randomBytes(32).toString('hex')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

// ─── TOTP (RFC 6238) — real two-factor, no extra deps ────────────────────────

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function generateTotpSecret(length = 20): string {
  const bytes = randomBytes(length)
  let out = ''
  for (let i = 0; i < length; i++) out += B32[bytes[i] % 32]
  return out
}

function base32Decode(s: string): Buffer {
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const ch of s.toUpperCase().replace(/=+$/, '')) {
    const idx = B32.indexOf(ch)
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

export function totpCode(secret: string, timeStepOffset = 0, stepSeconds = 30): string {
  const counter = Math.floor(Date.now() / 1000 / stepSeconds) + timeStepOffset
  const buf = Buffer.alloc(8)
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0)
  buf.writeUInt32BE(counter % 2 ** 32, 4)
  const hmac = createHmac('sha1', base32Decode(secret))
  hmac.update(buf)
  const digest = hmac.digest()
  const offset = digest[digest.length - 1] & 0x0f
  const code = ((digest[offset] & 0x7f) << 24) | (digest[offset + 1] << 16) | (digest[offset + 2] << 8) | digest[offset + 3]
  return String(code % 1_000_000).padStart(6, '0')
}

export function verifyTotp(secret: string, code: string): boolean {
  const clean = code.trim()
  if (!/^\d{6}$/.test(clean)) return false
  // accept ±1 step for clock drift
  return totpCode(secret, 0) === clean || totpCode(secret, -1) === clean || totpCode(secret, 1) === clean
}

export function otpauthUri(secret: string, email: string): string {
  return `otpauth://totp/Sellora%20AI:${encodeURIComponent(email)}?secret=${secret}&issuer=Sellora%20AI&algorithm=SHA1&digits=6&period=30`
}

// ─── Recovery codes ──────────────────────────────────────────────────────────

export function generateRecoveryCodes(count = 6): string[] {
  return Array.from({ length: count }, () => randomBytes(5).toString('hex').match(/.{1,5}/g)!.join('-'))
}

// ─── Simple in-memory rate limiter (auth hygiene) ────────────────────────────

const buckets = new Map<string, { count: number; resetAt: number }>()

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now()
  const b = buckets.get(key)
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  b.count++
  return b.count <= limit
}

// ─── Authenticated principal resolution ──────────────────────────────────────

export interface SessionUser {
  id: string
  email: string
  name: string
  avatarColor: string
  jobTitle: string | null
  emailVerified: boolean
  timezone: string
  language: string
  notifyPrefs: Record<string, unknown>
  twoFactorEnabled: boolean
  sessionId: string
}

/** Resolve the logged-in user from the session cookie. Returns null when unauthenticated. */
export async function getSessionUser(req: Request): Promise<SessionUser | null> {
  const cookieHeader = req.headers.get('cookie') ?? ''
  const match = cookieHeader.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`))
  const token = match?.[1]
  if (!token) return null
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  })
  if (!session || session.revoked) return null
  if (session.expiresAt.getTime() < Date.now()) return null
  // touch last-active (throttled to once per minute)
  const touched = lastTouch.get(session.id)
  if (!touched || Date.now() - touched > 60_000) {
    lastTouch.set(session.id, Date.now())
    void db.session.update({ where: { id: session.id }, data: { lastActiveAt: new Date() } }).catch(() => {})
  }
  const u = session.user
  return {
    id: u.id, email: u.email, name: u.name, avatarColor: u.avatarColor, jobTitle: u.jobTitle,
    emailVerified: u.emailVerified, timezone: u.timezone, language: u.language,
    notifyPrefs: (u.notifyPrefs ?? {}) as Record<string, unknown>,
    twoFactorEnabled: u.twoFactorEnabled, sessionId: session.id,
  }
}

const lastTouch = new Map<string, number>()

/** Resolve an API-key principal (Authorization: Bearer sk_live_…) for programmatic access. */
export async function getApiKeyPrincipal(req: Request): Promise<{ workspaceId: string; scopes: string[]; keyId: string } | null> {
  const auth = req.headers.get('authorization') ?? ''
  const m = auth.match(/^Bearer\s+(sk_live_\S+)$/i)
  if (!m) return null
  const key = await db.apiKey.findUnique({ where: { keyHash: hashApiKey(m[1]) } })
  if (!key || key.revoked) return null
  void db.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } }).catch(() => {})
  return { workspaceId: key.workspaceId, scopes: (key.scopes ?? []) as string[], keyId: key.id }
}

export function deviceFromRequest(req: Request): { device: string; browser: string; ip: string } {
  const ua = req.headers.get('user-agent') ?? ''
  const browser = /Edg/.test(ua) ? 'Edge' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : 'Browser'
  const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android device' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'Device'
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local'
  return { device, browser: `${device} · ${browser}`, ip }
}

// ─── Pending 2FA challenge (HMAC-signed, 5-minute TTL) ───────────────────────

const HMAC_SECRET = process.env.SESSION_HMAC_SECRET || 'sellora-hmac-v1'

export function signPending2fa(userId: string): string {
  const exp = Date.now() + 5 * 60_000
  const payload = `${userId}.${exp}`
  const sig = createHmac('sha256', HMAC_SECRET).update(payload).digest('hex').slice(0, 32)
  return `${payload}.${sig}`
}

export function verifyPending2fa(token: string): string | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [userId, exp, sig] = parts
  if (!userId || !exp || Number(exp) < Date.now()) return null
  const expect = createHmac('sha256', HMAC_SECRET).update(`${userId}.${exp}`).digest('hex').slice(0, 32)
  return sig === expect ? userId : null
}
