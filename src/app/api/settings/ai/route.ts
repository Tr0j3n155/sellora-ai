import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapAiConfig } from '@/server/serialize'

/** PATCH /api/settings/ai — AI employee configuration (ai.configure). */
export async function PATCH(req: Request) {
  const g = await guard(req, 'ai.configure')
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId
  const b = await readJson(req)
  const data: Record<string, unknown> = {}
  if (typeof b.autonomy === 'string' && ['suggest', 'approve_first', 'auto_pilot'].includes(b.autonomy)) data.autonomy = b.autonomy
  if (typeof b.creativity === 'number') data.creativity = Math.max(0, Math.min(100, b.creativity))
  for (const f of ['approvalPublish', 'approvalBulkMessages', 'approvalAds', 'approvalDiscounts', 'approvalSensitive']) {
    if (typeof b[f] === 'boolean') data[f] = b[f]
  }
  if (typeof b.workingHours === 'string') data.workingHours = b.workingHours
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')

  const existing = await db.aiWorkspaceConfig.findUnique({ where: { workspaceId: wsId } })
  const c = existing
    ? await db.aiWorkspaceConfig.update({ where: { workspaceId: wsId }, data })
    : await db.aiWorkspaceConfig.create({ data: { workspaceId: wsId, ...data } })
  await writeAudit({ workspaceId: wsId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'ai', action: 'Updated AI configuration', resource: 'AI employee', detail: Object.keys(data).join(', '), req })
  return ok({ aiConfig: mapAiConfig(c) })
}
