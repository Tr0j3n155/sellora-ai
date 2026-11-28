import { PLATFORM_CAPABILITIES } from '../capabilities'
import { NonRetryableJobError } from '@/server/jobs'
import {
  type PlatformAdapter, type PublishResult, type PublishError,
  type WebhookVerification, type NormalizedWebhookEvent, type HealthResult, type ExternalAccount, type TokenSet,
  platformFetchJson, apiError,
} from '../contract'
import { safeEqualHex, hmacSha256Hex } from '../crypto'

// ─── Instagram (Business/Creator) adapter — Meta Graph API ───────────────────
// Requires an IG Business account linked to a Facebook Page. Publishing uses
// the two-step container flow: POST /{ig-user-id}/media → POST /media_publish.
// 25 API publications per 24 h are enforced platform-side.

const GRAPH = 'https://graph.facebook.com/v21.0'

function metaSig(secret: string, rawBody: string, header: string | undefined): boolean {
  if (!secret || !header) return false
  const expected = `sha256=${hmacSha256Hex(secret, rawBody)}`
  return safeEqualHex(header, expected)
}

function captionOf(content: { caption: string; hashtags: string[] }): string {
  const tags = content.hashtags?.length ? `\n\n${content.hashtags.map(h => (h.startsWith('#') ? h : `#${h}`)).join(' ')}` : ''
  return `${content.caption}${tags}`
}

export const instagramAdapter: PlatformAdapter = {
  id: 'instagram',
  capability: PLATFORM_CAPABILITIES.instagram,
  webhookSecretEnv: ['META_APP_SECRET'],

  oauth: {
    authorizeUrl({ appId, redirectUri, state, scope }) {
      const u = new URL('https://www.facebook.com/v21.0/dialog/oauth')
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
      if (!body?.access_token) throw new Error(body?.error?.message ?? `long-lived exchange failed (HTTP ${status})`)
      return { accessToken: body.access_token, expiresIn: body.expires_in, tokenType: 'bearer' }
    },

    async listAccounts({ accessToken }): Promise<ExternalAccount[]> {
      const { status, body } = await platformFetchJson<{
        data?: { id: string; name: string; username?: string; instagram_business_account?: { id: string; username: string; followers_count?: number } }[]
        error?: { message?: string }
      }>(`${GRAPH}/me/accounts?fields=name,username,instagram_business_account{id,username,followers_count}&access_token=${encodeURIComponent(accessToken)}`)
      if (status !== 200 || body?.error) throw new Error(body?.error?.message ?? `failed to list IG business accounts (HTTP ${status})`)
      return (body.data ?? [])
        .filter(p => p.instagram_business_account)
        .map(p => ({
          externalId: p.instagram_business_account!.id,
          accountName: p.instagram_business_account!.username,
          handle: `@${p.instagram_business_account!.username}`,
          followers: p.instagram_business_account!.followers_count,
        }))
    },
  },

  verifyWebhook({ headers, rawBody, ctx }): WebhookVerification {
    const sig = headers['x-hub-signature-256'] ?? headers['X-Hub-Signature-256']
    if (!ctx.appSecret) return { ok: false, verified: false, sandbox: true, reason: 'META_APP_SECRET not configured — only internally-signed sandbox events are accepted' }
    if (!sig) return { ok: false, verified: false, sandbox: false, reason: 'missing x-hub-signature-256 header' }
    if (!metaSig(ctx.appSecret, rawBody, sig)) return { ok: false, verified: false, sandbox: false, reason: 'signature mismatch' }
    return { ok: true, verified: true, sandbox: false }
  },

  parseWebhook({ body }): NormalizedWebhookEvent[] {
    const events: NormalizedWebhookEvent[] = []
    const entries = Array.isArray(body.entry) ? (body.entry as Record<string, unknown>[]) : []
    for (const entry of entries) {
      const igUserId = typeof entry.id === 'string' ? entry.id : undefined
      // Instagram messaging
      const messaging = Array.isArray(entry.messaging) ? (entry.messaging as Record<string, unknown>[]) : []
      for (const m of messaging) {
        const senderId = (m.sender as Record<string, unknown> | undefined)?.id
        const message = (m.message as Record<string, unknown> | undefined)
        if (senderId && message && typeof message.text === 'string') {
          events.push({
            kind: 'message.received',
            externalEventId: typeof message.mid === 'string' ? message.mid : `${igUserId}:${senderId}:${m.timestamp ?? ''}`,
            accountExternalId: igUserId,
            customer: { name: `IG user ${String(senderId).slice(-4)}`, handle: `ig-${senderId}` },
            text: message.text,
            at: typeof m.timestamp === 'number' ? new Date(m.timestamp).toISOString() : undefined,
          })
        }
      }
      // comments on IG media
      const changes = Array.isArray(entry.changes) ? (entry.changes as Record<string, unknown>[]) : []
      for (const c of changes) {
        const value = (c.value ?? {}) as Record<string, unknown>
        if (c.field === 'comments' && typeof value.id === 'string') {
          const from = (value.from as Record<string, unknown> | undefined)
          events.push({
            kind: 'comment.created',
            externalEventId: typeof value.id === 'string' ? value.id : undefined,
            accountExternalId: igUserId,
            customer: { name: typeof from?.username === 'string' ? String(from.username) : 'IG user', handle: typeof from?.username === 'string' ? `@${from.username}` : undefined },
            text: typeof value.text === 'string' ? value.text : '',
            postId: typeof value['media_id'] === 'string' ? String(value['media_id']) : undefined,
            commentId: typeof value.id === 'string' ? value.id : undefined,
          })
        }
      }
    }
    return events
  },

  async publish({ account, token, content, mode }): Promise<PublishResult> {
    if (mode === 'sandbox' || !token) {
      return { ok: true, mode: 'sandbox', providerPostId: `sbx-ig-${account.id.slice(-8)}-${Date.now().toString(36)}`, permalink: 'https://sandbox.sellora.ai/instagram/post' }
    }

    const igId = account.externalId ?? account.id
    const caption = captionOf(content)
    try {
      // Format → container media_type mapping (official Content Publishing flow)
      const fmt = content.format ?? ''
      const isReel = fmt.includes('reel')
      const isStory = fmt.includes('story')
      const isVideo = !!content.videoUrl
      const isCarousel = fmt.includes('carousel') && !!content.imageUrl

      let creationId: string | undefined
      if (isCarousel && (content.imageUrls?.length ?? 0) >= 2) {
        // Official multi-image carousel: one child container per image
        // (is_carousel_item=true), then a CAROUSEL parent carrying the caption.
        const childIds: string[] = []
        const urls = [content.imageUrl!, ...content.imageUrls!].slice(0, 10)
        for (const url of urls) {
          const { status, body } = await platformFetchJson<{ id?: string; error?: { message?: string } }>(
            `${GRAPH}/${igId}/media?image_url=${encodeURIComponent(url)}&is_carousel_item=true&access_token=${encodeURIComponent(token)}`,
            { method: 'POST' },
          )
          if (status !== 200 || !body?.id) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'carousel child container failed') }
          childIds.push(body.id)
        }
        const { status, body } = await platformFetchJson<{ id?: string; error?: { message?: string } }>(
          `${GRAPH}/${igId}/media?media_type=CAROUSEL&caption=${encodeURIComponent(caption)}&children=${encodeURIComponent(childIds.join(','))}&access_token=${encodeURIComponent(token)}`,
          { method: 'POST' },
        )
        if (status !== 200 || !body?.id) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'carousel parent container failed') }
        creationId = body.id
      } else if (isCarousel) {
        // single-image "carousel" → plain image container (multi-asset needs children)
        const { status, body } = await platformFetchJson<{ id?: string; error?: { message?: string } }>(
          `${GRAPH}/${igId}/media?image_url=${encodeURIComponent(content.imageUrl!)}&caption=${encodeURIComponent(caption)}&access_token=${encodeURIComponent(token)}`,
          { method: 'POST' },
        )
        if (status !== 200 || !body?.id) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'container creation failed') }
        creationId = body.id
      } else if (isReel || isVideo) {
        const { status, body } = await platformFetchJson<{ id?: string; error?: { message?: string } }>(
          `${GRAPH}/${igId}/media?media_type=REELS&video_url=${encodeURIComponent(content.videoUrl ?? content.imageUrl ?? '')}&caption=${encodeURIComponent(caption)}&access_token=${encodeURIComponent(token)}`,
          { method: 'POST' },
        )
        if (status !== 200 || !body?.id) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'reel container failed') }
        creationId = body.id
        // poll container status (IN_PROGRESS → FINISHED)
        for (let i = 0; i < 10; i++) {
          await new Promise(r => setTimeout(r, 2000))
          const st = await platformFetchJson<{ status_code?: string; error?: { message?: string } }>(
            `${GRAPH}/${creationId}?fields=status_code&access_token=${encodeURIComponent(token)}`,
          )
          if (st.body?.status_code === 'FINISHED') break
          if (st.body?.status_code === 'ERROR') return { ok: false, mode: 'live', error: { code: 'invalid_media', message: st.body.error?.message ?? 'video processing failed', retryable: false } }
        }
      } else if (isStory) {
        if (!content.imageUrl && !content.videoUrl) return { ok: false, mode: 'live', error: { code: 'invalid_media', message: 'Stories require an image or video URL', retryable: false } }
        const mediaType = content.videoUrl ? 'STORIES' : 'STORIES'
        const urlParam = content.videoUrl ? `video_url=${encodeURIComponent(content.videoUrl)}` : `image_url=${encodeURIComponent(content.imageUrl!)}`
        const { status, body } = await platformFetchJson<{ id?: string; error?: { message?: string } }>(
          `${GRAPH}/${igId}/media?media_type=${mediaType}&${urlParam}&access_token=${encodeURIComponent(token)}`,
          { method: 'POST' },
        )
        if (status !== 200 || !body?.id) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'story container failed') }
        creationId = body.id
      } else {
        if (!content.imageUrl) return { ok: false, mode: 'live', error: { code: 'invalid_media', message: 'Instagram posts require media — text-only posts do not exist', retryable: false } }
        const { status, body } = await platformFetchJson<{ id?: string; error?: { message?: string } }>(
          `${GRAPH}/${igId}/media?image_url=${encodeURIComponent(content.imageUrl)}&caption=${encodeURIComponent(caption)}&access_token=${encodeURIComponent(token)}`,
          { method: 'POST' },
        )
        if (status !== 200 || !body?.id) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'container creation failed') }
        creationId = body.id
      }

      const pub = await platformFetchJson<{ id?: string; error?: { message?: string; code?: number } }>(
        `${GRAPH}/${igId}/media_publish?creation_id=${encodeURIComponent(creationId!)}&access_token=${encodeURIComponent(token)}`,
        { method: 'POST' },
      )
      if (pub.status !== 200 || !pub.body?.id) return { ok: false, mode: 'live', error: apiError(pub.status, pub.body?.error?.message ?? 'media_publish failed') }
      return { ok: true, mode: 'live', providerPostId: pub.body.id, permalink: `https://instagram.com/p/${pub.body.id}` }
    } catch (e) {
      return { ok: false, mode: 'live', error: { code: 'network_error', message: e instanceof Error ? e.message : 'network failure', retryable: true } }
    }
  },

  async sendMessage({ account, token, message, mode }) {
    if (mode === 'sandbox' || !token) {
      return { ok: true, mode: 'sandbox', providerMessageId: `sbx-ig-msg-${Date.now().toString(36)}` }
    }
    try {
      const igId = account.externalId ?? account.id
      const { status, body } = await platformFetchJson<{ message_id?: string; error?: { message?: string } }>(
        `${GRAPH}/${igId}/messages`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ recipient: { id: message.to }, message: { text: message.text } }),
        },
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
      const { status, body } = await platformFetchJson<{ data?: { name: string; values: { value: number }[] }[]; error?: { message?: string; code?: number } }>(
        `${GRAPH}/${igId}/insights?metric=impressions,reach,profile_views&period=day&access_token=${encodeURIComponent(token)}`,
      )
      if (status !== 200) {
        if (body?.error?.code === 190) throw new NonRetryableJobError('instagram token invalid')
        return { skipped: true, reason: body?.error?.message ?? `insights HTTP ${status} (metric access may require instagram_manage_insights approval)` }
      }
      const raw: Record<string, unknown> = {}
      let reach = 0, engagement = 0
      for (const row of body?.data ?? []) {
        const v = row.values?.[0]?.value ?? 0
        raw[row.name] = v
        if (row.name === 'impressions') engagement = v
        if (row.name === 'reach') reach = v
      }
      return { metrics: { reach, engagement, raw } }
    } catch (e) {
      if (e instanceof NonRetryableJobError) throw e
      throw new Error(`instagram insights: ${e instanceof Error ? e.message : String(e)}`)
    }
  },

  async fetchPostInsights({ token, mode, providerPostId }) {
    if (mode !== 'live' || !token) return { skipped: true, reason: 'sandbox mode — insights are never fabricated' }
    try {
      // Metric fields: impressions/reach need instagram_manage_insights; likes/
      // comments/saved come from the media node and need the same approval.
      const insights = await platformFetchJson<{ data?: { name: string; values: { value: number }[] }[]; error?: { message?: string; code?: number } }>(
        `${GRAPH}/${providerPostId}/insights?metric=impressions,reach,saved&access_token=${encodeURIComponent(token)}`,
      )
      const media = await platformFetchJson<{ like_count?: number; comments_count?: number; permalink?: string; error?: { message?: string; code?: number } }>(
        `${GRAPH}/${providerPostId}?fields=like_count,comments_count,permalink&access_token=${encodeURIComponent(token)}`,
      )
      if (insights.status !== 200 && media.status !== 200) {
        if (insights.body?.error?.code === 190 || media.body?.error?.code === 190) throw new NonRetryableJobError('instagram token invalid')
        return { skipped: true, reason: insights.body?.error?.message ?? media.body?.error?.message ?? `post insights HTTP ${insights.status}` }
      }
      const metrics: Record<string, unknown> = { postId: providerPostId }
      for (const row of insights.body?.data ?? []) metrics[row.name] = row.values?.[0]?.value ?? 0
      if (media.body?.like_count != null) metrics.likes = media.body.like_count
      if (media.body?.comments_count != null) metrics.comments = media.body.comments_count
      if (media.body?.permalink) metrics.permalink = media.body.permalink
      return { metrics }
    } catch (e) {
      if (e instanceof NonRetryableJobError) throw e
      throw new Error(`instagram post insights: ${e instanceof Error ? e.message : String(e)}`)
    }
  },

  async healthCheck({ account, token, mode }): Promise<HealthResult> {
    if (mode === 'sandbox' || !token) {
      return { ok: true, state: 'healthy', detail: `Sandbox adapter: simulated healthy connection for ${account.handle}` }
    }
    const igId = account.externalId ?? account.id
    const { status, body } = await platformFetchJson<{ id?: string; username?: string; error?: { message?: string; code?: number } }>(
      `${GRAPH}/${igId}?fields=id,username&access_token=${encodeURIComponent(token)}`,
    )
    if (status === 200 && body?.id) return { ok: true, state: 'healthy', detail: `Token verified for @${body.username ?? igId}` }
    if (status === 401 || body?.error?.code === 190) return { ok: false, state: 'invalid', detail: 'Token rejected (code 190) — reconnect the account' }
    return { ok: false, state: 'degraded', detail: body?.error?.message ?? `Graph API returned HTTP ${status}` }
  },
}
