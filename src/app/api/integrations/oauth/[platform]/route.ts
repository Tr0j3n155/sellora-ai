import { randomBytes } from 'crypto'
import { guard, ok, fail } from '@/server/guard'
import { integrationMode } from '@/server/config'
import { ADAPTERS, appCredentialsFor } from '@/server/social/registry'
import { createPkcePair, encryptSecret } from '@/server/social/crypto'
import { signState } from '@/server/social/oauth-state'

// ─── OAuth 2.0 authorize (all six core platforms, env-gated) ─────────────────
// When real platform credentials are configured the connect button redirects
// the user to the live consent screen; otherwise the client falls back to the
// sandbox adapter. State is HMAC-signed (workspace|user|ts|platform[|pkce])
// to prevent CSRF. X uses OAuth 2.0 + PKCE (S256 challenge); the encrypted
// verifier is embedded in the signed state and consumed at the callback.

/** GET /api/integrations/oauth/[platform]?redirect=<origin> — consent URL (live) or sandbox mode. */
export async function GET(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params
  const g = await guard(req, 'integrations.connect')
  if ('response' in g) return g.response
  const adapter = ADAPTERS[platform]
  if (!adapter) return fail(404, 'unknown_platform', { supported: Object.keys(ADAPTERS) })

  const creds = appCredentialsFor(platform)
  const mode = integrationMode(platform)

  if (mode !== 'live' || !creds.appId) {
    return ok({
      platform,
      mode: 'sandbox',
      label: adapter.capability.label,
      message: `${adapter.capability.label} credentials are not configured on this deployment — the account will be connected through the sandbox adapter with simulated data flow. Publishing capabilities always follow the official platform capability matrix.`,
      capabilityNote: adapter.capability.limitations[0],
    })
  }

  const url = new URL(req.url)
  const redirectUri = `${url.searchParams.get('redirect') ?? url.origin}/api/integrations/oauth/${platform}/callback`
  const needsPkce = platform === 'x'
  const pkce = needsPkce ? createPkcePair() : undefined

  const state = signState({
    workspaceId: g.ctx.workspaceId,
    userId: g.ctx.user.id,
    ts: Date.now(),
    platform,
    pkce: pkce ? encryptSecret(pkce.verifier) : undefined,
    nonce: randomBytes(8).toString('base64url'),
  })

  const authorizeUrl = adapter.oauth.authorizeUrl({
    appId: creds.appId,
    redirectUri,
    state,
    scope: adapter.capability.oauthScopes.join(platform === 'x' ? ' ' : ','),
    pkce: pkce ? { challenge: pkce.challenge } : undefined,
  })

  return ok({
    platform,
    mode: 'live',
    label: adapter.capability.label,
    authorizeUrl,
    scopes: adapter.capability.oauthScopes,
    approvalRequirement: adapter.capability.approvalRequirement,
  })
}
