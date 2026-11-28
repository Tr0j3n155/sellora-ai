import { timingSafeEqual } from 'crypto'
import { NonRetryableJobError } from '@/server/jobs'
import { PLATFORM_CAPABILITIES } from '../capabilities'
import {
  type PlatformAdapter, type PublishResult, type PublishError,
  type WebhookVerification, type NormalizedWebhookEvent, type HealthResult, type ExternalAccount, type TokenSet,
  platformFetchJson, apiError,
} from '../contract'
import { safeEqualHex, hmacSha256Hex } from '../crypto'

// ─── Facebook Pages adapter — Meta Graph API ─────────────────────────────────
// Live endpoints (official): OAuth dialog + /oauth/access_token, long-lived
// page tokens via /me/accounts, publishing via /{page-id}/feed | /photos |
// /videos | /video_reels, webhooks signed with X-Hub-Signature-256.

const GRAPH = 'https://graph.facebook.com/v21.0'

function metaSignatureValid(secret: string, rawBody: string, header: string | undefined): boolean {
  if (!secret || !header) return false
  const expected = `sha256=${hmacSha256Hex(secret, rawBody)}`
  try {
    const a = Buffer.from(header)
    const b = Buffer.from(expected)
    return a.length === b.length && timingSafeEqual(a, b)
  } catch {
    return false
  }
}

export const facebookAdapter: PlatformAdapter = {
  id: 'facebook',
  capability: PLATFORM_CAPABILITIES.facebook,
  webhookSecretEnv: ['META_APP_SECRET'],

  oauth: {
    authorizeUrl({ appId, redirectUri, state, scope }) {
      const u = new URL(`${GRAPH.replace('/v21.0', '')}/v21.0/dialog/oauth`)
      u.searchParams.set('client_id', appId)
      u.searchParams.set('redirect_uri', redirectUri)
      u.searchParams.set('state', state)
      u.searchParams.set('response_type', 'code')
      u.searchParams.set('scope', scope)
      return u.toString()
    },

    async exchangeCode({ code, appId, appSecret, redirectUri }): Promise<TokenSet> {
      const { status, body } = await platformFetchJson<{ access_token?: string; expires_in?: number; error?: { message?: string } }>(
        `${GRAPH}/oauth/access_token?client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&code=${encodeURIComponent(code)}&redirect_uri=${encodeURIComponent(redirectUri)}`,
      )
      if (!body?.access_token) throw new Error(body?.error?.message ?? `token exchange failed (HTTP ${status})`)
      return { accessToken: body.access_token, expiresIn: body.expires_in, tokenType: 'bearer' }
    },

    async extendToken({ accessToken, appId, appSecret }): Promise<TokenSet> {
      const { status, body } = await platformFetchJson<{ access_token?: string; expires_in?: number; error?: { message?: string } }>(
        `${GRAPH}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&fb_exchange_token=${encodeURIComponent(accessToken)}`,
      )
      if (!body?.access_token) throw new Error(body?.error?.message ?? `long-lived token exchange failed (HTTP ${status})`)
      return { accessToken: body.access_token, expiresIn: body.expires_in, tokenType: 'bearer' }
    },

    // Facebook page tokens do not expire via a refresh endpoint; revocation happens by deleting the grant.
    async listAccounts({ accessToken }): Promise<ExternalAccount[]> {
      const { status, body } = await platformFetchJson<{ data?: { id: string; name: string; username?: string; followers_count?: number }[]; error?: { message?: string } }>(
        `${GRAPH}/me/accounts?fields=id,name,username,followers_count&access_token=${encodeURIComponent(accessToken)}`,
      )
      if (status !== 200 || body?.error) throw new Error(body?.error?.message ?? `failed to list pages (HTTP ${status})`)
      return (body.data ?? []).map(p => ({
        externalId: p.id,
        accountName: p.name,
        handle: `@${p.username ?? p.name.toLowerCase().replace(/\s+/g, '_')}`,
        followers: p.followers_count,
      }))
    },
  },

  verifyWebhook({ headers, rawBody, ctx }): WebhookVerification {
    const sig = headers['x-hub-signature-256'] ?? headers['X-Hub-Signature-256']
    if (!ctx.appSecret) return { ok: false, verified: false, sandbox: true, reason: 'META_APP_SECRET not configured — only internally-signed sandbox events are accepted' }
    if (!sig) return { ok: false, verified: false, sandbox: false, reason: 'missing x-hub-signature-256 header' }
    if (!metaSignatureValid(ctx.appSecret, rawBody, sig)) return { ok: false, verified: false, sandbox: false, reason: 'signature mismatch' }
    return { ok: true, verified: true, sandbox: false }
  },

  parseWebhook({ body }): NormalizedWebhookEvent[] {
    const events: NormalizedWebhookEvent[] = []
    const object = typeof body.object === 'string' ? body.object : ''
    const entries = Array.isArray(body.entry) ? (body.entry as Record<string, unknown>[]) : []

    for (const entry of entries) {
      const pageId = typeof entry.id === 'string' ? entry.id : undefined
      // messaging (Messenger conversation on the Page)
      const messaging = Array.isArray(entry.messaging) ? (entry.messaging as Record<string, unknown>[]) : []
      for (const m of messaging) {
        const senderId = typeof (m.sender as Record<string, unknown> | undefined)?.id === 'string' ? String((m.sender as Record<string, unknown>).id) : undefined
        const message = (m.message as Record<string, unknown> | undefined)
        const mid = typeof message?.mid === 'string' ? message.mid : undefined
        const text = typeof message?.text === 'string' ? message.text : ''
        if (senderId) {
          events.push({
            kind: 'message.received',
            externalEventId: mid ?? `${pageId}:${senderId}:${typeof m.timestamp === 'number' ? m.timestamp : ''}`,
            accountExternalId: pageId,
            customer: { name: `Messenger user ${String(senderId).slice(-4)}`, handle: `fb-${senderId}` },
            text,
            at: typeof m.timestamp === 'number' ? new Date(m.timestamp).toISOString() : undefined,
          })
        }
      }
      // changes (feed posts, comments, reactions)
      const changes = Array.isArray(entry.changes) ? (entry.changes as Record<string, unknown>[]) : []
      for (const c of changes) {
        const field = typeof c.field === 'string' ? c.field : ''
        const value = (c.value ?? {}) as Record<string, unknown>
        if (field === 'feed' && value.verb === 'add' && typeof value.item === 'string' && value.item === 'comment') {
          events.push({
            kind: 'comment.created',
            externalEventId: typeof value['comment_id'] === 'string' ? String(value['comment_id']) : undefined,
            accountExternalId: pageId,
            customer: { name: `Facebook user ${String(value['from_id'] ?? '').slice(-4)}`, handle: value['from_id'] ? `fb-${value['from_id']}` : undefined },
            text: typeof value.message === 'string' ? value.message : '',
            postId: typeof value['post_id'] === 'string' ? String(value['post_id']) : undefined,
            commentId: typeof value['comment_id'] === 'string' ? String(value['comment_id']) : undefined,
          })
        }
      }
      if (object) events.forEach(e => { e.raw = { object, entryId: pageId } })
    }
    return events
  },

  async publish({ account, token, content, ctx, mode }): Promise<PublishResult> {
    if (mode === 'sandbox' || !token) {
      // Deterministic sandbox result — clearly labelled, never claims live success.
      return { ok: true, mode: 'sandbox', providerPostId: `sbx-fb-${account.id.slice(-8)}-${Date.now().toString(36)}`, permalink: 'https://sandbox.sellora.ai/facebook/post' }
    }

    // Live: media posts go through /photos or /videos; text through /feed.
    try {
      const base = `${GRAPH}/${account.externalId ?? account.id}`
      const wantsImage = !!content.imageUrl
      const wantsVideo = !!content.videoUrl
      const message = content.caption

      if (wantsVideo) {
        const { status, body } = await platformFetchJson<{ id?: string; error?: { message?: string } }>(
          `${base}/videos?file_url=${encodeURIComponent(content.videoUrl!)}&description=${encodeURIComponent(message)}&access_token=${encodeURIComponent(token)}`,
          { method: 'POST' },
        )
        if (status !== 200 || !body?.id) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'video publish failed') }
        return { ok: true, mode: 'live', providerPostId: body.id, permalink: `https://facebook.com/${account.handle.slice(1)}/videos/${body.id}` }
      }

      if (wantsImage) {
        const { status, body } = await platformFetchJson<{ post_id?: string; id?: string; error?: { message?: string } }>(
          `${base}/photos?url=${encodeURIComponent(content.imageUrl!)}&caption=${encodeURIComponent(message)}&access_token=${encodeURIComponent(token)}`,
          { method: 'POST' },
        )
        if (status !== 200 || !(body?.post_id || body?.id)) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'photo publish failed') }
        const id = body.post_id ?? body.id!
        return { ok: true, mode: 'live', providerPostId: id, permalink: `https://facebook.com/${id}` }
      }

      const { status, body } = await platformFetchJson<{ id?: string; error?: { message?: string } }>(
        `${base}/feed?message=${encodeURIComponent(message)}&access_token=${encodeURIComponent(token)}`,
        { method: 'POST' },
      )
      if (status !== 200 || !body?.id) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'feed publish failed') }
      return { ok: true, mode: 'live', providerPostId: body.id, permalink: `https://facebook.com/${body.id}` }
    } catch (e) {
      const err: PublishError = { code: 'network_error', message: e instanceof Error ? e.message : 'network failure', retryable: true }
      return { ok: false, mode: 'live', error: err }
    }
  },

  async sendMessage({ account, token, message, ctx, mode }) {
    if (mode === 'sandbox' || !token) {
      return { ok: true, mode: 'sandbox', providerMessageId: `sbx-fb-msg-${Date.now().toString(36)}` }
    }
    try {
      const { status, body } = await platformFetchJson<{ message_id?: string; recipient_id?: string; error?: { message?: string } }>(
        `${GRAPH}/me/messages?recipient={"id":"${encodeURIComponent(message.to)}"}&message={"text":${JSON.stringify(message.text)}}&access_token=${encodeURIComponent(token)}`,
        { method: 'POST', headers: { 'content-type': 'application/json' } },
      )
      if (status !== 200 || !body?.message_id) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'send failed') }
      return { ok: true, mode: 'live', providerMessageId: body.message_id }
    } catch (e) {
      return { ok: false, mode: 'live', error: { code: 'network_error', message: e instanceof Error ? e.message : 'network failure', retryable: true } }
    }
  },

  async fetchInsights({ account, token, mode }) {
    if (mode !== 'live' || !token) return { skipped: true, reason: 'sandbox mode — insights are never fabricated' }
    try {
      const igId = account.externalId ?? account.id
      const page = await platformFetchJson<{ followers_count?: number; error?: { message?: string; code?: number } }>(
        `${GRAPH}/${igId}?fields=followers_count&access_token=${encodeURIComponent(token)}`,
      )
      const metrics = await platformFetchJson<{ data?: { name: string; values: { value: number }[] }[]; error?: { message?: string; code?: number } }>(
        `${GRAPH}/${igId}/insights?metric=page_impressions,page_engaged_users&period=day&access_token=${encodeURIComponent(token)}`,
      )
      if (page.status !== 200 || metrics.status !== 200) {
        if (metrics.body?.error?.code === 190 || page.body?.error?.code === 190) throw new NonRetryableJobError('facebook token invalid')
        return { skipped: true, reason: page.body?.error?.message ?? metrics.body?.error?.message ?? `insights HTTP ${metrics.status}` }
      }
      const raw: Record<string, unknown> = {}
      let reach = 0, engagement = 0
      for (const row of metrics.body?.data ?? []) {
        const v = row.values?.[0]?.value ?? 0
        raw[row.name] = v
        if (row.name === 'page_impressions') reach = v
        if (row.name === 'page_engaged_users') engagement = v
      }
      return { metrics: { followers: page.body?.followers_count, reach, engagement, raw } }
    } catch (e) {
      if (e instanceof NonRetryableJobError) throw e
      throw new Error(`facebook insights: ${e instanceof Error ? e.message : String(e)}`)
    }
  },

  async fetchPostInsights({ token, mode, providerPostId }) {
    if (mode !== 'live' || !token) return { skipped: true, reason: 'sandbox mode — insights are never fabricated' }
    try {
      const { status, body } = await platformFetchJson<{ data?: { name: string; values: { value: number }[] }[]; error?: { message?: string; code?: number } }>(
        `${GRAPH}/${providerPostId}/insights?metric=post_impressions,post_engaged_users&access_token=${encodeURIComponent(token)}`,
      )
      if (status !== 200) {
        if (body?.error?.code === 190) throw new NonRetryableJobError('facebook token invalid')
        return { skipped: true, reason: body?.error?.message ?? `post insights HTTP ${status}` }
      }
      const metrics: Record<string, unknown> = {}
      for (const row of body?.data ?? []) metrics[row.name] = row.values?.[0]?.value ?? 0
      return { metrics: { ...metrics, postId: providerPostId } }
    } catch (e) {
      if (e instanceof NonRetryableJobError) throw e
      throw new Error(`facebook post insights: ${e instanceof Error ? e.message : String(e)}`)
    }
  },

  async healthCheck({ account, token, mode }): Promise<HealthResult> {
    if (mode === 'sandbox' || !token) {
      return { ok: true, state: 'healthy', detail: `Sandbox adapter: simulated healthy connection for ${account.handle}` }
    }
    const { status, body } = await platformFetchJson<{ id?: string; error?: { message?: string; code?: number } }>(
      `${GRAPH}/${account.externalId ?? 'me'}?fields=id&access_token=${encodeURIComponent(token)}`,
    )
    if (status === 200 && body?.id) return { ok: true, state: 'healthy', detail: `Token verified against ${account.handle}` }
    if (status === 401 || body?.error?.code === 190) return { ok: false, state: 'invalid', detail: 'Token rejected (code 190) — reconnect the account' }
    return { ok: false, state: 'degraded', detail: body?.error?.message ?? `Graph API returned HTTP ${status}` }
  },
}
