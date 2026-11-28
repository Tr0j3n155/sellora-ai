import { db } from '@/lib/db'

// ─── Subscription entitlements & usage limits (server-side only) ─────────────
// The client mirrors permissions for instant UX, but plan limits are enforced
// HERE — every connect/create/invite call re-checks the workspace's active
// subscription against real row counts. Limits apply to NEW consumption only:
// existing rows are never deleted or blocked (no retroactive lockout).

export type PlanId = 'starter' | 'growth' | 'pro'

export interface PlanLimits {
  /** connected social accounts per workspace */
  socialAccounts: number
  /** content items created per calendar month */
  contentPerMonth: number
  /** AI generations (copy + images) per calendar month */
  aiGenerationsPerMonth: number
  /** active workspace members */
  teamMembers: number
}

// Limits are deliberately generous so seeded demo workspaces keep working:
// enforcement applies to new consumption, never to existing rows.
export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  starter: { socialAccounts: 8, contentPerMonth: 40, aiGenerationsPerMonth: 80, teamMembers: 3 },
  growth: { socialAccounts: 16, contentPerMonth: 160, aiGenerationsPerMonth: 400, teamMembers: 8 },
  pro: { socialAccounts: 40, contentPerMonth: 600, aiGenerationsPerMonth: 1500, teamMembers: 25 },
}

export const PLAN_LABELS: Record<PlanId, string> = {
  starter: 'Starter',
  growth: 'Growth',
  pro: 'Pro',
}

export type EntitlementKey = keyof PlanLimits

export class EntitlementError extends Error {
  code = 'plan_limit'
  constructor(public key: EntitlementKey, public plan: PlanId, public used: number, public limit: number) {
    super(`Plan "${plan}" limit reached for ${key}: ${used}/${limit}`)
  }
}

function monthStart(): Date {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

export function normalizePlan(plan: string | null | undefined): PlanId {
  return plan === 'growth' || plan === 'pro' ? plan : 'starter'
}

export function limitsFor(plan: PlanId): PlanLimits {
  return PLAN_LIMITS[plan]
}

/** Resolves the workspace's effective plan (paid plan wins over trialing status). */
export async function planOf(workspaceId: string): Promise<{ plan: PlanId; status: string; renewalDate?: string }> {
  const sub = await db.subscription.findUnique({ where: { workspaceId }, select: { plan: true, status: true, renewalDate: true } })
  return { plan: normalizePlan(sub?.plan), status: sub?.status ?? 'trialing', renewalDate: sub?.renewalDate?.toISOString() }
}

/** Current usage of one entitlement, counted from real rows. */
export async function usageOf(workspaceId: string, key: EntitlementKey): Promise<number> {
  switch (key) {
    case 'socialAccounts':
      return db.socialAccount.count({ where: { workspaceId, status: 'connected' } })
    case 'contentPerMonth':
      return db.contentItem.count({ where: { workspaceId, createdAt: { gte: monthStart() } } })
    case 'teamMembers': {
      // pending invitations hold a seat just like active members
      const [members, pendingInvites] = await Promise.all([
        db.membership.count({ where: { workspaceId, status: 'active' } }),
        db.invitation.count({ where: { workspaceId, status: 'pending' } }),
      ])
      return members + pendingInvites
    }
    case 'aiGenerationsPerMonth': {
      const [tasks, images] = await Promise.all([
        db.aiTask.count({ where: { workspaceId, createdAt: { gte: monthStart() } } }),
        db.generatedImage.count({ where: { workspaceId, createdAt: { gte: monthStart() } } }),
      ])
      return tasks + images
    }
  }
}

/** Full usage snapshot for the billing UI / API. */
export async function usageSnapshot(workspaceId: string) {
  const { plan, status, renewalDate } = await planOf(workspaceId)
  const [socialAccounts, contentPerMonth, teamMembers, aiGenerationsPerMonth] = await Promise.all([
    usageOf(workspaceId, 'socialAccounts'),
    usageOf(workspaceId, 'contentPerMonth'),
    usageOf(workspaceId, 'teamMembers'),
    usageOf(workspaceId, 'aiGenerationsPerMonth'),
  ])
  return { plan, status, renewalDate, limits: PLAN_LIMITS[plan], usage: { socialAccounts, contentPerMonth, teamMembers, aiGenerationsPerMonth } }
}

/**
 * The enforcement gate. Throws EntitlementError when the limit is exhausted;
 * call sites translate that into a 402 response with an upgrade hint.
 */
export async function assertWithinLimit(workspaceId: string, key: EntitlementKey, prospective = 1): Promise<void> {
  const { plan } = await planOf(workspaceId)
  const limit = PLAN_LIMITS[plan][key]
  const used = await usageOf(workspaceId, key)
  if (used + prospective > limit) throw new EntitlementError(key, plan, used, limit)
}

/** Map an EntitlementError to a JSON error response body. */
export function entitlementFail(e: EntitlementError): { status: number; body: Record<string, unknown> } {
  return {
    status: 402,
    body: {
      error: 'plan_limit',
      message: `Your plan allows ${e.limit} ${e.key === 'socialAccounts' ? 'connected accounts' : e.key === 'teamMembers' ? 'active team members' : e.key === 'contentPerMonth' ? 'content items this month' : 'AI generations this month'} (${e.plan} plan). Upgrade to raise the limit.`,
      limit: e.limit,
      used: e.used,
      plan: e.plan,
      upgradeTo: e.plan === 'starter' ? 'growth' : 'pro',
    },
  }
}
