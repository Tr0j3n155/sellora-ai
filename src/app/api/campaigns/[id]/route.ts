import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit, num, str } from '@/server/guard'
import { mapCampaign } from '@/server/serialize'

/** PATCH /api/campaigns/[id] — edit; budget changes need ads.budget; launch needs ads.publish. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.adCampaign.findUnique({ where: { id }, include: { adSets: true, creatives: true } })
  if (!existing) return fail(404, 'not_found')
  const b = await readJson(req)

  const budgetChange = b.dailyBudget !== undefined && num(b.dailyBudget, -1) !== existing.dailyBudget
  const launch = b.status === 'active' && existing.status !== 'active'
  const perm = budgetChange ? 'ads.budget' : launch ? 'ads.publish' : 'ads.update'
  const g = await guard(req, perm, existing.workspaceId)
  if ('response' in g) return g.response

  const data: Record<string, unknown> = {}
  if (typeof b.name === 'string') data.name = b.name
  if (typeof b.objective === 'string') data.objective = b.objective
  if (typeof b.status === 'string') data.status = b.status
  if (b.audience !== undefined) data.audience = b.audience
  if (typeof b.dailyBudget === 'number') data.dailyBudget = Math.max(0, b.dailyBudget)
  if (b.startDate !== undefined) data.startDate = b.startDate ? new Date(String(b.startDate)) : null
  if (b.assigneeId !== undefined) {
    data.assigneeId = b.assigneeId
    if (b.assigneeId) { data.assignedBy = g.ctx.user.id; data.assignedAt = new Date() }
    else { data.assignedBy = null; data.assignedAt = null }
  }
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')

  const c = await db.adCampaign.update({ where: { id }, data, include: { adSets: true, creatives: true } })
  if (budgetChange) {
    await writeAudit({ workspaceId: existing.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'ads', action: 'Campaign budget change', resource: existing.name, detail: `Daily budget: ${existing.dailyBudget} → ${data.dailyBudget}`, req })
  }
  if (launch) {
    await writeAudit({ workspaceId: existing.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'ads', action: 'Campaign launched', resource: c.name, req })
  }
  return ok({ campaign: mapCampaign(c) })
}
