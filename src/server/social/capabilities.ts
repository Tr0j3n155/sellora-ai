import type { Platform } from '@/lib/aim/types'

// ─── Official platform capability matrix (researched from developer docs) ────
// Sources (official developer documentation, reviewed for this build):
//   Meta (Facebook Pages / Instagram Graph / WhatsApp Cloud):
//     developers.facebook.com — Graph API Content Publishing, IG Content
//     Publishing (25 posts / 24 h, media container flow), WhatsApp Cloud API.
//   TikTok: developers.tiktok.com — Content Posting API Direct Post
//     (video.init, photo init, 6 init requests / min per user token,
//     unaudited clients are restricted to SELF_ONLY privacy).
//   Snapchat: developers.snap.com — Marketing API (ads management only) and
//     Snap Kit Login Kit (OAuth identity). NO organic publishing API exists.
//   X: docs.x.com — API v2 Posts (manage), OAuth 2.0 Authorization Code Flow
//     with PKCE, media upload v2, tiered access (Free/Basic/Pro), Account
//     Activity webhooks (paid tiers) with CRC + sha256 signature.
//
// The UI MUST render these capabilities as hard facts: features marked false
// are shown as "Unavailable via the official API" — never simulated.

export type SocialPlatform = Platform // 'facebook' | 'instagram' | 'tiktok' | 'snapchat' | 'x' | 'whatsapp' | …

export interface PostCapability {
  supported: boolean
  note?: string
}

export interface RateLimitInfo {
  summary: string
}

export interface PlatformCapability {
  platform: SocialPlatform
  label: string
  /** core six = mandatory product platforms; others retained for compatibility */
  tier: 'core' | 'optional'
  /** account types that can be connected through the official API */
  accountTypes: string[]
  /** official OAuth scopes requested on connect */
  oauthScopes: string[]
  /** app review / business verification required before production use */
  approvalRequirement: string
  /** connection protocol */
  oauthProtocol: string
  postFormats: {
    text: PostCapability
    image: PostCapability
    carousel: PostCapability
    video: PostCapability
    story: PostCapability
    reel: PostCapability
    shortVideo: PostCapability
  }
  messaging: PostCapability
  comments: { read: PostCapability; reply: PostCapability }
  webhooks: { supported: PostCapability; signature: string; events: string[] }
  insights: PostCapability
  rateLimits: RateLimitInfo
  mediaRequirements: {
    images: string
    videos: string
  }
  limitations: string[]
  docsUrl: string
}

const META_EVENTS = ['feed (comments, likes, reactions)', 'messages', 'messaging_postbacks', 'changes (page/IG media)']

export const PLATFORM_CAPABILITIES: Record<string, PlatformCapability> = {
  facebook: {
    platform: 'facebook',
    label: 'Facebook Pages',
    tier: 'core',
    accountTypes: ['Facebook Page (business) — personal profiles are not publishable via API'],
    oauthScopes: ['pages_show_list', 'pages_manage_posts', 'pages_read_engagement', 'pages_manage_metadata', 'pages_read_user_content', 'pages_messaging'],
    approvalRequirement: 'App review for pages_manage_posts / pages_messaging; Business verification for advanced access',
    oauthProtocol: 'Facebook Login (OAuth 2.0), long-lived page tokens via /me/accounts',
    postFormats: {
      text: { supported: true, note: 'Page feed post via /{page-id}/feed' },
      image: { supported: true, note: '/{page-id}/photos (single or multi-image)' },
      carousel: { supported: true, note: 'multi-image photo post; product carousels via commerce API' },
      video: { supported: true, note: '/{page-id}/videos' },
      story: { supported: false, note: 'Page Stories publishing is not generally available via the Graph API' },
      reel: { supported: true, note: 'Reels via /{page-id}/video_reels' },
      shortVideo: { supported: true, note: 'Reels are the short-video format' },
    },
    messaging: { supported: true, note: 'Messenger Send API with pages_messaging (24h messaging window; HUMAN_AGENT for 7 days)' },
    comments: {
      read: { supported: true, note: '/{post-id}/comments' },
      reply: { supported: true, note: 'POST /{comment-id}/comments' },
    },
    webhooks: { supported: { supported: true }, signature: 'X-Hub-Signature-256 = sha256=HMAC-SHA256(app_secret, raw body)', events: META_EVENTS },
    insights: { supported: true, note: 'Page + post insights (metric sets by permission)' },
    rateLimits: { summary: 'Business Use Case limits scale with engaged users (≈4,800 × impressions / 24 h); per-endpoint throttling surfaced in headers' },
    mediaRequirements: { images: 'JPEG/PNG up to 10 MB (4 MB for some endpoints); max 10 images per multi-photo post', videos: 'MP4/MOV up to 1 GB for basic upload; Reels ≤ 15 min recommended' },
    limitations: [
      'Publishing to personal profiles is not supported by the official API',
      'Page Stories cannot be published via API',
      'Messaging requires the 24-hour standard messaging window or approved message tags',
    ],
    docsUrl: 'https://developers.facebook.com/docs/pages-api/posts',
  },

  instagram: {
    platform: 'instagram',
    label: 'Instagram (Business)',
    tier: 'core',
    accountTypes: ['Instagram Business or Creator account linked to a Facebook Page'],
    oauthScopes: ['instagram_basic', 'instagram_content_publish', 'instagram_manage_comments', 'instagram_manage_messages', 'pages_show_list', 'pages_read_engagement'],
    approvalRequirement: 'App review for instagram_content_publish / manage_comments / manage_messages; Business account required',
    oauthProtocol: 'Facebook Login (OAuth 2.0) with Meta Graph API',
    postFormats: {
      text: { supported: false, note: 'Instagram posts require media — text-only posts do not exist' },
      image: { supported: true, note: 'two-step container → /media_publish' },
      carousel: { supported: true, note: '2–10 child containers (images and/or videos)' },
      video: { supported: true, note: 'REELS or VIDEO media containers' },
      story: { supported: true, note: 'media_type=STORIES containers (image or video)' },
      reel: { supported: true, note: 'media_type=REELS' },
      shortVideo: { supported: true, note: 'Reels are the short-video format' },
    },
    messaging: { supported: true, note: 'Instagram Messaging API (24h window; human agent tag 7 days)' },
    comments: {
      read: { supported: true, note: '/{ig-media-id}/comments' },
      reply: { supported: true, note: 'POST /{ig-comment-id}/replies' },
    },
    webhooks: { supported: { supported: true }, signature: 'X-Hub-Signature-256 = sha256=HMAC-SHA256(app_secret, raw body)', events: META_EVENTS },
    insights: { supported: true, note: '/{ig-user-id}/insights and media insights' },
    rateLimits: { summary: '25 API-published posts per 24 hours per IG account; comment/message ops throttled per Business Use Case limits' },
    mediaRequirements: { images: 'JPEG, aspect 4:5–1.91:1, ≤ 8 MB', videos: 'MP4/MOV, Reels ≤ 15 min / 1 GB, feed video ≤ 60 min' },
    limitations: [
      'Business/Creator account linked to a Facebook Page is mandatory',
      'Hard cap: 25 API publications per 24 hours',
      'Stories require a public URL for the media asset (no direct binary upload for stories)',
    ],
    docsUrl: 'https://developers.facebook.com/docs/instagram-platform/content-publishing',
  },

  tiktok: {
    platform: 'tiktok',
    label: 'TikTok',
    tier: 'core',
    accountTypes: ['Personal TikTok account (Content Posting acts as the creator) — business capabilities via TikTok for Business'],
    oauthScopes: ['user.info.basic', 'video.list', 'video.upload', 'video.publish'],
    approvalRequirement: 'App audit REQUIRED for public posts — unaudited clients are restricted to SELF_ONLY (private) posts; content posting permissions are limited to audited apps',
    oauthProtocol: 'TikTok OAuth 2.0 (authorization code, pkce optional) + client_key/client_secret',
    postFormats: {
      text: { supported: false, note: 'Content Posting API supports video and photo-mode posts only — no text-only posts' },
      image: { supported: true, note: 'Photo-mode carousels: /v2/post/publish/content/init/ (photo mode), up to 35 images' },
      carousel: { supported: true, note: 'Photo-mode post = up to 35 images; no mixed media carousels' },
      video: { supported: true, note: '/v2/post/publish/video/init/ (PULL_FROM_URL or FILE_UPLOAD chunks)' },
      story: { supported: false, note: 'No story publishing in the official API' },
      reel: { supported: false, note: 'N/A — TikTok posts are native videos (covers the reel concept)' },
      shortVideo: { supported: true, note: 'Direct Post videos ≤ 10 min' },
    },
    messaging: { supported: false, note: 'No public Direct Message API for organic accounts' },
    comments: {
      read: { supported: true, note: 'Comments API (display.list) for granted videos — limited access' },
      reply: { supported: true, note: 'Comments API reply endpoint — requires elevated access; not available to most apps' },
    },
    webhooks: { supported: { supported: true }, signature: 'TikTok-Signature = HMAC-SHA256(client_secret, client_key + timestamp + raw body)', events: ['video.publish.complete', 'video.publish.failed', 'video.publish.public', 'comment events for audited apps'] },
    insights: { supported: true, note: '/v2/user/info/ (follower_count, likes) and /v2/video/list/ with per-video metrics' },
    rateLimits: { summary: 'Direct Post init: 6 requests / minute per user access token; photo posts share the same init throttle' },
    mediaRequirements: { images: 'JPEG/PNG/WebP ≤ 20 MB each, ≤ 35 per post', videos: 'MP4/MOV/WEBM, ≤ 10 min, 5 MB–4 GB (FILE_UPLOAD chunked; PULL_FROM_URL ≤ 2 GB)' },
    limitations: [
      'Unaudited apps: all posts forced to SELF_ONLY (private) — app audit required for public reach',
      'No DM API — unified inbox cannot include TikTok conversations',
      'Comment reply access is restricted to a small set of approved apps',
      'PULL_FROM_URL requires a publicly reachable media URL',
    ],
    docsUrl: 'https://developers.tiktok.com/doc/content-posting-api-reference-direct-post',
  },

  snapchat: {
    platform: 'snapchat',
    label: 'Snapchat',
    tier: 'core',
    accountTypes: ['Snapchat user (Snap Kit Login Kit identity) / Snapchat Business (ads account via Marketing API)'],
    oauthScopes: ['snapchat-login-user-profile', 'https://auth.snapchat.com/oauth2/api/user.display_name', 'https://auth.snapchat.com/oauth2/api/user.bitmoji'],
    approvalRequirement: 'Snap Kit app approval for Login Kit; Marketing API requires an approved business (ads) account application',
    oauthProtocol: 'Snap Kit Login Kit (OAuth 2.0, authorization code + refresh tokens)',
    postFormats: {
      text: { supported: false, note: 'Snapchat has NO official API for publishing organic snaps or profile posts' },
      image: { supported: false, note: 'No organic publishing API — Marketing API manages ADS creative only' },
      carousel: { supported: false, note: 'No organic publishing API' },
      video: { supported: false, note: 'No organic publishing API' },
      story: { supported: false, note: 'No story publishing API' },
      reel: { supported: false, note: 'Not applicable' },
      shortVideo: { supported: false, note: 'Not applicable' },
    },
    messaging: { supported: false, note: 'No official API for reading/sending user Snaps or chats' },
    comments: {
      read: { supported: false, note: 'No comment concept available via API' },
      reply: { supported: false, note: 'Not applicable' },
    },
    webhooks: { supported: { supported: false, note: 'Snapchat offers no organic webhooks; only ads data via Marketing API pulls' }, signature: '—', events: [] },
    insights: { supported: false, note: 'Organic insights unavailable; ad insights exist via Marketing API (separate product surface)' },
    rateLimits: { summary: 'Login Kit: standard OAuth token limits; Marketing API: ad-account rate limits (not applicable to organic features)' },
    mediaRequirements: { images: '— (no organic publishing API)', videos: '— (no organic publishing API)' },
    limitations: [
      'Official platform position: organic content publishing is NOT available through any public API — third-party schedulers cannot post to Snapchat',
      'Connection is limited to identity (Login Kit) and ads management (Marketing API, separate scope)',
      'Publishing / inbox / comments features are permanently unavailable for connected Snapchat accounts in Sellora — shown as unavailable, never simulated',
    ],
    docsUrl: 'https://developers.snap.com/snap-kit/login-kit/overview',
  },

  x: {
    platform: 'x',
    label: 'X (Twitter)',
    tier: 'core',
    accountTypes: ['Individual X account / @handle (posting acts as the authenticated user); company accounts via their own handle'],
    oauthScopes: ['tweet.read', 'tweet.write', 'users.read', 'offline.access', 'media.write', 'dm.read', 'dm.write'],
    approvalRequirement: 'Project attached to an X Developer account; paid tier required for meaningful volume (Free tier is severely limited); DM endpoints require Basic or higher',
    oauthProtocol: 'OAuth 2.0 Authorization Code Flow with PKCE (offline.access grants refresh tokens)',
    postFormats: {
      text: { supported: true, note: 'POST /2/tweets (280 chars)' },
      image: { supported: true, note: 'media upload v2 (/2/media/upload) → media.media_ids' },
      carousel: { supported: true, note: 'up to 4 images per post' },
      video: { supported: true, note: 'chunked media upload; ≤ 140 s for most tiers' },
      story: { supported: false, note: 'No story concept on X' },
      reel: { supported: false, note: 'N/A' },
      shortVideo: { supported: true, note: 'native video in posts' },
    },
    messaging: { supported: true, note: 'POST /2/dm_conversations/with/:participant_id/messages — Basic tier and above only' },
    comments: {
      read: { supported: true, note: 'conversation_id search / GET /2/tweets/:id' },
      reply: { supported: true, note: 'POST /2/tweets with reply.in_reply_to_tweet_id' },
    },
    webhooks: { supported: { supported: true, note: 'Account Activity API — paid / enterprise tier only' }, signature: 'X-Twitter-Webhooks-Signature = sha256=base64(HMAC-SHA256(consumer_secret, raw body)) + CRC challenge', events: ['tweet_create', 'dm', 'like', 'follow'] },
    insights: { supported: true, note: 'tweet metrics (impressions, engagements) on authored posts' },
    rateLimits: { summary: 'Tiered: Free ≈ 1,500 posts/month per user (write-only, no media-rich scope guarantees); Basic ≈ 3,000 posts/user/month, 50k app-level; per-endpoint monthly + per-15-min caps' },
    mediaRequirements: { images: 'PNG/JPEG/GIF/WEBP ≤ 5 MB', videos: 'MP4 ≤ 512 MB, ≤ 140 s (chunked upload)' },
    limitations: [
      'Posting volume gated by paid API tiers — Free tier makes production social management impractical',
      'Account Activity webhooks are not available on the Free tier',
      'DM send/read requires Basic tier or higher',
      'Media upload historically required v1.1 — v2 media endpoints now cover OAuth 2.0 user context',
    ],
    docsUrl: 'https://docs.x.com/x-api/posts/creation-of-a-post',
  },

  whatsapp: {
    platform: 'whatsapp',
    label: 'WhatsApp Business (Cloud API)',
    tier: 'core',
    accountTypes: ['WhatsApp Business Account (WABA) + phone number id via Embedded Signup'],
    oauthScopes: ['whatsapp_business_messaging', 'whatsapp_business_management'],
    approvalRequirement: 'Meta Business verification + WABA; Embedded Signup flow; template approval for business-initiated messages',
    oauthProtocol: 'Facebook Login (Embedded Signup) → system-user/permanent tokens via Business Manager',
    postFormats: {
      text: { supported: false, note: 'WhatsApp is a messaging platform — there is no feed/publication concept' },
      image: { supported: false, note: 'Media exists only inside conversations' },
      carousel: { supported: false, note: 'Interactive carousels exist only as message templates' },
      video: { supported: false, note: 'Media exists only inside conversations' },
      story: { supported: false, note: 'No story API' },
      reel: { supported: false, note: 'N/A' },
      shortVideo: { supported: false, note: 'N/A' },
    },
    messaging: { supported: true, note: 'POST /{phone-number-id}/messages — text, media, templates, interactive; 24h customer service window; templates for business-initiated' },
    comments: {
      read: { supported: false, note: 'No comment concept' },
      reply: { supported: false, note: 'N/A' },
    },
    webhooks: { supported: { supported: true }, signature: 'X-Hub-Signature-256 = sha256=HMAC-SHA256(app_secret, raw body) + GET hub.challenge', events: ['messages (inbound)', 'message statuses (sent/delivered/read/failed)', 'account updates'] },
    insights: { supported: true, note: 'conversation analytics API (template + messaging buckets)' },
    rateLimits: { summary: 'Messaging throughput tiers scale with phone-number quality rating (250 → 1,000+ msg/s); template categories priced per conversation' },
    mediaRequirements: { images: 'JPEG/PNG ≤ 5 MB (media upload endpoint returns media id)', videos: 'MP4 ≤ 16 MB' },
    limitations: [
      'Not a publishing surface — all "post" formats are unsupported; the adapter exposes messaging only',
      'Business-initiated conversations require pre-approved templates outside the 24h window',
      'Phone number must be registered to the WABA (Embedded Signup / registration API)',
    ],
    docsUrl: 'https://developers.facebook.com/docs/whatsapp/cloud-api',
  },
}

/** The six mandatory core platforms, in product order. */
export const CORE_PLATFORMS: SocialPlatform[] = ['facebook', 'instagram', 'tiktok', 'snapchat', 'x', 'whatsapp']

export function capabilityOf(platform: string): PlatformCapability | undefined {
  return PLATFORM_CAPABILITIES[platform]
}

/** Convenience flags used by UI + publishing pipeline. */
export function canPublishPosts(platform: string): boolean {
  const c = PLATFORM_CAPABILITIES[platform]
  if (!c) return false
  return Object.values(c.postFormats).some(f => f.supported)
}

export function canMessage(platform: string): boolean {
  return PLATFORM_CAPABILITIES[platform]?.messaging.supported ?? false
}

export function canComments(platform: string): boolean {
  const c = PLATFORM_CAPABILITIES[platform]
  return !!c && (c.comments.read.supported || c.comments.reply.supported)
}

export function canWebhooks(platform: string): boolean {
  return PLATFORM_CAPABILITIES[platform]?.webhooks.supported.supported ?? false
}

/** Client-safe projection (never contains secrets). */
export interface CapabilitySummary {
  platform: SocialPlatform
  label: string
  tier: string
  accountTypes: string[]
  oauthScopes: string[]
  approvalRequirement: string
  oauthProtocol: string
  postFormats: PlatformCapability['postFormats']
  messaging: PostCapability
  comments: PlatformCapability['comments']
  webhooks: PlatformCapability['webhooks']
  insights: PostCapability
  rateLimits: RateLimitInfo
  mediaRequirements: PlatformCapability['mediaRequirements']
  limitations: string[]
  docsUrl: string
}

export const capabilitySummaries = (): CapabilitySummary[] =>
  CORE_PLATFORMS.map(p => PLATFORM_CAPABILITIES[p])
