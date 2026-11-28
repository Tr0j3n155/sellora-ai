import { PLATFORM_CAPABILITIES } from '../capabilities'
import {
  type PlatformAdapter, type PublishResult,
  type WebhookVerification, type NormalizedWebhookEvent, type HealthResult, type ExternalAccount, type TokenSet,
  platformFetchJson,
} from '../contract'

// ─── Snapchat adapter — Snap Kit Login Kit (identity only) ───────────────────
// Official platform reality (developers.snap.com): Snapchat provides NO public
// API for organic content publishing, DMs, comments, or organic webhooks.
// The official APIs are:
//   • Snap Kit Login Kit — OAuth 2.0 identity + display name/bitmoji scopes
//   • Marketing API — ADS management only (campaigns, creatives, insights)
// This adapter connects accounts honestly and reports every publishing/
// messaging capability as UNSUPPORTED. It never simulates a snap, never
// fakes a post, and the UI renders those features as unavailable.

const AUTH = 'https://accounts.snapchat.com'
const KIT = 'https://kit.snapchat.com'

export const snapchatAdapter: PlatformAdapter = {
  id: 'snapchat',
  capability: PLATFORM_CAPABILITIES.snapchat,
  webhookSecretEnv: [], // no organic webhooks exist

  oauth: {
    authorizeUrl({ appId, redirectUri, state, scope }) {
      const u = new URL(`${AUTH}/login/oauth2/authorize`)
      u.searchParams.set('client_id', appId)
      u.searchParams.set('redirect_uri', redirectUri)
      u.searchParams.set('state', state)
      u.searchParams.set('response_type', 'code')
      u.searchParams.set('scope', scope)
      return u.toString()
    },

    async exchangeCode({ code, appId, appSecret, redirectUri }): Promise<TokenSet> {
      const basic = Buffer.from(`${appId}:${appSecret}`).toString('base64')
      const body = new URLSearchParams({ code, grant_type: 'authorization_code', redirect_uri: redirectUri })
      const { status, body: res } = await platformFetchJson<{ access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string }>(
        `${AUTH}/login/oauth2/api/token`,
        { method: 'POST', headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' }, body },
      )
      if (!res?.access_token) throw new Error(res?.error ?? `token exchange failed (HTTP ${status})`)
      return { accessToken: res.access_token, refreshToken: res.refresh_token, expiresIn: res.expires_in, scopes: res.scope?.split(' '), tokenType: 'bearer' }
    },

    async refreshToken({ refreshToken, appId, appSecret }): Promise<TokenSet> {
      const basic = Buffer.from(`${appId}:${appSecret}`).toString('base64')
      const body = new URLSearchParams({ refresh_token: refreshToken, grant_type: 'refresh_token' })
      const { status, body: res } = await platformFetchJson<{ access_token?: string; refresh_token?: string; expires_in?: number; error?: string }>(
        `${AUTH}/login/oauth2/api/token`,
        { method: 'POST', headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' }, body },
      )
      if (!res?.access_token) throw new Error(res?.error ?? `refresh failed (HTTP ${status})`)
      return { accessToken: res.access_token, refreshToken: res.refresh_token, expiresIn: res.expires_in, tokenType: 'bearer' }
    },

    async listAccounts({ accessToken }): Promise<ExternalAccount[]> {
      // Kit API: query the authenticated Snap user's identity.
      const query = `query Me { me { externalId displayName bitmoji { avatar } } }`
      const { status, body } = await platformFetchJson<{ data?: { me?: { externalId?: string; displayName?: string } }; errors?: { message?: string }[] }>(
        KIT,
        { method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables: {} }) },
      )
      const me = body?.data?.me
      if (!me?.externalId) throw new Error(body?.errors?.[0]?.message ?? `Snap Kit identity query failed (HTTP ${status})`)
      return [{
        externalId: me.externalId,
        accountName: me.displayName ?? 'Snapchat user',
        handle: me.displayName ? `@${me.displayName.toLowerCase().replace(/\s+/g, '')}` : '@snapchat',
      }]
    },
  },

  verifyWebhook({ ctx }): WebhookVerification {
    // Snapchat offers no organic webhook surface: any POST claiming to be a
    // Snapchat webhook is rejected in live mode. Sandbox mode (no secrets)
    // accepts internal simulated events, flagged as sandbox.
    if (!ctx.appId) return { ok: true, verified: false, sandbox: true, reason: 'SNAP_CLIENT_ID not configured — internal simulation only' }
    return { ok: false, verified: false, sandbox: false, reason: 'Snapchat does not provide organic webhooks — event source cannot be verified' }
  },

  parseWebhook(): NormalizedWebhookEvent[] {
    // Nothing to parse: no official organic events exist.
    return []
  },

  async publish({ account, mode }): Promise<PublishResult> {
    if (mode === 'sandbox') {
      // Honest sandbox: publishing is NOT supported by the official API — we
      // refuse with 'unsupported' even in sandbox so the UI always shows the
      // real platform limitation instead of a fake success.
      return {
        ok: false,
        mode: 'sandbox',
        error: {
          code: 'unsupported',
          message: 'Snapchat does not provide an official API for organic publishing — this feature is unavailable for connected Snapchat accounts (see capability matrix).',
          retryable: false,
        },
      }
    }
    return {
      ok: false,
      mode: 'live',
      error: {
        code: 'unsupported',
        message: 'Snapchat does not provide an official API for organic publishing — the Marketing API covers ads management only.',
        retryable: false,
      },
    }
  },

  async healthCheck({ account, token, mode }): Promise<HealthResult> {
    if (mode === 'sandbox' || !token) {
      return { ok: true, state: 'healthy', detail: `Sandbox adapter: simulated healthy identity connection for ${account.handle}` }
    }
    const query = `query Me { me { externalId } }`
    const { status, body } = await platformFetchJson<{ data?: { me?: { externalId?: string } }; errors?: { message?: string }[] }>(
      KIT,
      { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ query, variables: {} }) },
    )
    if (body?.data?.me?.externalId) return { ok: true, state: 'healthy', detail: 'Snap Kit token verified (identity query)' }
    if (status === 401) return { ok: false, state: 'invalid', detail: 'Snap Kit token rejected — reconnect the account' }
    return { ok: false, state: 'degraded', detail: body?.errors?.[0]?.message ?? `Snap Kit returned HTTP ${status}` }
  },
}
