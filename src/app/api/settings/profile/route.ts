import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapProfile, mapAiConfig } from '@/server/serialize'

/** PATCH /api/settings/profile — business profile (workspace.update). */
export async function PATCH(req: Request) {
  const g = await guard(req, 'workspace.update')
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId
  const b = await readJson(req)
  const data: Record<string, unknown> = {}
  for (const f of ['name', 'description', 'industry', 'targetAudience', 'location', 'brandVoice', 'website', 'email', 'phone']) {
    if (typeof b[f] === 'string') data[f] = b[f]
  }
  if (Array.isArray(b.brandColors)) data.brandColors = b.brandColors
  if (Array.isArray(b.goals)) data.goals = b.goals
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')

  const existing = await db.businessProfile.findUnique({ where: { workspaceId: wsId } })
  const p = existing
    ? await db.businessProfile.update({ where: { workspaceId: wsId }, data })
    : await db.businessProfile.create({ data: { ...(data as import('@prisma/client').Prisma.BusinessProfileUncheckedCreateInput), workspaceId: wsId, name: String(data.name ?? 'My business') } })
  await writeAudit({ workspaceId: wsId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'workspace', action: 'Updated business profile', resource: String(data.name ?? existing?.name ?? wsId), detail: Object.keys(data).join(', '), req })
  return ok({ profile: mapProfile(p) })
}
