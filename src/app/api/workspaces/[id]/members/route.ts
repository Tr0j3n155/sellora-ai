import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { assertWithinLimit, EntitlementError, entitlementFail } from '@/server/entitlements'
import { resolveRoleFor } from '@/server/guard'

const DAY = 24 * 60 * 60 * 1000

/** POST /api/workspaces/[id]/members — invite a member (members.invite). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, 'members.invite', id)
  if ('response' in g) return g.response
  const body = await readJson(req)
  const email = String(body.email ?? '').trim().toLowerCase()
  const name = String(body.name ?? '').trim() || email.split('@')[0].replace(/[._]/g, ' ')
  const roleId = String(body.roleId ?? 'sales_agent')

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'Enter a valid email address.')
  try {
    await assertWithinLimit(id, 'teamMembers', 1)
  } catch (e) {
    if (e instanceof EntitlementError) { const f = entitlementFail(e); return fail(f.status, f.body.message as string, f.body) }
    throw e
  }
  const role = await resolveRoleFor(id, roleId)
  if (!role) return fail(400, 'unknown_role')

  const [pendingInv, ws] = await Promise.all([
    db.invitation.findFirst({ where: { workspaceId: id, email, status: 'pending' } }),
    db.workspace.findUnique({ where: { id } }),
  ])
  if (pendingInv) return fail(409, 'A pending invitation for this email already exists.', { code: 'pending_exists' })
  if (ws) {
    const memberUser = await db.user.findUnique({ where: { email } })
    if (memberUser) {
      const existing = await db.membership.findFirst({ where: { workspaceId: id, userId: memberUser.id } })
      if (existing) return fail(409, 'This person is already a member of the workspace.', { code: 'already_member' })
    }
  }

  const inv = await db.invitation.create({ data: {
    id: `inv-${Math.random().toString(36).slice(2, 10)}`, workspaceId: id, email, name, roleId,
    status: 'pending', invitedById: g.ctx.user.id,
    invitedAt: new Date(), expiresAt: new Date(Date.now() + 7 * DAY),
    token: `invite-${Math.random().toString(36).slice(2, 9)}`,
  } })
  await writeAudit({ workspaceId: id, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'members', action: 'Invited member', resource: email, detail: `Role: ${role.name}`, req })
  return ok({ invitation: { id: inv.id, workspaceId: inv.workspaceId, email: inv.email, name: inv.name, roleId: inv.roleId, status: inv.status, invitedBy: inv.invitedById, invitedAt: inv.invitedAt.toISOString(), expiresAt: inv.expiresAt.toISOString(), token: inv.token } })
}
