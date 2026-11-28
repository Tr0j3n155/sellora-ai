import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapCustomer, mapTimeline } from '@/server/serialize'

const PIPELINE = ['new', 'contacted', 'qualified', 'interested', 'negotiating', 'won', 'lost']

/** PATCH /api/customers/[id] — edit fields, notes, tags, stage (customers.update / leads.update), assignment. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.customer.findUnique({ where: { id } })
  if (!existing) return fail(404, 'not_found')

  const b = await readJson(req)
  // stage moves are leads.update; everything else customers.update
  const isStageMove = typeof b.stage === 'string' && b.stage !== existing.stage
  const g = await guard(req, isStageMove ? 'leads.update' : 'customers.update', existing.workspaceId)
  if ('response' in g) return g.response

  const data: Record<string, unknown> = {}
  if (typeof b.name === 'string') data.name = b.name
  if (typeof b.phone === 'string' || b.phone === null) data.phone = b.phone
  if (typeof b.email === 'string' || b.email === null) data.email = b.email
  if (typeof b.notes === 'string') data.notes = b.notes
  if (Array.isArray(b.tags)) data.tags = b.tags
  if (Array.isArray(b.socials)) data.socials = b.socials
  if (typeof b.company === 'string' || b.company === null) data.company = b.company
  if (typeof b.location === 'string' || b.location === null) data.location = b.location
  if (typeof b.leadScore === 'number') data.leadScore = Math.round(b.leadScore)
  if (typeof b.intent === 'string' && ['high', 'medium', 'low'].includes(b.intent)) data.intent = b.intent
  if (isStageMove) {
    if (!PIPELINE.includes(String(b.stage))) return fail(400, 'unknown_stage')
    data.stage = b.stage
  }
  // assignment: conversations.assign for conversations, customers.update covers customers
  if (b.assigneeId !== undefined) {
    data.assigneeId = b.assigneeId
    if (b.assigneeId) { data.assignedBy = g.ctx.user.id; data.assignedAt = new Date() }
    else { data.assignedBy = null; data.assignedAt = null }
  }
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')

  const c = await db.customer.update({ where: { id }, data, include: { timeline: { orderBy: { at: 'asc' } } } })

  if (isStageMove) {
    await writeAudit({ workspaceId: existing.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'workspace', action: 'Lead moved', resource: c.name, detail: `New stage: ${b.stage}`, req })
    // timeline event for a meaningful stage transition
    if (['qualified', 'won', 'lost'].includes(String(b.stage))) {
      await db.timelineEvent.create({ data: {
        id: `tl-${Math.random().toString(36).slice(2, 10)}`, workspaceId: existing.workspaceId,
        customerId: id, kind: b.stage === 'won' ? 'order' : 'lead_added',
        text: b.stage === 'won' ? 'Marked as won — deal closed 🎉' : `Pipeline stage changed to ${b.stage}`,
      } })
    }
  }
  if (b.assigneeId !== undefined) {
    await writeAudit({ workspaceId: existing.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'members', action: 'Resource assigned', resource: `customer ${c.name}`, detail: b.assigneeId ? `Assigned to: ${b.assigneeId}` : 'Unassigned', req })
  }

  return ok({ customer: mapCustomer(c) })
}
