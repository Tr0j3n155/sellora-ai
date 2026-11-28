import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'

const FIELDS = ['name', 'businessName', 'industry', 'country', 'currency', 'timezone', 'website', 'description', 'brandColor'] as const

/** PATCH /api/workspaces/[id] — update settings (workspace.update). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, 'workspace.update', id)
  if ('response' in g) return g.response
  const patch = await readJson(req)
  const data: Record<string, unknown> = {}
  for (const f of FIELDS) if (typeof patch[f] === 'string') data[f] = patch[f]
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')
  const ws = await db.workspace.update({ where: { id }, data })
  await writeAudit({ workspaceId: id, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'workspace', action: 'Workspace updated', resource: (data.name as string) ?? ws.name, detail: Object.keys(data).join(', '), req })
  return ok({ ok: true, workspace: { id: ws.id, name: ws.name, businessName: ws.businessName, industry: ws.industry, country: ws.country, currency: ws.currency, timezone: ws.timezone, website: ws.website, description: ws.description, brandColor: ws.brandColor } })
}

/** DELETE /api/workspaces/[id] — owner only (workspace.delete). Cascades everything. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, 'workspace.delete', id)
  if ('response' in g) return g.response
  const ws = await db.workspace.findUnique({ where: { id } })
  if (!ws) return fail(404, 'not_found')
  if (ws.ownerId !== g.ctx.user.id) return fail(403, 'Only the workspace owner can delete this workspace.')
  await writeAudit({ workspaceId: id, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'workspace', action: 'Workspace deleted', resource: ws.name, req })
  const nextWs = await db.workspace.findFirst({ where: { memberships: { some: { userId: g.ctx.user.id, status: 'active' } }, id: { not: id } } })
  await db.workspace.delete({ where: { id } })
  return NextResponse.json({ ok: true, nextWorkspaceId: nextWs?.id ?? null })
}
