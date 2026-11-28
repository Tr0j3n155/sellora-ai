import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/server/auth'
import { guard, ok, fail, readJson, writeAudit, customRolesOf } from '@/server/guard'
import type { Role } from '@/lib/aim/saas-types'
import { mapWorkspace, mapMember } from '@/server/serialize'
import { uid } from '@/lib/aim/engine'
import { ADAPTERS } from '@/server/social/registry'
import { canPublishPosts, canMessage, canComments } from '@/server/social/capabilities'

const DAY = 24 * 60 * 60 * 1000

/** GET — workspaces I belong to. */
export async function GET(req: Request) {
  const g = await guard(req, 'workspace.view')
  if ('response' in g) return g.response
  const memberships = await db.membership.findMany({ where: { userId: g.ctx.user.id, status: 'active' } })
  const workspaces = await db.workspace.findMany({ where: { id: { in: memberships.map(m => m.workspaceId) } } })
  const roleRows = await db.role.findMany({ where: { workspaceId: { in: workspaces.map(w => w.id) } } })
  const rolesByWs = new Map<string, Role[]>()
  for (const r of roleRows) {
    const list = rolesByWs.get(r.workspaceId) ?? []
    list.push({ id: r.id, name: r.name, description: r.description, permissions: (r.permissions ?? []) as string[], preset: false, system: r.system })
    rolesByWs.set(r.workspaceId, list)
  }
  return ok({ workspaces: workspaces.map(w => mapWorkspace(w, rolesByWs.get(w.id) ?? [])) })
}

/**
 * POST — create a workspace (owner = me) with optional onboarding payload:
 * products[], profile{}, aiConfig{}, socials[], invites[] — all in one server transaction.
 */
export async function POST(req: Request) {
  const me = await getSessionUser(req)
  if (!me) return fail(401, 'authentication_required')
  const body = await readJson(req)

  const name = String(body.name ?? '').trim() || `${me.name.split(' ')[0]} Store`
  const businessName = String(body.businessName ?? '').trim() || name
  const wsId = uid('ws')

  const products = Array.isArray(body.products) ? body.products.slice(0, 50) : []
  const invites = Array.isArray(body.invites) ? body.invites.slice(0, 20) : []
  const profile = (body.profile ?? {}) as Record<string, unknown>
  const aiConfig = (body.aiConfig ?? {}) as Record<string, unknown>
  const palette: [string, string] = ['#7C3AED', '#3B0764']

  const ws = await db.workspace.create({ data: {
    id: wsId, name, businessName,
    industry: String(body.industry ?? ''), country: String(body.country ?? ''),
    currency: String(body.currency ?? 'AED'), timezone: String(body.timezone ?? 'Asia/Dubai'),
    website: String(body.website ?? ''), description: String(body.description ?? ''),
    brandColor: '#8b5cf6', ownerId: me.id,
  } })

  await db.membership.create({ data: { id: uid('mem'), userId: me.id, workspaceId: wsId, roleId: 'owner', status: 'active' } })
  await db.subscription.create({ data: {
    workspaceId: wsId, plan: 'starter', status: 'trialing',
    currency: String(body.currency ?? 'AED') || 'AED',
    renewalDate: new Date(Date.now() + 14 * DAY), usage: { aiActions: 0, messages: 0, posts: 0 }, invoices: [],
  } })
  await db.businessProfile.create({ data: {
    workspaceId: wsId, name: businessName, description: String(body.description ?? ''),
    industry: String(body.industry ?? ''), targetAudience: String(profile.targetAudience ?? ''),
    location: String(body.country ?? ''), brandVoice: String(profile.brandVoice ?? ''),
    brandColors: [ws.brandColor, '#f0f0f0'], website: String(body.website ?? ''), email: '', phone: '',
    goals: Array.isArray(profile.goals) ? profile.goals : [],
  } })
  await db.aiWorkspaceConfig.create({ data: {
    workspaceId: wsId, autonomy: ['suggest', 'approve_first', 'auto_pilot'].includes(String(aiConfig.autonomy)) ? String(aiConfig.autonomy) : 'approve_first',
    creativity: 70, approvalPublish: true, approvalBulkMessages: true, approvalAds: true,
    approvalDiscounts: true, approvalSensitive: true, workingHours: '09:00 – 18:00',
  } })

  for (const [i, p] of products.entries()) {
    const prod = p as Record<string, unknown>
    const pname = String(prod.name ?? '').trim()
    if (!pname) continue
    await db.product.create({ data: {
      id: uid('p'), workspaceId: wsId, name: pname, category: String(prod.category ?? 'General'),
      description: `${pname} — added during onboarding.`, price: Number(prod.price) || 100,
      palette, motif: '✦', features: [], benefits: [], inventory: 25, productUrl: '', purchaseUrl: '',
      shipping: 'Standard shipping 2–5 days', returns: '14-day returns', faqs: [], objections: [], salesArguments: [],
    } })
    void i
  }

  for (const inv of invites) {
    const i = inv as Record<string, unknown>
    const email = String(i.email ?? '').trim().toLowerCase()
    if (!email) continue
    await db.invitation.create({ data: {
      id: uid('inv'), workspaceId: wsId, email, name: String(i.name ?? email.split('@')[0]),
      roleId: 'sales_agent', status: 'pending', invitedById: me.id,
      expiresAt: new Date(Date.now() + 7 * DAY), token: `invite-${Math.random().toString(36).slice(2, 9)}`,
    } })
  }

  // Onboarding platform selection → honest sandbox accounts (capability-derived
  // permissions; the user can upgrade each one to live OAuth later).
  const socials = Array.isArray(body.socials) ? body.socials.slice(0, 12).map(String) : []
  for (const platform of socials) {
    const adapter = ADAPTERS[platform]
    if (!adapter) continue
    const permissions: string[] = ['Account identity']
    if (canPublishPosts(platform)) permissions.push('Publish content')
    if (canComments(platform)) permissions.push('Read & reply comments')
    if (canMessage(platform)) permissions.push('Send & receive messages')
    if (adapter.capability.insights.supported) permissions.push('Read insights')
    await db.socialAccount.create({ data: {
      id: uid('int'), workspaceId: wsId, platform,
      externalId: uid('sbx'),
      accountName: `${name} · ${platform}`,
      handle: `@${platform}_sandbox`,
      status: 'connected', permissions,
      connectionMode: 'sandbox', adapter: `${platform}-official`,
      connectedAt: new Date(), lastSync: new Date(),
      healthStatus: 'healthy', healthDetail: '[sandbox] connected during onboarding — upgrade to live OAuth from Integrations',
    } })
  }

  await db.aiActivity.create({ data: {
    id: uid('act'), workspaceId: wsId, kind: 'system',
    text: `Workspace "${name}" created — empty product catalog, customer database and integrations ready.`,
    view: 'settings',
  } })
  await writeAudit({ workspaceId: wsId, actorId: me.id, actorName: me.name, category: 'workspace', action: 'Workspace created', resource: name, detail: `Industry: ${ws.industry} · ${ws.country}`, req })

  const roles = await customRolesOf([wsId])
  const member = await db.membership.findFirst({ where: { userId: me.id, workspaceId: wsId } })
  return ok({
    workspace: mapWorkspace(ws, roles),
    member: member ? mapMember(member) : null,
  })
}
