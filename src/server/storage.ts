import { createHash, createHmac } from 'crypto'
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import { PUBLIC_DIR } from './storage-config'

// ─── Media object storage (S3-compatible, SigV4, dependency-free) ────────────
// When S3_* env vars are configured, media is uploaded to any S3-compatible
// bucket (AWS S3, Cloudflare R2, MinIO, Wasabi …) using raw REST + AWS
// Signature V4 signing implemented with node:crypto — no SDK dependency.
// Without credentials, storage falls back to LOCAL mode: files are written to
// public/uploads and served by the app origin (works for sandbox; a public
// MEDIA_PUBLIC_BASE_URL makes these URLs reachable by platform media pulls).

export type StorageMode = 's3' | 'local'

export interface StorageTarget { mode: StorageMode; key: string; url: string }

function s3Env() {
  return {
    endpoint: process.env.S3_ENDPOINT?.replace(/\/$/, '') ?? '',
    region: process.env.S3_REGION ?? 'us-east-1',
    bucket: process.env.S3_BUCKET ?? '',
    accessKey: process.env.S3_ACCESS_KEY_ID ?? '',
    secretKey: process.env.S3_SECRET_ACCESS_KEY ?? '',
    publicBase: process.env.S3_PUBLIC_BASE_URL?.replace(/\/$/, '') ?? '',
  }
}

export function storageMode(): StorageMode {
  const s = s3Env()
  return s.endpoint && s.bucket && s.accessKey && s.secretKey ? 's3' : 'local'
}

export function storageConfigured(): boolean {
  return storageMode() === 's3'
}

// ─── AWS Signature V4 (subset: PUT object, presigned GET) ────────────────────

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest()
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex')
}

interface SigV4Params { method: 'PUT' | 'GET'; path: string; query?: Record<string, string>; body?: Buffer; contentType?: string; amzDate: string; expires?: number }

function signRequest(s: ReturnType<typeof s3Env>, p: SigV4Params) {
  const url = new URL(`${s.endpoint}/${s.bucket}/${p.path}`)
  const query = p.query ?? {}
  for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v)

  const amzDate = p.amzDate
  const dateStamp = amzDate.slice(0, 8)
  const payloadHash = p.method === 'PUT' ? sha256Hex(p.body ?? Buffer.alloc(0)) : 'UNSIGNED-PAYLOAD'

  const headers: Record<string, string> = {
    host: url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  }
  if (p.contentType) headers['content-type'] = p.contentType

  const signedHeaderKeys = Object.keys(headers).sort()
  const canonicalHeaders = signedHeaderKeys.map(k => `${k}:${headers[k]}\n`).join('')
  const signedHeaders = signedHeaderKeys.join(';')
  const canonicalQuery = [...url.searchParams.entries()].map(([k, v]) => [encodeURIComponent(k), encodeURIComponent(v)]).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&')
  const canonicalRequest = [p.method, url.pathname, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join('\n')

  const scope = `${dateStamp}/${s.region}/s3/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n')
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${s.secretKey}`, dateStamp), s.region), 's3'), 'aws4_request')
  const signature = createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex')

  if (p.method === 'PUT') {
    headers.authorization = `AWS4-HMAC-SHA256 Credential=${s.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
    return { url: url.toString(), headers }
  }
  // presigned GET (query auth)
  const qs = new URLSearchParams(query)
  qs.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256')
  qs.set('X-Amz-Credential', `${s.accessKey}/${scope}`)
  qs.set('X-Amz-Date', amzDate)
  qs.set('X-Amz-Expires', String(p.expires ?? 604800))
  qs.set('X-Amz-SignedHeaders', 'host')
  const presignCanonical = [p.method, url.pathname, [...qs.entries()].map(([k, v]) => [encodeURIComponent(k), encodeURIComponent(v)]).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('&'), `host:${url.host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n')
  const presignStringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(presignCanonical)].join('\n')
  const presignSignature = createHmac('sha256', signingKey).update(presignStringToSign, 'utf8').digest('hex')
  qs.set('X-Amz-Signature', presignSignature)
  return { url: `${s.endpoint}/${s.bucket}/${p.path}?${qs.toString()}`, headers: {} }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/** Stores a media object and returns a publicly fetchable URL (direct or presigned). */
export async function putMedia(workspaceId: string, filename: string, body: Buffer, contentType: string): Promise<StorageTarget> {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-80) || 'asset'
  const key = `${workspaceId}/${Date.now().toString(36)}-${safeName}`
  const mode = storageMode()

  if (mode === 's3') {
    const s = s3Env()
    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '')
    const { url, headers } = signRequest(s, { method: 'PUT', path: key, body, contentType, amzDate })
    const res = await fetch(url, { method: 'PUT', headers, body: new Uint8Array(body) })
    if (!res.ok) throw new Error(`S3 upload failed: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
    const publicUrl = s.publicBase ? `${s.publicBase}/${key}` : (() => {
      const amz = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '')
      return signRequest(s, { method: 'GET', path: key, amzDate: amz, expires: 604_800 }).url
    })()
    return { mode: 's3', key, url: publicUrl }
  }

  // local fallback: public/uploads served by the app origin
  const dir = path.join(PUBLIC_DIR, 'uploads', workspaceId)
  await mkdir(dir, { recursive: true })
  const file = path.join(dir, key.split('/').pop()!)
  await writeFile(file, body)
  const base = process.env.MEDIA_PUBLIC_BASE_URL?.replace(/\/$/, '') ?? ''
  return { mode: 'local', key, url: `${base}/uploads/${workspaceId}/${key.split('/').pop()}` }
}

/** Decodes a data: URI into buffer + content type (returns null for non-data URLs). */
export function decodeDataUrl(value: string): { buffer: Buffer; contentType: string } | null {
  const m = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(value)
  if (!m) return null
  const contentType = m[1] ?? 'application/octet-stream'
  if (!m[2]) return null // URL-encoded data URIs are not used by this app
  return { buffer: Buffer.from(m[3], 'base64'), contentType }
}
