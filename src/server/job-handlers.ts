import { db } from '@/lib/db'
import { registerJobType, enqueue, NonRetryableJobError } from '@/server/jobs'
import { ADAPTERS, accessTokenFor, adapterFor, appCredentialsFor, modeFor } from '@/server/social/registry'
import { canPublishPosts, PLATFORM_CAPABILITIES } from '@/server/social/capabilities'
import { publishContentToDestinations } from '@/server/social/publish'
import { checkAccountHealth } from '@/server/social/connections'

// ─── Job handlers (consumers of the durable queue) ───────────────────────────
// Registered once at import (the cron tick imports this module). Every handler
// is idempotent: a retry may repeat an operation safely.

// ── analytics.pull: live platform insights → MetricDay.platformMetrics ──────
// Sandbox accounts are skipped (never fabricated). Live failures map to
// retryable errors unless the token is invalid (dead-letter immediately).

registerJobType('analytics.pull', async (payload) => {
  const accountId = String(payload.accountId ?? '')
  const date = String(payload.date ?? new Date().toISOString().slice(0, 10))
  const account = await db.socialAccount.findUnique({ where: { id: accountId } })
  if (!account || account.status !== 'connected') throw new NonRetryableJobError('account no longer connected')
  const mode = modeFor(account.platform)
  if (mode !== 'live' || account.connectionMode !== 'live') {
    return { skipped: true, reason: 'account is sandbox-mode — insights require live OAuth credentials' }
  }
  const adapter = adapterFor(account.platform)
  if (!adapter?.fetchInsights) {
    const cap = PLATFORM_CAPABILITIES[account.platform]
    return { skipped: true, reason: cap?.insights.supported ? 'adapter has no insights implementation yet' : 'platform does not support organic insights via official API' }
  }
  const token = accessTokenFor(account)
  const creds = appCredentialsFor(account.platform)
  const result = await adapter.fetchInsights({ account, token, ctx: creds, mode })
  if (result.skipped) return { skipped: true, reason: result.reason }

  const day = await db.metricDay.findUnique({ where: { workspaceId_date: { workspaceId: account.workspaceId, date } } })
  const platformMetrics = ((day?.platformMetrics ?? {}) as Record<string, Record<string, unknown>>)
  platformMetrics[account.platform] = {
    ...result.metrics?.raw,
    followers: result.metrics?.followers,
    reach: result.metrics?.reach,
    engagement: result.metrics?.engagement,
    pulledAt: new Date().toISOString(),
    account: account.handle,
  }
  await db.metricDay.upsert({
    where: { workspaceId_date: { workspaceId: account.workspaceId, date } },
    create: { workspaceId: account.workspaceId, date, platformMetrics: platformMetrics as never, followers: result.metrics?.followers ?? 0, reach: result.metrics?.reach ?? 0, engagement: result.metrics?.engagement ?? 0 },
    update: { platformMetrics: platformMetrics as never },
  })
  await db.socialAccount.update({ where: { id: account.id }, data: { lastSync: new Date() } }).catch(() => {})

  // per-post metrics for this account's recent live published destinations
  // (official per-post endpoints only; individual failures never fail the pull)
  let postsPulled = 0
  if (adapter.fetchPostInsights) {
    const since = new Date(Date.now() - 14 * 24 * 3600_000)
    const destinations = await db.contentDestination.findMany({
      where: { accountId: account.id, status: 'published', mode: 'live', providerPostId: { not: null }, publishedAt: { gte: since } },
      select: { id: true, payload: true, providerPostId: true },
      orderBy: { publishedAt: 'desc' },
      take: 10,
    })
    for (const dest of destinations) {
      try {
        const r = await adapter.fetchPostInsights!({ account, token, ctx: creds, mode, providerPostId: dest.providerPostId! })
        if (!r.skipped && r.metrics) {
          const payload = (dest.payload ?? {}) as Record<string, unknown>
          payload.postInsights = r.metrics
          payload.postInsightsUpdatedAt = new Date().toISOString()
          await db.contentDestination.update({ where: { id: dest.id }, data: { payload: payload as never } }).catch(() => {})
          postsPulled++
        }
      } catch { /* per-post failures are contained */ }
    }
  }

  return { pulled: account.platform, followers: result.metrics?.followers, reach: result.metrics?.reach, engagement: result.metrics?.engagement, postsPulled }
})

// ── token.refresh: proactive refresh for expiring live tokens ────────────────

registerJobType('token.refresh', async (payload) => {
  const accountId = String(payload.accountId ?? '')
  const account = await db.socialAccount.findUnique({ where: { id: accountId } })
  if (!account) throw new NonRetryableJobError('account no longer exists')
  if (account.connectionMode !== 'live') return { skipped: true, reason: 'sandbox account has no live token' }
  // checkAccountHealth performs the proactive refresh (expiry window) + probe
  const report = await checkAccountHealth(account.id)
  if (!report || report.state === 'invalid') throw new Error(`token refresh/health failed for ${account.platform} account ${account.handle}`)
  return { platform: account.platform, handle: account.handle, state: report.state, refreshed: report.refreshed }
})

// ── content.publish: retryable cross-platform publish for one content item ──

registerJobType('content.publish', async (payload, job) => {
  const workspaceId = job.workspaceId ?? String(payload.workspaceId ?? '')
  const contentId = String(payload.contentId ?? '')
  if (!workspaceId || !contentId) throw new NonRetryableJobError('missing workspaceId/contentId in job payload')
  const result = await publishContentToDestinations({ workspaceId, contentId, immediate: false })
  const failedRetryable = (result.outcomes ?? []).filter(o => o.status === 'failed')
  if (!result.ok && failedRetryable.length === (result.outcomes ?? []).length) {
    // every destination failed → surface as job error so the queue retries with backoff
    throw new Error(`publish failed for all destinations: ${failedRetryable.map(f => f.error?.message ?? 'unknown').join(' · ')}`)
  }
  return { contentId, outcomes: result.outcomes }
})

// ── exported scheduler used by the cron tick ─────────────────────────────────

/** Enqueues one analytics.pull per LIVE connected account on an insights-capable platform (deduped per account per day). */
export async function scheduleAnalyticsPulls(): Promise<number> {
  const accounts = await db.socialAccount.findMany({ where: { status: 'connected', connectionMode: 'live' } })
  let scheduled = 0
  const today = new Date().toISOString().slice(0, 10)
  for (const account of accounts) {
    if (!canPublishPosts(account.platform) && !PLATFORM_CAPABILITIES[account.platform]?.insights.supported) continue
    const adapter = ADAPTERS[account.platform]
    if (!adapter?.fetchInsights) continue
    const r = await enqueue({
      type: 'analytics.pull',
      payload: { accountId: account.id },
      workspaceId: account.workspaceId,
      dedupeKey: `analytics.pull:${account.id}:${today}`,
      maxAttempts: 3,
    }).catch(() => null)
    if (r && !r.deduped) scheduled++
  }
  return scheduled
}
