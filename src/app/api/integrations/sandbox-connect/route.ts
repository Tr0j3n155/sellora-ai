import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { db } from '@/lib/db'
import { mapAccount } from '@/server/serialize'
import { ADAPTERS } from '@/server/social/registry'
import { canPublishPosts, canMessage, canComments } from '@/server/social/capabilities'
import { uid } from '@/lib/aim/engine'
import { assertWithinLimit, EntitlementError, entitlementFail } from '@/server/entitlements'

// ─── Sandbox account connect (POST /api/integrations/sandbox-connect) ────────
// Without platform credentials there is no real OAuth — this endpoint creates
// an HONEST sandbox account row: connectionMode 'sandbox', adapter
// '<platform>-official', permissions derived from the official capability
// matrix (publishing scopes are withheld for platforms that cannot publish).
// Sandbox accounts are clearly labelled everywhere in the UI.

const PLATFORM_LABELS: Record<string, string> = {
  facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', snapchat: 'Snapchat', x: 'X', whatsapp: 'WhatsApp', youtube: 'YouTube', linkedin: 'LinkedIn',
}

export async function POST(req: Request) {
  const g = await guard(req, 'integrations.connect')
  if ('response' in g) return g.response
  const b = await readJson<{ platform?: string; accountName?: string }>(req)
  const platform = String(b.platform ?? '')
  const adapter = ADAPTERS[platform]
  if (!adapter) return fail(400, 'unsupported_platform', { supported: Object.keys(ADAPTERS) })

  const existing = await db.socialAccount.findFirst({ where: { workspaceId: g.ctx.workspaceId, platform, connectionMode: 'sandbox' } })
  if (existing) return ok({ account: mapAccount(existing), existed: true })

  try {
    await assertWithinLimit(g.ctx.workspaceId, 'socialAccounts', 1)
  } catch (e) {
    if (e instanceof EntitlementError) { const f = entitlementFail(e); return fail(f.status, f.body.message as string, f.body) }
    throw e
  }

  // capability-derived permissions — never grant what the platform does not support
  const permissions: string[] = ['Account identity']
  if (canPublishPosts(platform)) permissions.push('Publish content')
  if (canComments(platform)) permissions.push('Read & reply comments')
  if (canMessage(platform)) permissions.push('Send & receive messages')
  if (adapter.capability.insights.supported) permissions.push('Read insights')

  const label = PLATFORM_LABELS[platform] ?? platform
  const requestedName = String(b.accountName ?? `${label} (sandbox)`)
  const handle = requestedName.toLowerCase().replace(/[^a-z0-9._-]/g, '')

  const account = await db.socialAccount.create({
    data: {
      id: uid('int'),
      workspaceId: g.ctx.workspaceId,
      platform,
      // deterministic wire identity for sandbox webhooks — signed sandbox events
      // referencing this id tenant-resolve exactly like live accounts do
      externalId: uid('sbx'),
      accountName: requestedName,
      handle: `@${handle || `${platform}-sandbox`}`,
      status: 'connected',
      permissions,
      connectionMode: 'sandbox',
      adapter: `${platform}-official`,
      connectedAt: new Date(),
      lastSync: new Date(),
      healthStatus: 'healthy',
      healthDetail: '[sandbox] simulated connection — no platform credentials on this deployment',
    },
  })

  await writeAudit({
    workspaceId: g.ctx.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name,
    category: 'integrations', action: 'Connected sandbox account', resource: `${platform} · ${account.handle}`,
    detail: 'Sandbox adapter — no live platform credentials configured on this deployment',
    req,
  })

  return ok({ account: mapAccount(account), mode: 'sandbox', capabilityNote: adapter.capability.limitations[0] })
}
