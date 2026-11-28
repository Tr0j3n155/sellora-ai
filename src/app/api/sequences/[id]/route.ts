import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson } from '@/server/guard'
import { mapSequence, mapEnrollment } from '@/server/serialize'

/** PATCH /api/sequences/[id] — toggle/update (automations.manage). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.followUpSequence.findUnique({ where: { id } })
  if (!existing) return fail(404, 'not_found')
  const g = await guard(req, 'automations.manage', existing.workspaceId)
  if ('response' in g) return g.response
  const b = await readJson(req)
  const data: Record<string, unknown> = {}
  if (typeof b.active === 'boolean') data.active = b.active
  if (typeof b.name === 'string') data.name = b.name
  if (typeof b.trigger === 'string') data.trigger = b.trigger
  if (typeof b.delayHours === 'number') data.delayHours = Math.max(0, Math.floor(b.delayHours))
  if (typeof b.message === 'string') data.message = b.message
  if (typeof b.maxFollowUps === 'number') data.maxFollowUps = Math.max(0, Math.floor(b.maxFollowUps))
  if (Array.isArray(b.conditions)) data.conditions = b.conditions
  if (Array.isArray(b.stopConditions)) data.stopConditions = b.stopConditions
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')
  const s = await db.followUpSequence.update({ where: { id }, data })
  return ok({ sequence: mapSequence(s) })
}
