import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'

/** PATCH /api/roles/[roleId] — edit a custom role (roles.update). */
export async function PATCH(req: Request, { params }: { params: Promise<{ roleId: string }> }) {
  const { roleId } = await params
  const role = await db.role.findUnique({ where: { id: roleId } })
  if (!role) return fail(404, 'not_found')
  const g = await guard(req, 'roles.update', role.workspaceId)
  if ('response' in g) return g.response
  const body = await readJson(req)
  const name = String(body.name ?? role.name).trim()
  const description = String(body.description ?? role.description)
  const permissions = Array.isArray(body.permissions) ? body.permissions.filter((p: unknown) => typeof p === 'string') : (role.permissions as string[])
  if (permissions.length === 0) return fail(400, 'Select at least one permission.')
  await db.role.update({ where: { id: roleId }, data: { name, description, permissions } })
  await writeAudit({ workspaceId: role.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'roles', action: 'Updated custom role', resource: name, detail: `${permissions.length} permissions granted`, req })
  return ok({ role: { id: roleId, name, description, permissions, preset: false, system: false } })
}

/** DELETE /api/roles/[roleId] — delete an unused custom role (roles.delete). */
export async function DELETE(req: Request, { params }: { params: Promise<{ roleId: string }> }) {
  const { roleId } = await params
  const role = await db.role.findUnique({ where: { id: roleId } })
  if (!role) return fail(404, 'not_found')
  const g = await guard(req, 'roles.delete', role.workspaceId)
  if ('response' in g) return g.response
  const inUse = await db.membership.count({ where: { workspaceId: role.workspaceId, roleId } })
  if (inUse > 0) return fail(409, 'This role is assigned to members and cannot be deleted.', { code: 'in_use' })
  await db.role.delete({ where: { id: roleId } })
  await writeAudit({ workspaceId: role.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'roles', action: 'Deleted custom role', resource: role.name, req })
  return ok({ ok: true })
}
