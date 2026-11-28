import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/server/auth'
import { resolveRoleFor } from '@/server/guard'
import { mapUser, mapDirectoryUser, mapSession, mapLoginEvent, mapWorkspace, mapMember, mapInvitation, mapAudit, mapSubscription, mapApiKey } from '@/server/serialize'
import type { Role } from '@/lib/aim/saas-types'

/**
 * GET /api/auth/me — full client hydration for the signed-in user.
 * Returns identity + the org graph of every workspace the user belongs to,
 * filtered by what their role in each workspace may see.
 */
export async function GET(req: Request) {
  const sessionUser = await getSessionUser(req)
  if (!sessionUser) return NextResponse.json({ authenticated: false }, { status: 200 })

  const userRow = await db.user.findUnique({ where: { id: sessionUser.id } })
  if (!userRow) return NextResponse.json({ authenticated: false })

  const memberships = await db.membership.findMany({ where: { userId: sessionUser.id }, orderBy: { joinedAt: 'asc' } })
  const activeWsIds = memberships.filter(m => m.status === 'active').map(m => m.workspaceId)
  const allWsIds = memberships.map(m => m.workspaceId)

  const [workspaces, roleRows, allMembers, subs, mySessions, myLogins] = await Promise.all([
    db.workspace.findMany({ where: { id: { in: allWsIds } } }),
    db.role.findMany({ where: { workspaceId: { in: allWsIds } } }),
    db.membership.findMany({ where: { workspaceId: { in: allWsIds } } }),
    db.subscription.findMany({ where: { workspaceId: { in: allWsIds } } }),
    db.session.findMany({ where: { userId: sessionUser.id, revoked: false }, orderBy: { lastActiveAt: 'desc' } }),
    db.loginEvent.findMany({ where: { userId: sessionUser.id }, orderBy: { time: 'desc' }, take: 30 }),
  ])

  const customRolesByWs = new Map<string, Role[]>()
  for (const r of roleRows) {
    const list = customRolesByWs.get(r.workspaceId) ?? []
    list.push({ id: r.id, name: r.name, description: r.description, permissions: (r.permissions ?? []) as string[], preset: false, system: r.system })
    customRolesByWs.set(r.workspaceId, list)
  }

  // directory: every user sharing a workspace with me (no secrets)
  const directoryIds = [...new Set(allMembers.map(m => m.userId))]
  const directory = await db.user.findMany({ where: { id: { in: directoryIds } }, select: { id: true, name: true, email: true, avatarColor: true, jobTitle: true } })

  // per-workspace visibility by role permission
  const invitations: ReturnType<typeof mapInvitation>[] = []
  const apiKeys: ReturnType<typeof mapApiKey>[] = []
  const audit: ReturnType<typeof mapAudit>[] = []
  for (const wsId of allWsIds) {
    const membership = memberships.find(m => m.workspaceId === wsId)
    if (!membership) continue
    const role = await resolveRoleFor(wsId, membership.roleId)
    if (!role) continue
    if (role.permissions.includes('members.view') || role.permissions.includes('members.invite')) {
      const rows = await db.invitation.findMany({ where: { workspaceId: wsId }, orderBy: { invitedAt: 'desc' } })
      invitations.push(...rows.map(mapInvitation))
    }
    if (role.permissions.includes('api_keys.view')) {
      const rows = await db.apiKey.findMany({ where: { workspaceId: wsId }, orderBy: { createdAt: 'desc' } })
      apiKeys.push(...rows.map(mapApiKey))
    }
    if (role.permissions.includes('audit.view')) {
      const rows = await db.auditEvent.findMany({ where: { workspaceId: wsId }, orderBy: { timestamp: 'desc' }, take: 300 })
      audit.push(...rows.map(mapAudit))
    }
  }

  // expired invitations flip lazily on the way out
  const now = Date.now()
  for (const inv of invitations) {
    if (inv.status === 'pending' && new Date(inv.expiresAt).getTime() < now) inv.status = 'expired'
  }

  // the session remembers the workspace the user was last working in
  const lastActiveWs = await db.session.findUnique({ where: { id: sessionUser.sessionId }, select: { activeWorkspaceId: true } })
  const rememberedWs = lastActiveWs?.activeWorkspaceId && activeWsIds.includes(lastActiveWs.activeWorkspaceId) ? lastActiveWs.activeWorkspaceId : null

  return NextResponse.json({
    authenticated: true,
    user: mapUser(userRow),
    workspaces: workspaces.map(w => mapWorkspace(w, customRolesByWs.get(w.id) ?? [])),
    members: allMembers.map(mapMember),
    directory: directory.map(mapDirectoryUser),
    subscriptions: subs.map(mapSubscription),
    invitations, apiKeys, audit,
    sessions: mySessions.map(s => mapSession(s, sessionUser.sessionId)),
    loginHistory: myLogins.map(mapLoginEvent),
    currentWorkspaceId: rememberedWs ?? activeWsIds[0] ?? null,
  })
}
