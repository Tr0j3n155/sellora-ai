import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'

/** POST /api/workspaces/[id]/roles — create a custom role (roles.create). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, 'roles.create', id)
  if ('response' in g) return g.response
  const body = await readJson(req)
  const name = String(body.name ?? '').trim()
  const description = String(body.description ?? '')
  const permissions = Array.isArray(body.permissions) ? body.permissions.filter((p: unknown) => typeof p === 'string') : []
  if (name.length < 2) return fail(400, 'Give the role a name.')
  if (permissions.length === 0) return fail(400, 'Select at least one permission.')

  const role = await db.role.create({ data: {
    id: `role-${Math.random().toString(36).slice(2, 10)}`, workspaceId: id, name, description,
    permissions, preset: false, system: false,
  } })
  await writeAudit({ workspaceId: id, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'roles', action: 'Created custom role', resource: name, detail: `${permissions.length} permissions granted`, req })
  return ok({ role: { id: role.id, name: role.name, description: role.description, permissions, preset: false, system: false } })
}
