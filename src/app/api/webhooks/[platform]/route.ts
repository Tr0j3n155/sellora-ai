import { createHmac, timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { rateLimit } from '@/server/auth'
import { WEBHOOK_SECRET, WEBHOOK_VERIFY_TOKEN, integrationMode } from '@/server/config'
import { hmacSha256Base64 } from '@/server/social/crypto'
import { ADAPTERS } from '@/server/social/registry'
import { verifyAndParseWebhook, processVerifiedEvents } from '@/server/social/webhook-service'

// ─── Inbound platform webhook receiver (verify-first, platform-authentic) ───
// GET  Meta-style subscription handshake (?hub.mode=subscribe&hub.challenge=…)
//      + X CRC challenge (?crc_token=…)
// POST platform events. Verification happens BEFORE any parsing:
//   • facebook / instagram / whatsapp → X-Hub-Signature-256 (HMAC-SHA256 hex, app secret)
//   • tiktok                          → TikTok-Signature (HMAC(client_secret, client_key+ts+body))
//   • x                               → X-Twitter-Webhooks-Signature (sha256=base64 HMAC, consumer secret)
//   • snapchat                        → no official organic webhooks exist (always rejected in live mode)
// When platform credentials are absent the receiver runs in SANDBOX mode: only
// events signed with the internal WEBHOOK_SECRET (x-sellora-signature, used by
// /api/webhooks/simulate) are accepted, and every row is flagged sandbox=true.
// Tenant resolution never trusts the wire — see webhook-service.ts.

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  return ab.length === bb.length && timingSafeEqual(ab, bb)
}

function headersOf(req: Request): Record<string, string> {
  const h: Record<string, string> = {}
  req.headers.forEach((v, k) => { h[k.toLowerCase()] = v })
  return h
}

function crcResponse(token: string, secret: string): NextResponse {
  const hashed = hmacSha256Base64(secret, token)
  return NextResponse.json({ response_token: `sha256=${hashed}` })
}

export async function GET(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params
  const url = new URL(req.url)

  // X Account Activity CRC challenge
  const crc = url.searchParams.get('crc_token')
  if (crc && platform === 'x') {
    const secret = process.env.X_API_SECRET ?? ''
    if (!secret) return NextResponse.json({ error: 'X_API_SECRET not configured' }, { status: 503 })
    return crcResponse(crc, secret)
  }

  // Meta subscription handshake (facebook / instagram / whatsapp)
  const mode = url.searchParams.get('hub.mode')
  const token = url.searchParams.get('hub.verify_token')
  const challenge = url.searchParams.get('hub.challenge')
  if (mode === 'subscribe' && challenge) {
    if (token && safeEqual(token, WEBHOOK_VERIFY_TOKEN())) return new NextResponse(challenge, { status: 200 })
    return new NextResponse('verify_token_mismatch', { status: 403 })
  }

  return NextResponse.json({
    receiver: platform,
    adapter: ADAPTERS[platform] ? 'official-api-adapter' : 'none',
    live: integrationMode(platform) === 'live',
    verification: ADAPTERS[platform]?.capability.webhooks.signature ?? 'no official webhooks for this platform',
    metaHandshake: 'GET ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=…',
    xCrc: platform === 'x' ? 'GET ?crc_token=… → { response_token }' : undefined,
  })
}

export async function POST(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  const adapter = ADAPTERS[platform]
  if (!adapter) return NextResponse.json({ error: 'unsupported_platform' }, { status: 404 })

  const sandbox = integrationMode(platform) !== 'live'
  if (!rateLimit(`wh:${ip}`, sandbox ? 20 : 600, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 })
  }

  const raw = await req.text()
  const headers = headersOf(req)
  const url = new URL(req.url)

  // ── 1. VERIFY FIRST (platform-authentic signature) ──
  let verification = verifyAndParseWebhook({ platform, headers, rawBody: raw, query: url.searchParams })
  if (!verification) return NextResponse.json({ error: 'unsupported_platform' }, { status: 404 })

  // Sandbox deployments (no platform credentials): unsigned external events
  // CANNOT be trusted, so they are rejected. Only internally-signed events
  // (x-sellora-signature = HMAC-SHA256(WEBHOOK_SECRET, body)) are accepted,
  // and they are flagged sandbox=true end-to-end.
  const internalSig = headers['x-sellora-signature']
  if (!verification.ok && sandbox && internalSig) {
    const secret = WEBHOOK_SECRET()
    if (!secret) {
      return NextResponse.json({ error: 'sandbox_receiver_unconfigured', detail: 'No platform credentials and no WEBHOOK_SECRET — cannot authenticate any inbound event.' }, { status: 503 })
    }
    const expected = createHmac('sha256', secret).update(raw).digest('hex')
    if (safeEqual(internalSig, expected)) {
      verification = { ok: true, verified: false, sandbox: true, reason: 'internal sandbox event (x-sellora-signature)' }
    } else {
      verification = { ok: false, verified: false, sandbox: true, reason: 'internal sandbox signature mismatch' }
    }
  }

  if (!verification.ok) {
    await dbLogRejected(platform, verification.reason ?? 'verification failed')
    return NextResponse.json({ error: 'invalid_signature', reason: verification.reason }, { status: 401 })
  }

  // ── 2. PARSE (adapter-specific payload structure) ──
  let body: Record<string, unknown>
  try { body = JSON.parse(raw) as Record<string, unknown> } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }) }

  // X CRC registration is GET-only; a POST here with crc_token is malformed.
  if (url.searchParams.get('crc_token')) return NextResponse.json({ error: 'crc_is_get_only' }, { status: 400 })

  const events = adapter.parseWebhook({ body, headers })
  if (!events.length) return NextResponse.json({ ok: true, ignored: 'no processable events in payload' })

  // ── 3. PROCESS (tenant-resolved, idempotent) ──
  try {
    const outcomes = await processVerifiedEvents({
      platform,
      events,
      signatureValid: verification.verified,
      verified: verification.verified,
      sandbox: verification.sandbox,
    })
    return NextResponse.json({ ok: true, sandbox: verification.sandbox, verified: verification.verified, outcomes })
  } catch (e) {
    console.error(`[webhook:${platform}] processing failed:`, e instanceof Error ? e.message : e)
    return NextResponse.json({ error: 'processing_failed' }, { status: 500 })
  }
}

async function dbLogRejected(platform: string, reason: string) {
  try {
    await db.webhookEvent.create({
      data: { platform, signatureValid: false, verified: false, sandbox: false, status: 'rejected', error: reason },
    })
  } catch { /* logging must never break the webhook response */ }
}
