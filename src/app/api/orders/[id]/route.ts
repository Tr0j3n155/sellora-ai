import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapOrder } from '@/server/serialize'

const STATUSES = ['draft', 'pending', 'confirmed', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']

/** PATCH /api/orders/[id] {status} — orders.update (orders.cancel for cancelling). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.order.findUnique({ where: { id } })
  if (!existing) return fail(404, 'not_found')
  const b = await readJson(req)
  const status = String(b.status ?? '')
  if (!STATUSES.includes(status)) return fail(400, 'unknown_status')

  const perm = status === 'cancelled' ? 'orders.cancel' : 'orders.update'
  const g = await guard(req, perm, existing.workspaceId)
  if ('response' in g) return g.response

  const updated = await db.order.update({ where: { id }, data: { status }, include: { items: true } })
  await writeAudit({ workspaceId: existing.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'orders', action: `Order ${status}`, resource: `Order ${id}`, req })

  // timeline event on delivery
  if (status === 'delivered') {
    await db.timelineEvent.create({ data: {
      id: `tl-${Math.random().toString(36).slice(2, 10)}`, workspaceId: existing.workspaceId,
      customerId: existing.customerId, kind: 'delivery', text: `Order ${id} delivered`,
    } })
  }
  return ok({ order: mapOrder(updated) })
}
