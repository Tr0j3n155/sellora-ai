import type { SocialAccount } from '@prisma/client'
import type { PlatformCapability } from './capabilities'

// ─── Unified platform adapter contract ───────────────────────────────────────
// Every platform adapter implements this single interface so the publishing
// pipeline, webhook receiver, connection manager and UI treat all six
// platforms uniformly. Live mode talks to the official platform API; sandbox
// mode (no platform credentials on the deployment) runs a deterministic,
// clearly-labelled simulation — never claiming to be production data.

export type PlatformId = string

/** Normalized platform account discovered after OAuth (one token may unlock several pages/IG accounts). */
export interface ExternalAccount {
  externalId: string
  accountName: string
  handle: string
  followers?: number
  avatarColor?: string
}

export interface TokenSet {
  accessToken: string
  refreshToken?: string
  expiresIn?: number // seconds
  tokenType?: string
  scopes?: string[]
}

export interface OAuthConfig {
  /** The consent URL the user must open. state is pre-signed; pkce is required for X. */
  authorizeUrl(opts: { appId: string; redirectUri: string; state: string; scope: string; pkce?: { challenge: string } }): string
  /** Exchanges an authorization code for a token set (live mode). */
  exchangeCode(opts: { code: string; appId: string; appSecret: string; redirectUri: string; pkceVerifier?: string }): Promise<TokenSet>
  /** Exchanges a short-lived token for a long-lived one when the platform supports it. */
  extendToken?(opts: { accessToken: string; appId: string; appSecret: string }): Promise<TokenSet>
  /** Refreshes an expired token (platforms with refresh tokens: X, TikTok, Snapchat). */
  refreshToken?(opts: { refreshToken: string; appId: string; appSecret: string }): Promise<TokenSet>
  /** Revokes the token on disconnect when the platform supports server-side revocation. */
  revokeToken?(opts: { accessToken: string; appId: string; appSecret: string }): Promise<boolean>
  /** Lists connectable accounts for a user token (pages / IG business accounts / phone numbers). */
  listAccounts(opts: { accessToken: string; appId?: string; appSecret?: string }): Promise<ExternalAccount[]>
}

export interface PublishContentInput {
  title: string
  caption: string
  headline?: string
  cta?: string
  hashtags: string[]
  format: string // ContentFormat id or generic
  /** public URL of the primary image (workspace-originated; adapters may re-host) */
  imageUrl?: string
  /** additional public image URLs for multi-image posts (Instagram carousel children, TikTok photo mode, …) */
  imageUrls?: string[]
  videoUrl?: string
  aspect?: string
  payload?: Record<string, unknown> // per-destination overrides validated by the adapter
}

export interface PublishError {
  code: string // invalid_media | missing_permission | rate_limited | token_invalid | api_error | unsupported | network_error
  message: string
  retryable: boolean
  rateLimited?: boolean
}

export interface PublishResult {
  ok: boolean
  mode: 'live' | 'sandbox'
  providerPostId?: string
  permalink?: string
  error?: PublishError
}

export interface SendMessageInput {
  to: string // platform-side conversation / recipient id
  text: string
  kind?: 'text' | 'template'
}

export interface SendMessageResult {
  ok: boolean
  mode: 'live' | 'sandbox'
  providerMessageId?: string
  error?: PublishError
}

/** A webhook event parsed into Sellora's internal shape. */
export interface NormalizedWebhookEvent {
  kind: 'message.received' | 'comment.created' | 'post.published' | 'post.failed' | 'status.update' | 'unknown'
  externalEventId?: string // dedup key
  accountExternalId?: string // which connected account it belongs to
  customer?: { name: string; handle?: string; phone?: string; email?: string }
  text?: string
  postId?: string
  commentId?: string
  at?: string
  raw?: Record<string, unknown> // sanitized (token fields stripped)
}

export interface WebhookVerification {
  ok: boolean
  /** true when the platform's signature scheme verified with configured secrets */
  verified: boolean
  sandbox: boolean
  reason?: string
}

export interface HealthResult {
  ok: boolean
  detail: string // human readable, no secrets
  /** 'invalid' means the token was rejected → account must be reconnected */
  state: 'healthy' | 'degraded' | 'invalid'
}

export interface AdapterRequestContext {
  appId: string
  appSecret: string
}

export interface PlatformAdapter {
  id: PlatformId
  capability: PlatformCapability

  oauth: OAuthConfig
  /** secret header/env names used for webhook verification — surfaced in config registry */
  webhookSecretEnv: string[]

  /** Verifies the incoming request BEFORE any processing (verify-first). */
  verifyWebhook(input: { headers: Record<string, string>; rawBody: string; query: URLSearchParams; ctx: AdapterRequestContext }): WebhookVerification

  /** Parses a verified body into internal events (pure function, no side effects). */
  parseWebhook(input: { body: Record<string, unknown>; headers: Record<string, string> }): NormalizedWebhookEvent[]

  /** Publishes content to the connected account (live) or simulates (sandbox). */
  publish(input: { account: SocialAccount; token: string | null; content: PublishContentInput; ctx: AdapterRequestContext; mode: 'live' | 'sandbox' }): Promise<PublishResult>

  /**
   * Pulls live account insights when the platform officially supports them.
   * Implementations MUST run live API calls only in 'live' mode; in sandbox
   * mode they return { skipped: true } — analytics are never fabricated.
   */
  fetchInsights?(input: { account: SocialAccount; token: string | null; ctx: AdapterRequestContext; mode: 'live' | 'sandbox' }): Promise<{ skipped?: boolean; reason?: string; metrics?: { followers?: number; reach?: number; engagement?: number; raw?: Record<string, unknown> } }>

  /**
   * Pulls live per-post metrics for one published destination (official
   * insights endpoints only). Sandbox mode returns { skipped: true }.
   */
  fetchPostInsights?(input: { account: SocialAccount; token: string | null; ctx: AdapterRequestContext; mode: 'live' | 'sandbox'; providerPostId: string }): Promise<{ skipped?: boolean; reason?: string; metrics?: Record<string, unknown> }>

  /** Sends an outbound message when the platform supports messaging. */
  sendMessage?(input: { account: SocialAccount; token: string | null; message: SendMessageInput; ctx: AdapterRequestContext; mode: 'live' | 'sandbox' }): Promise<SendMessageResult>

  /** Lightweight token validity probe used by the connection health checker. */
  healthCheck(input: { account: SocialAccount; token: string | null; ctx: AdapterRequestContext; mode: 'live' | 'sandbox' }): Promise<HealthResult>
}

/** Standard error mapping helper for live API calls. */
export function apiError(status: number, message: string, extra?: Partial<PublishError>): PublishError {
  if (status === 401 || status === 403) return { code: 'token_invalid', message: message || 'Platform rejected the access token — reconnect the account.', retryable: false, ...extra }
  if (status === 429) return { code: 'rate_limited', message: message || 'Platform rate limit reached — retry later.', retryable: true, rateLimited: true, ...extra }
  if (status >= 500) return { code: 'api_error', message: message || 'Platform server error — retry may succeed.', retryable: true, ...extra }
  return { code: 'api_error', message: message || 'Platform rejected the request.', retryable: false, ...extra }
}

/** Shared fetch wrapper: JSON parse + status propagation, no retry loops inside adapters (retry is a pipeline concern). */
export async function platformFetchJson<T>(url: string, init?: RequestInit): Promise<{ status: number; body: T }> {
  const res = await fetch(url, init)
  let body: T
  try {
    body = (await res.json()) as T
  } catch {
    body = undefined as unknown as T
  }
  return { status: res.status, body }
}
