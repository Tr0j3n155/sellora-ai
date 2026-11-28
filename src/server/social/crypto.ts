import { createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual, createHmac, createHash } from 'crypto'

// ─── Secret-at-rest encryption for platform tokens ───────────────────────────
// Access/refresh tokens never leave this module in plaintext: they are stored
// as AES-256-GCM ciphertext ("v1.iv.tag.ciphertext", base64url parts) and are
// never serialized to the client. The key comes from TOKEN_ENCRYPTION_KEY via
// scrypt; a deployment without the env var still works (sandbox mode) using a
// deterministic local key so the demo does not crash — production deployments
// MUST set TOKEN_ENCRYPTION_KEY (the config registry surfaces this).

const VERSION = 'v1'
let cachedKey: Buffer | null = null

function key(): Buffer {
  if (cachedKey) return cachedKey
  const secret = process.env.TOKEN_ENCRYPTION_KEY?.trim() || 'sellora-local-development-key (set TOKEN_ENCRYPTION_KEY in production)'
  cachedKey = scryptSync(secret, 'sellora.token.encryption.v1', 32)
  return cachedKey
}

/** True when the deployment configured a real encryption key. */
export const tokenEncryptionConfigured = () => !!process.env.TOKEN_ENCRYPTION_KEY?.trim()

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), enc.toString('base64url')].join('.')
}

export function decryptSecret(encoded: string | null | undefined): string | null {
  if (!encoded) return null
  const parts = encoded.split('.')
  if (parts.length !== 4 || parts[0] !== VERSION) return null
  try {
    const [, iv, tag, data] = parts
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'))
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

/** Display-safe preview: never reveals a usable token. */
export function maskSecret(plain: string): string {
  if (!plain) return '—'
  if (plain.length <= 10) return '••••••••'
  return `${plain.slice(0, 4)}••••${plain.slice(-4)}`
}

/** Constant-time string comparison for signature verification. */
export function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

/** HMAC-SHA256 hex digest — used by Meta-style (X-Hub-Signature-256) checks. */
export function hmacSha256Hex(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body, 'utf8').digest('hex')
}

/** HMAC-SHA256 base64 digest — used by X (sha256=…) webhook signatures. */
export function hmacSha256Base64(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body, 'utf8').digest('base64')
}

/** HMAC-SHA256 raw digest — used by TikTok webhook signatures. */
export function hmacSha256Buf(secret: string, body: string): Buffer {
  return createHmac('sha256', secret).update(body, 'utf8').digest()
}

/** URL-safe PKCE pair for X OAuth 2.0 (S256 challenge). */
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  return { verifier, challenge }
}
