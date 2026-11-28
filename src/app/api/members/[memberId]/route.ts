import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit, resolveRoleFor } from '@/server/guard'

/** PATCH /api/members/[memberId] — change role/status/assignedOnly (members.update). */
export async function PATCH(req: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const { memberId } = await params
  const body = await readJson(req)
  const member = await db.membership.findUnique({ where: { id: memberId } })
  if (!member) return fail(404, 'not_found')

  const perm = 'members.update'
  const g = await guard(req, perm, member.workspaceId)
  if ('response' in g) return g.response

  if (member.roleId === 'owner') return fail(403, 'The workspace owner cannot be changed here.', { code: 'owner_immutable' })

  const patch: Record<string, unknown> = {}
  if (typeof body.roleId === 'string') patch.roleId = body.roleId
  if (body.status === 'active' || body.status === 'suspended') patch.status = body.status
  if (typeof body.assignedOnly === 'boolean') patch.assignedOnly = body.assignedOnly
  if (Object.keys(patch).length === 0) return fail(400, 'nothing_to_update')

  if (typeof patch.roleId === 'string') {
    const role = await resolveRoleFor(member.workspaceId, patch.roleId)
    if (!role) return fail(400, 'unknown_role')
  }

  const targetUser = await db.user.findUnique({ where: { id: member.userId } })
  await db.membership.update({ where: { id: memberId }, data: patch })

  const updated = await db.membership.findUnique({ where: { id: memberId } })
  if (typeof patch.roleId === 'string' && patch.roleId !== member.roleId) {
    const newRole = await resolveRoleFor(member.workspaceId, patch.roleId!)
    await writeAudit({ workspaceId: member.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'roles', action: 'Changed member role', resource: targetUser?.name ?? memberId, detail: `→ ${newRole?.name ?? patch.roleId}`, req })
  }
  if (patch.status) {
    await writeAudit({ workspaceId: member.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'members', action: patch.status === 'suspended' ? 'Member suspended' : 'Member reactivated', resource: targetUser?.name ?? memberId, req })
  }
  if (typeof patch.assignedOnly === 'boolean') {
    await writeAudit({ workspaceId: member.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'members', action: patch.assignedOnly ? 'Restricted member to assigned resources' : 'Removed assigned-only restriction', resource: targetUser?.name ?? memberId, req })
  }
  return ok({ member: updated ? { id: updated.id, userId: updated.userId, workspaceId: updated.workspaceId, roleId: updated.roleId, status: updated.status, assignedOnly: updated.assignedOnly, joinedAt: updated.joinedAt.toISOString(), lastActiveAt: updated.lastActiveAt.toISOString() } : null })
}

/** DELETE /api/members/[memberId] — remove member (members.remove). */
export async function DELETE(req: Request, { params }: { params: Promise<{ memberId: string }> }) {
  const { memberId } = await params
  const member = await db.membership.findUnique({ where: { id: memberId } })
  if (!member) return fail(404, 'not_found')
  const g = await guard(req, 'members.remove', member.workspaceId)
  if ('response' in g) return g.response
  if (member.roleId === 'owner') return fail(403, 'The workspace owner cannot be removed.', { code: 'owner_immutable' })
  const targetUser = await db.user.findUnique({ where: { id: member.userId } })
  await db.membership.delete({ where: { id: memberId } })
  await writeAudit({ workspaceId: member.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'members', action: 'Member removed', resource: targetUser?.name ?? memberId, req })
  return ok({ ok: true })
}
