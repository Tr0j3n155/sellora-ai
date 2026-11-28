import { db } from '@/lib/db'
import { accessTokenFor, adapterFor, appCredentialsFor, modeFor } from './registry'
import { decryptSecret, encryptSecret } from './crypto'

// ─── Connection health & token lifecycle ─────────────────────────────────────
// Health checks probe the platform with the stored token (never exposing it),
// refresh tokens when the platform supports refresh and expiry is near, and
// mark accounts invalid → 'error' status so the UI prompts reconnection.

const EXPIRY_WARNING_MS = 7 * 24 * 3600 * 1000 // 7 days → 'expiring'

export interface AccountHealthReport {
  accountId: string
  platform: string
  handle: string
  mode: 'live' | 'sandbox'
  state: 'healthy' | 'degraded' | 'invalid'
  detail: string
  refreshed: boolean
}

/** Probes a single account's token validity via its adapter health check. */
export async function checkAccountHealth(accountId: string): Promise<AccountHealthReport | undefined> {
  const account = await db.socialAccount.findUnique({ where: { id: accountId } })
  if (!account) return undefined
  const adapter = adapterFor(account.platform)
  if (!adapter) return undefined

  const mode = modeFor(account.platform)
  const creds = appCredentialsFor(account.platform)
  const token = accessTokenFor(account)

  // proactive refresh when the platform supports it and the token expires soon
  let refreshed = false
  if (mode === 'live' && token && adapter.oauth.refreshToken && account.refreshTokenEnc) {
    const exp = account.tokenExpiresAt?.getTime() ?? Infinity
    if (exp - Date.now() < EXPIRY_WARNING_MS) {
      const refresh = decryptSecret(account.refreshTokenEnc)
      if (refresh) {
        try {
          const next = await adapter.oauth.refreshToken({ refreshToken: refresh, appId: creds.appId, appSecret: creds.appSecret })
          await db.socialAccount.update({
            where: { id: account.id },
            data: {
              accessTokenEnc: encryptSecret(next.accessToken),
              refreshTokenEnc: next.refreshToken ? encryptSecret(next.refreshToken) : account.refreshTokenEnc,
              tokenExpiresAt: next.expiresIn ? new Date(Date.now() + next.expiresIn * 1000) : account.tokenExpiresAt,
              tokenUpdatedAt: new Date(),
              status: 'connected',
            },
          })
          refreshed = true
        } catch {
          // refresh failed → health check below will classify the connection
        }
      }
    }
  }

  const effectiveToken = refreshed ? accessTokenFor(await db.socialAccount.findUniqueOrThrow({ where: { id: account.id } })) : token
  const result = await adapter.healthCheck({ account, token: effectiveToken, ctx: creds, mode })

  const status = result.state === 'invalid' ? 'error'
    : result.state === 'degraded' ? 'expiring'
    : account.status === 'error' || account.status === 'expiring' ? 'connected' : account.status

  await db.socialAccount.update({
    where: { id: account.id },
    data: {
      healthStatus: result.state,
      healthDetail: `${mode === 'sandbox' ? '[sandbox] ' : ''}${result.detail}`,
      lastHealthCheck: new Date(),
      status,
    },
  }).catch(() => {})

  return {
    accountId: account.id,
    platform: account.platform,
    handle: account.handle,
    mode,
    state: result.state,
    detail: `${mode === 'sandbox' ? '[sandbox] ' : ''}${result.detail}`,
    refreshed,
  }
}

/** Health sweep for one workspace (or every live-capable account when omitted). */
export async function sweepWorkspaceHealth(workspaceId?: string): Promise<AccountHealthReport[]> {
  const accounts = await db.socialAccount.findMany({
    where: {
      status: { not: 'disconnected' },
      ...(workspaceId ? { workspaceId } : {}),
    },
    take: 100,
  })
  const reports: AccountHealthReport[] = []
  for (const a of accounts) {
    const r = await checkAccountHealth(a.id)
    if (r) reports.push(r)
  }
  return reports
}
