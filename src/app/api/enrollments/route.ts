import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, num, str } from '@/server/guard'
import { mapEnrollment } from '@/server/serialize'

/** POST /api/enrollments — enroll a customer in a follow-up sequence (automations.manage). */
export async function POST(req: Request) {
  const g = await guard(req, 'automations.manage')
  if ('response' in g) return g.response
  const b = await readJson(req)
  const sequence = await db.followUpSequence.findFirst({ where: { id: str(b.sequenceId), workspaceId: g.ctx.workspaceId } })
  const customer = await db.customer.findFirst({ where: { id: str(b.customerId), workspaceId: g.ctx.workspaceId } })
  if (!sequence || !customer) return fail(400, 'unknown_sequence_or_customer')

  const e = await db.followUpEnrollment.create({ data: {
    id: `enr-${Math.random().toString(36).slice(2, 10)}`, workspaceId: g.ctx.workspaceId,
    sequenceId: sequence.id, customerId: customer.id, step: num(b.step, 0),
    nextActionAt: b.nextActionAt ? new Date(String(b.nextActionAt)) : new Date(Date.now() + sequence.delayHours * 3600_000),
    status: str(b.status, 'waiting'),
  } })
  return ok({ enrollment: mapEnrollment(e) })
}
