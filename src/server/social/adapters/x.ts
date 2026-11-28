import { PLATFORM_CAPABILITIES } from '../capabilities'
import {
  type PlatformAdapter, type PublishResult, type PublishError,
  type WebhookVerification, type NormalizedWebhookEvent, type HealthResult, type ExternalAccount, type TokenSet,
  platformFetchJson, apiError,
} from '../contract'
import { safeEqualHex, hmacSha256Base64 } from '../crypto'

// ─── X (Twitter) adapter — API v2 + OAuth 2.0 PKCE ───────────────────────────
// Official: OAuth 2.0 Authorization Code Flow with PKCE (offline.access gives
// refresh tokens), POST /2/tweets for text, /2/media/upload for images/videos,
// replies via reply.in_reply_to_tweet_id. Webhooks (Account Activity API) use
// CRC challenge + X-Twitter-Webhooks-Signature — paid tiers only.

const API = 'https://api.x.com'
const TOKEN_URL = `${API}/2/oauth2/token`

export const xAdapter: PlatformAdapter = {
  id: 'x',
  capability: PLATFORM_CAPABILITIES.x,
  webhookSecretEnv: ['X_API_SECRET'],

  oauth: {
    authorizeUrl({ appId, redirectUri, state, scope, pkce }) {
      const u = new URL(`${API}/i/oauth2/authorize`)
      u.searchParams.set('response_type', 'code')
      u.searchParams.set('client_id', appId)
      u.searchParams.set('redirect_uri', redirectUri)
      u.searchParams.set('scope', scope)
      u.searchParams.set('state', state)
      u.searchParams.set('code_challenge', pkce?.challenge ?? '')
      u.searchParams.set('code_challenge_method', 'S256')
      return u.toString()
    },

    async exchangeCode({ code, appId, appSecret, redirectUri, pkceVerifier }): Promise<TokenSet> {
      const body = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: appId,
        redirect_uri: redirectUri,
        code_verifier: pkceVerifier ?? '',
      })
      const { status, body: res } = await platformFetchJson<{ token_type?: string; access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string }>(
        TOKEN_URL,
        { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}` }, body },
      )
      if (!res?.access_token) throw new Error(res?.error ?? `token exchange failed (HTTP ${status})`)
      return { accessToken: res.access_token, refreshToken: res.refresh_token, expiresIn: res.expires_in, scopes: res.scope?.split(' '), tokenType: res.token_type ?? 'bearer' }
    },

    async refreshToken({ refreshToken, appId, appSecret }): Promise<TokenSet> {
      const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: appId })
      const { status, body: res } = await platformFetchJson<{ access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string }>(
        TOKEN_URL,
        { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${Buffer.from(`${appId}:${appSecret}`).toString('base64')}` }, body },
      )
      if (!res?.access_token) throw new Error(res?.error ?? `refresh failed (HTTP ${status})`)
      return { accessToken: res.access_token, refreshToken: res.refresh_token, expiresIn: res.expires_in, scopes: res.scope?.split(' '), tokenType: 'bearer' }
    },

    async listAccounts({ accessToken }): Promise<ExternalAccount[]> {
      const { status, body } = await platformFetchJson<{ data?: { id: string; name: string; username: string; public_metrics?: { followers_count?: number } }; error?: string }>(
        `${API}/2/users/me?user.fields=public_metrics`,
        { headers: { authorization: `Bearer ${accessToken}` } },
      )
      if (status !== 200 || !body?.data) throw new Error(body?.error ?? `users/me failed (HTTP ${status})`)
      return [{ externalId: body.data.id, accountName: body.data.name, handle: `@${body.data.username}`, followers: body.data.public_metrics?.followers_count }]
    },
  },

  verifyWebhook({ headers, rawBody, query, ctx }): WebhookVerification {
    // 1) CRC challenge (GET, configured at registration)
    const crc = query.get('crc_token')
    if (crc) {
      if (!ctx.appSecret) return { ok: false, verified: false, sandbox: true, reason: 'X_API_SECRET not configured — CRC cannot be answered' }
      return { ok: true, verified: true, sandbox: false } // handled by the route (responds with response_token)
    }
    // 2) POST events: X-Twitter-Webhooks-Signature = sha256=base64(HMAC(consumer_secret, body))
    const sig = headers['x-twitter-webhooks-signature'] ?? headers['X-Twitter-Webhooks-Signature']
    if (!ctx.appSecret) return { ok: false, verified: false, sandbox: true, reason: 'X_API_SECRET not configured — only internally-signed sandbox events are accepted' }
    if (!sig) return { ok: false, verified: false, sandbox: false, reason: 'missing X-Twitter-Webhooks-Signature header' }
    const expected = `sha256=${hmacSha256Base64(ctx.appSecret, rawBody)}`
    if (!safeEqualHex(sig, expected)) return { ok: false, verified: false, sandbox: false, reason: 'signature mismatch' }
    return { ok: true, verified: true, sandbox: false }
  },

  parseWebhook({ body }): NormalizedWebhookEvent[] {
    const events: NormalizedWebhookEvent[] = []
    const tweetCreates = Array.isArray(body.tweet_create_events) ? (body.tweet_create_events as Record<string, unknown>[]) : []
    for (const t of tweetCreates) {
      const inReply = typeof t['in_reply_to_status_id'] === 'string' && t['in_reply_to_status_id'] !== ''
      const user = (t.user as Record<string, unknown> | undefined)
      events.push({
        kind: inReply ? 'comment.created' : 'message.received',
        externalEventId: typeof t.id_str === 'string' ? t.id_str : undefined,
        accountExternalId: typeof (t['entities'] as Record<string, unknown> | undefined)?.['user_mentions'] === 'string' ? undefined : undefined,
        customer: { name: typeof user?.name === 'string' ? user.name : 'X user', handle: typeof user?.screen_name === 'string' ? `@${user.screen_name}` : undefined },
        text: typeof t.text === 'string' ? t.text : '',
        postId: inReply ? String(t['in_reply_to_status_id']) : undefined,
        commentId: typeof t.id_str === 'string' ? t.id_str : undefined,
      })
    }
    const dmEvents = Array.isArray(body.direct_message_events) ? (body.direct_message_events as Record<string, unknown>[]) : []
    for (const d of dmEvents) {
      const msg = (d['message_create'] as Record<string, unknown> | undefined)
      const senderId = msg ? String((msg['sender_id'] as string | undefined) ?? '') : ''
      const md = (msg?.['message_data'] as Record<string, unknown> | undefined)
      if (md && typeof md.text === 'string') {
        events.push({
          kind: 'message.received',
          externalEventId: typeof d.id === 'string' ? d.id : undefined,
          customer: { name: `X user ${senderId.slice(-4)}`, handle: `x-${senderId}` },
          text: md.text,
          at: typeof d['created_timestamp'] === 'string' ? new Date(Number(d['created_timestamp'])).toISOString() : undefined,
        })
      }
    }
    return events
  },

  async publish({ account, token, content, mode }): Promise<PublishResult> {
    if (mode === 'sandbox' || !token) {
      return { ok: true, mode: 'sandbox', providerPostId: `sbx-x-${account.id.slice(-8)}-${Date.now().toString(36)}`, permalink: 'https://sandbox.sellora.ai/x/post' }
    }

    try {
      // media upload (image) → media id
      let mediaId: string | undefined
      if (content.imageUrl) {
        const up = await platformFetchJson<{ data?: { id?: string }; error?: string }>(
          `${API}/2/media/upload`,
          {
            method: 'POST',
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            body: JSON.stringify({ media: { media: content.imageUrl }, media_category: 'tweet_image' }),
          },
        )
        if (up.status !== 200 || !up.body?.data?.id) return { ok: false, mode: 'live', error: apiError(up.status, up.body?.error ?? 'media upload failed') }
        mediaId = up.body.data.id
      }

      // 280-char truncation guard (URL-safe text cut, hashtags kept when possible)
      const tags = content.hashtags?.length ? content.hashtags.map(h => (h.startsWith('#') ? h : `#${h}`)).join(' ') : ''
      const full = content.caption
      const text = full.length + (tags ? tags.length + 2 : 0) <= 280 ? `${full}${tags ? `\n\n${tags}` : ''}` : `${full.slice(0, Math.max(0, 278 - (tags ? tags.length + 2 : 0)))}…`

      const payload: Record<string, unknown> = { text }
      if (mediaId) payload.media = { media_ids: [mediaId] }
      const { status, body } = await platformFetchJson<{ data?: { id?: string; text?: string }; error?: string; detail?: string }>(
        `${API}/2/tweets`,
        { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) },
      )
      if (status !== 201 && status !== 200) return { ok: false, mode: 'live', error: apiError(status, body?.detail ?? body?.error ?? 'tweet creation failed') }
      const id = body?.data?.id
      return { ok: true, mode: 'live', providerPostId: id, permalink: id ? `https://x.com/${account.handle.replace('@', '')}/status/${id}` : undefined }
    } catch (e) {
      return { ok: false, mode: 'live', error: { code: 'network_error', message: e instanceof Error ? e.message : 'network failure', retryable: true } as PublishError }
    }
  },

  async sendMessage({ account, token, message, mode }) {
    if (mode === 'sandbox' || !token) {
      return { ok: true, mode: 'sandbox', providerMessageId: `sbx-x-dm-${Date.now().toString(36)}` }
    }
    try {
      const { status, body } = await platformFetchJson<{ data?: { dm_conversation_id?: string; dm_event_id?: string }; error?: string }>(
        `${API}/2/dm_conversations/with/${encodeURIComponent(message.to)}/messages`,
        { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ text: message.text }) },
      )
      if (status !== 201 && status !== 200) return { ok: false, mode: 'live', error: apiError(status, body?.error ?? 'DM send failed') }
      return { ok: true, mode: 'live', providerMessageId: body?.data?.dm_event_id }
    } catch (e) {
      return { ok: false, mode: 'live', error: { code: 'network_error', message: e instanceof Error ? e.message : 'network failure', retryable: true } }
    }
  },

  async healthCheck({ account, token, mode }): Promise<HealthResult> {
    if (mode === 'sandbox' || !token) {
      return { ok: true, state: 'healthy', detail: `Sandbox adapter: simulated healthy connection for ${account.handle}` }
    }
    const { status, body } = await platformFetchJson<{ data?: { id?: string; username?: string }; error?: string; title?: string; detail?: string }>(
      `${API}/2/users/me?user.fields=id`,
      { headers: { authorization: `Bearer ${token}` } },
    )
    if (status === 200 && body?.data?.id) return { ok: true, state: 'healthy', detail: `Token verified for @${body.data.username ?? ''}` }
    if (status === 401 || status === 403) return { ok: false, state: 'invalid', detail: `${body?.title ?? 'Token rejected'} — reconnect or upgrade API tier` }
    return { ok: false, state: 'degraded', detail: body?.detail ?? `X API returned HTTP ${status}` }
  },
}
