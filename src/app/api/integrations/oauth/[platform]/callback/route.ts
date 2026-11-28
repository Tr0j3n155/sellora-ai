import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { integrationMode } from '@/server/config'
import { ADAPTERS, appCredentialsFor } from '@/server/social/registry'
import { encryptSecret, decryptSecret } from '@/server/social/crypto'
import { verifyState } from '@/server/social/oauth-state'
import { assertWithinLimit, EntitlementError } from '@/server/entitlements'

// ─── OAuth callback: exchange code → persist tokens → upsert accounts ───────
// Live mode exchanges the authorization code with the platform's official
// token endpoint, PERSISTS access + refresh tokens (AES-256-GCM encrypted) and
// upserts one SocialAccount row per platform account the token unlocks.
// Sandbox mode renders an explanatory page. Tokens are NEVER discarded after
// connecting, and are NEVER returned to the client.

function page(title: string, message: string, ok: boolean) {
  return new NextResponse(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#fafafa;color:#1e1b2e}main{text-align:center;max-width:460px;padding:2rem}h1{font-size:1.25rem}p{color:#6b7280;line-height:1.6}a{color:#8b5cf6;font-weight:600}</style></head><body><main><h1>${ok ? '✓' : '⚠'} ${title}</h1><p>${message}</p><p><a href="/">Return to Sellora</a></p></main></body></html>`, { headers: { 'content-type': 'text/html' } })
}

export async function GET(req: Request, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const error = url.searchParams.get('error_description') ?? url.searchParams.get('error')

  if (error) return page('Connection cancelled', `The platform returned: ${error}. No account was connected.`, false)
  const ctx = state ? verifyState(state) : null
  if (!ctx) return page('Invalid state', 'The OAuth state could not be verified (expired or tampered). Start the connection again.', false)
  if (!code) return page('Missing code', 'No authorization code was returned by the platform.', false)

  const adapter = ADAPTERS[platform]
  const mode = integrationMode(platform)
  if (mode !== 'live' || !adapter) {
    return page('Sandbox mode', `${platform} credentials are not configured on this deployment, so live OAuth cannot complete. Connect the account from the Integrations page to use the sandbox adapter instead.`, false)
  }

  const creds = appCredentialsFor(platform)
  try {
    // ── exchange the code (PKCE verifier for X) ──
    const pkceVerifier = ctx.pkce ? decryptSecret(ctx.pkce) ?? undefined : undefined
    const tokens = await adapter.oauth.exchangeCode({ code, appId: creds.appId, appSecret: creds.appSecret, redirectUri: `${url.origin}/api/integrations/oauth/${platform}/callback`, pkceVerifier })

    // long-lived tokens where the platform supports the exchange (Meta)
    const effective = adapter.oauth.extendToken
      ? await adapter.oauth.extendToken({ accessToken: tokens.accessToken, appId: creds.appId, appSecret: creds.appSecret }).catch(() => tokens)
      : tokens

    // ── list connectable accounts for this token ──
    const accounts = await adapter.oauth.listAccounts({ accessToken: effective.accessToken, appId: creds.appId, appSecret: creds.appSecret })
    const scoped = accounts.length ? accounts : [{ externalId: `me-${platform}`, accountName: adapter.capability.label, handle: `@${platform}` }]

    let connected = 0
    for (const acc of scoped) {
      const existing = await db.socialAccount.findFirst({ where: { workspaceId: ctx.workspaceId, platform, externalId: acc.externalId } })
      const tokenData = {
        connectionMode: 'live',
        accessTokenEnc: encryptSecret(effective.accessToken),
        refreshTokenEnc: effective.refreshToken ? encryptSecret(effective.refreshToken) : null,
        tokenType: effective.tokenType ?? 'bearer',
        scopes: (effective.scopes ?? adapter.capability.oauthScopes) as never,
        tokenExpiresAt: effective.expiresIn ? new Date(Date.now() + effective.expiresIn * 1000) : null,
        tokenUpdatedAt: new Date(),
        pkceVerifierEnc: null,
        status: 'connected',
        connectedAt: new Date(),
        lastSync: new Date(),
        adapter: `${platform}-official`,
        healthStatus: 'healthy',
        healthDetail: `Live OAuth completed ${new Date().toISOString()}`,
      }
      if (existing) {
        await db.socialAccount.update({ where: { id: existing.id }, data: tokenData })
      } else {
        try {
          await assertWithinLimit(ctx.workspaceId, 'socialAccounts', 1)
        } catch (e) {
          if (e instanceof EntitlementError) {
            // plan limit reached: skip creating further NEW accounts, keep the ones already connected in this flow
            continue
          }
          throw e
        }
        await db.socialAccount.create({
          data: {
            workspaceId: ctx.workspaceId, platform,
            accountName: acc.accountName, handle: acc.handle, externalId: acc.externalId,
            followers: acc.followers ?? 0,
            permissions: permissionSummary(adapter.capability.oauthScopes),
            ...tokenData,
          },
        })
      }
      connected++
    }

    await db.auditEvent.create({
      data: {
        workspaceId: ctx.workspaceId, timestamp: new Date(), category: 'integrations',
        actorId: ctx.userId, actorName: 'OAuth', actorType: 'user',
        action: `Connected via ${adapter.capability.label} OAuth`, resource: `${connected} account(s)`, result: 'success',
        detail: `Scopes: ${(effective.scopes ?? adapter.capability.oauthScopes).join(', ')}`,
      },
    })
    return page(
      'Account connected',
      `${connected} ${adapter.capability.label} account(s) were connected to your workspace through the official API. Access and refresh tokens were stored encrypted.` + (adapter.capability.approvalRequirement.includes('audit') || adapter.capability.approvalRequirement.includes('review') ? ` Platform approval note: ${adapter.capability.approvalRequirement}` : ''),
      true,
    )
  } catch (e) {
    console.error(`[oauth:${platform}] callback failed:`, e instanceof Error ? e.message : e)
    return page('Connection failed', `The token exchange with ${platform} failed. Check the deployment credentials and try again. (${e instanceof Error ? e.message : 'unknown error'})`, false)
  }
}

function permissionSummary(scopes: string[]): string[] {
  const perms: string[] = []
  if (scopes.some(s => /publish|video\.publish|tweet\.write|pages_manage_posts/.test(s))) perms.push('Publish content')
  if (scopes.some(s => /comments|tweet\.read/.test(s))) perms.push('Read comments')
  if (scopes.some(s => /messages|messaging|dm\.|whatsapp_business_messaging/.test(s))) perms.push('Read & reply messages')
  if (scopes.some(s => /insights|user\.info|video\.list/.test(s))) perms.push('Read insights')
  return perms.length ? perms : ['Account identity']
}
