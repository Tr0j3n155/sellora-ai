import { PLATFORM_CAPABILITIES } from '../capabilities'
import {
  type PlatformAdapter, type PublishResult, type PublishError,
  type WebhookVerification, type NormalizedWebhookEvent, type HealthResult, type ExternalAccount, type TokenSet,
  platformFetchJson, apiError,
} from '../contract'
import { safeEqualHex, hmacSha256Buf } from '../crypto'

// ─── TikTok adapter — Content Posting API (Direct Post) ──────────────────────
// Official endpoints: OAuth at auth.open.tiktokapis.com, Direct Post init at
// open.tiktokapis.com/v2/post/publish/video/init/ (PULL_FROM_URL) and photo
// mode /v2/post/publish/content/init/. IMPORTANT: unaudited clients are
// restricted to SELF_ONLY privacy — the adapter surfaces this from the
// capability matrix and the UI shows it as an approval blocker.

const TOKEN_URL = 'https://open.tiktokapis.com/v2/oauth/token/'
const API = 'https://open.tiktokapis.com'

export const tiktokAdapter: PlatformAdapter = {
  id: 'tiktok',
  capability: PLATFORM_CAPABILITIES.tiktok,
  webhookSecretEnv: ['TIKTOK_APP_SECRET'],

  oauth: {
    authorizeUrl({ appId, redirectUri, state, scope }) {
      const u = new URL('https://www.tiktok.com/v2/auth/authorize/')
      u.searchParams.set('client_key', appId)
      u.searchParams.set('redirect_uri', redirectUri)
      u.searchParams.set('state', state)
      u.searchParams.set('response_type', 'code')
      u.searchParams.set('scope', scope)
      return u.toString()
    },

    async exchangeCode({ code, appId, appSecret, redirectUri }): Promise<TokenSet> {
      const body = new URLSearchParams({
        client_key: appId,
        client_secret: appSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      })
      const { status, body: res } = await platformFetchJson<{ access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: { message?: string } }>(
        TOKEN_URL,
        { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body },
      )
      if (!res?.access_token) throw new Error(res?.error?.message ?? `token exchange failed (HTTP ${status})`)
      return { accessToken: res.access_token, refreshToken: res.refresh_token, expiresIn: res.expires_in, scopes: res.scope?.split(','), tokenType: 'bearer' }
    },

    async refreshToken({ refreshToken, appId, appSecret }): Promise<TokenSet> {
      const body = new URLSearchParams({ client_key: appId, client_secret: appSecret, grant_type: 'refresh_token', refresh_token: refreshToken })
      const { status, body: res } = await platformFetchJson<{ access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: { message?: string } }>(
        TOKEN_URL,
        { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body },
      )
      if (!res?.access_token) throw new Error(res?.error?.message ?? `refresh failed (HTTP ${status})`)
      return { accessToken: res.access_token, refreshToken: res.refresh_token, expiresIn: res.expires_in, scopes: res.scope?.split(','), tokenType: 'bearer' }
    },

    async listAccounts({ accessToken, appId }): Promise<ExternalAccount[]> {
      const { status, body } = await platformFetchJson<{ data?: { user?: { open_id?: string; union_id?: string; display_name?: string; username?: string; avatar_url?: string } }; error?: { message?: string } }>(
        `${API}/v2/user/info/?fields=open_id,union_id,display_name,username,avatar_url,follower_count`,
        { headers: { authorization: `Bearer ${accessToken}`, 'x-tt-env': 'x-tt-env' } },
      )
      if (status !== 200 || !body?.data?.user) throw new Error(body?.error?.message ?? `user info failed (HTTP ${status})`)
      const u = body.data.user
      return [{
        externalId: u.union_id ?? u.open_id ?? appId ?? 'unknown',
        accountName: u.display_name ?? u.username ?? 'TikTok creator',
        handle: u.username ? `@${u.username}` : '@tiktok-creator',
      }]
    },
  },

  verifyWebhook({ headers, rawBody, ctx }): WebhookVerification {
    // TikTok-Signature = HMAC-SHA256(client_secret, client_key + timestamp + body)
    const sig = headers['tiktok-signature'] ?? headers['TikTok-Signature']
    const ts = headers['tiktok-timestamp'] ?? headers['TikTok-Timestamp']
    if (!ctx.appSecret || !ctx.appId) return { ok: false, verified: false, sandbox: true, reason: 'TIKTOK_APP_SECRET not configured — only internally-signed sandbox events are accepted' }
    if (!sig || !ts) return { ok: false, verified: false, sandbox: false, reason: 'missing TikTok-Signature/TikTok-Timestamp headers' }
    const expected = hmacSha256Buf(ctx.appSecret, `${ctx.appId}${ts}${rawBody}`).toString('hex')
    if (!safeEqualHex(sig.toLowerCase(), expected)) return { ok: false, verified: false, sandbox: false, reason: 'signature mismatch' }
    return { ok: true, verified: true, sandbox: false }
  },

  parseWebhook({ body, headers }): NormalizedWebhookEvent[] {
    const events: NormalizedWebhookEvent[] = []
    const event = typeof body.event === 'string' ? body.event : ''
    const data = (body.data ?? {}) as Record<string, unknown>
    const dedup = `${event}:${data['video_id'] ?? data['task_id'] ?? ''}:${headers['tiktok-timestamp'] ?? ''}`
    if (event === 'video.publish.complete') {
      events.push({ kind: 'post.published', externalEventId: dedup, accountExternalId: typeof data['user_openid'] === 'string' ? data['user_openid'] : undefined, postId: typeof data['video_id'] === 'string' ? data['video_id'] : undefined })
    } else if (event === 'video.publish.failed') {
      events.push({ kind: 'post.failed', externalEventId: dedup, accountExternalId: typeof data['user_openid'] === 'string' ? data['user_openid'] : undefined, postId: typeof data['video_id'] === 'string' ? data['video_id'] : undefined })
    }
    return events
  },

  async publish({ account, token, content, mode }): Promise<PublishResult> {
    if (mode === 'sandbox' || !token) {
      return { ok: true, mode: 'sandbox', providerPostId: `sbx-tt-${account.id.slice(-8)}-${Date.now().toString(36)}`, permalink: 'https://sandbox.sellora.ai/tiktok/video' }
    }

    const tags = content.hashtags?.length ? content.hashtags.map(h => (h.startsWith('#') ? h : `#${h}`)).join(' ') : ''
    const title = `${content.caption}${tags ? `\n\n${tags}` : ''}`.slice(0, 2200)

    try {
      // Photo mode (carousel of images) vs video Direct Post. The official
      // Content Posting API accepts up to 35 photo_images per DIRECT_POST.
      const fmt = content.format ?? ''
      const isPhoto = fmt.includes('carousel') && !!content.imageUrl && !content.videoUrl
      if (isPhoto) {
        const photoImages = [content.imageUrl, ...(content.imageUrls ?? [])].filter(Boolean).slice(0, 35)
        const { status, body } = await platformFetchJson<{ data?: { publish_id?: string }; error?: { code?: string; message?: string } }>(
          `${API}/v2/post/publish/content/init/`,
          {
            method: 'POST',
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8' },
            body: JSON.stringify({
              post_info: { title, privacy_level: 'SELF_ONLY', disable_comment: false },
              source_info: { source: 'PULL_FROM_URL', photo_cover_uri: photoImages[0] },
              post_mode: 'DIRECT_POST',
              media_type: 'PHOTO',
              photo_images: photoImages,
            }),
          },
        )
        const publishId = body?.data?.publish_id
        if (publishId) return { ok: true, mode: 'live', providerPostId: publishId, permalink: 'https://tiktok.com/ (photo post processing)' }
        return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'photo post init failed') }
      }

      const videoUrl = content.videoUrl ?? content.imageUrl
      if (!videoUrl) return { ok: false, mode: 'live', error: { code: 'invalid_media', message: 'TikTok Direct Post requires a video URL (PULL_FROM_URL)', retryable: false } }

      const { status, body } = await platformFetchJson<{ data?: { publish_id?: string }; error?: { code?: string; message?: string } }>(
        `${API}/v2/post/publish/video/init/`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8' },
          body: JSON.stringify({
            post_info: { title, privacy_level: 'SELF_ONLY', disable_duet: false, disable_stitch: false, disable_comment: false, brand_organic_toggle: true, is_aigc: false },
            source_info: { source: 'PULL_FROM_URL', video_url: videoUrl },
          }),
        },
      )
      const publishId = body?.data?.publish_id
      if (publishId) return { ok: true, mode: 'live', providerPostId: publishId, permalink: 'https://tiktok.com/ (video processing)' }
      return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'video post init failed') }
    } catch (e) {
      return { ok: false, mode: 'live', error: { code: 'network_error', message: e instanceof Error ? e.message : 'network failure', retryable: true } }
    }
  },

  async fetchInsights({ account, token, mode }) {
    if (mode !== 'live' || !token) return { skipped: true, reason: 'sandbox mode — insights are never fabricated' }
    try {
      const { status, body } = await platformFetchJson<{ data?: { user?: { follower_count?: number; likes_count?: number }; error?: { message?: string } } }>(
        `${API}/v2/user/info/?fields=open_id,follower_count,likes_count`,
        { headers: { authorization: `Bearer ${token}` } },
      )
      if (status !== 200 || !body?.data?.user) return { skipped: true, reason: body?.data?.error?.message ?? `user info HTTP ${status}` }
      return { metrics: { followers: body.data.user.follower_count, engagement: body.data.user.likes_count, raw: { likes_count: body.data.user.likes_count } } }
    } catch (e) {
      throw new Error(`tiktok insights: ${e instanceof Error ? e.message : String(e)}`)
    }
  },

  async fetchPostInsights({ token, mode, providerPostId }) {
    if (mode !== 'live' || !token) return { skipped: true, reason: 'sandbox mode — insights are never fabricated' }
    try {
      // Official Display API video query (video.list scope): per-video public
      // counters for posts the token's user owns.
      const { status, body } = await platformFetchJson<{ data?: { videos?: { id?: string; like_count?: number; comment_count?: number; share_count?: number; view_count?: number }[] }; error?: { code?: string; message?: string; log_id?: string } }>(
        `${API}/v2/video/list/?fields=id,like_count,comment_count,share_count,view_count`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ filters: { video_ids: [providerPostId] } }),
        },
      )
      const video = body?.data?.videos?.[0]
      if (status !== 200 || !video) {
        return { skipped: true, reason: body?.error?.message ?? `video/list HTTP ${status} (requires video.list scope and published post id)` }
      }
      return { metrics: { postId: providerPostId, likes: video.like_count, comments: video.comment_count, shares: video.share_count, views: video.view_count } }
    } catch (e) {
      throw new Error(`tiktok post insights: ${e instanceof Error ? e.message : String(e)}`)
    }
  },

  async healthCheck({ account, token, mode }): Promise<HealthResult> {
    if (mode === 'sandbox' || !token) {
      return { ok: true, state: 'healthy', detail: `Sandbox adapter: simulated healthy connection for ${account.handle}` }
    }
    const { status, body } = await platformFetchJson<{ data?: { user?: { open_id?: string } }; error?: { message?: string; code?: string } }>(
      `${API}/v2/user/info/?fields=open_id`,
      { headers: { authorization: `Bearer ${token}` } },
    )
    if (status === 200 && body?.data?.user) return { ok: true, state: 'healthy', detail: 'Token verified against TikTok user info' }
    if (status === 401 || body?.error?.code === 'invalid_access_token') return { ok: false, state: 'invalid', detail: 'Token invalid/expired — reconnect the account' }
    return { ok: false, state: 'degraded', detail: body?.error?.message ?? `TikTok API returned HTTP ${status}` }
  },
}
