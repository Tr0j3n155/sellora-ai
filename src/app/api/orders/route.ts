import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapOrder } from '@/server/serialize'

/** POST /api/orders — create an order; server computes totals from catalog and reserves stock (orders.create). */
export async function POST(req: Request) {
  const g = await guard(req, 'orders.create')
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId
  const b = await readJson(req)

  const customerId = String(b.customerId ?? '')
  const customer = await db.customer.findFirst({ where: { id: customerId, workspaceId: wsId } })
  if (!customer) return fail(400, 'unknown_customer')

  const rawItems = Array.isArray(b.items) ? b.items.slice(0, 30) : []
  if (rawItems.length === 0) return fail(400, 'order_needs_items')

  // authoritative pricing from catalog + variant deltas
  const items: { productId: string; variantId?: string; qty: number; price: number }[] = []
  for (const raw of rawItems) {
    const it = raw as Record<string, unknown>
    const product = await db.product.findFirst({ where: { id: String(it.productId ?? ''), workspaceId: wsId } })
    if (!product) continue
    let price = product.price
    let variantId: string | undefined
    if (it.variantId) {
      const v = await db.productVariant.findFirst({ where: { id: String(it.variantId), workspaceId: wsId } })
      if (v) { variantId = v.id; price += v.priceDelta }
    }
    items.push({ productId: product.id, variantId, qty: Math.max(1, Math.floor(Number(it.qty) || 1)), price })
  }
  if (items.length === 0) return fail(400, 'no_valid_items')

  const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0)
  const discount = Math.max(0, Math.min(subtotal, Number(b.discount) || 0))
  const shipping = Math.max(0, Number(b.shipping) || 0)
  const total = Math.max(0, subtotal - discount + shipping)

  const today = new Date().toISOString().slice(0, 10)
  const id = `o-${Math.random().toString(36).slice(2, 10)}`
  const order = await db.order.create({ data: {
    id, workspaceId: wsId, customerId, subtotal, discount, shipping, total,
    status: typeof b.status === 'string' ? b.status : 'pending',
    paymentMethod: b.paymentMethod != null ? String(b.paymentMethod) : null,
    shippingAddress: b.shippingAddress != null ? String(b.shippingAddress) : null,
    channel: String(b.channel ?? 'direct'), date: new Date(),
    items: { create: items.map((i, idx) => ({ id: `${id}-it${idx}`, productId: i.productId, variantId: i.variantId ?? null, qty: i.qty, price: i.price })) },
  }, include: { items: true } })

  // reserve inventory: prefer exact variant records, then product-level
  for (const i of items) {
    const rec = await db.inventoryRecord.findFirst({
      where: { workspaceId: wsId, productId: i.productId, ...(i.variantId ? { variantId: i.variantId } : {}) },
      orderBy: { available: 'desc' },
    })
    if (rec) {
      await db.inventoryRecord.update({ where: { id: rec.id }, data: {
        reserved: rec.reserved + i.qty,
        available: Math.max(0, rec.available - i.qty),
        updatedAt: new Date(),
      } })
    }
    await db.product.update({ where: { id: i.productId }, data: { inventory: { decrement: i.qty } } }).catch(() => {})
  }

  // customer stage nudges to negotiating on a paid order & timeline event
  await db.timelineEvent.create({ data: {
    id: `tl-${Math.random().toString(36).slice(2, 10)}`, workspaceId: wsId, customerId,
    kind: 'order', text: `Order placed — AED ${Math.round(total)} (${items.length} item${items.length > 1 ? 's' : ''})`,
  } })

  await db.notification.create({ data: {
    id: `ntf-${Math.random().toString(36).slice(2, 10)}`, workspaceId: wsId, kind: 'new_order',
    title: 'New order', body: `${customer.name} — AED ${Math.round(total)} via ${order.channel}`, view: 'orders',
  } })

  // today's metrics: +1 order, +revenue
  await db.metricDay.upsert({
    where: { workspaceId_date: { workspaceId: wsId, date: today } },
    create: { id: `${wsId}-${today}`, workspaceId: wsId, date: today, orders: 1, revenue: total },
    update: { orders: { increment: 1 }, revenue: { increment: total } },
  })

  await writeAudit({ workspaceId: wsId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'orders', action: 'Created order', resource: `Order ${id}`, req })
  const full = await db.order.findUnique({ where: { id }, include: { items: true } })
  return ok({ order: full ? mapOrder(full) : mapOrder(order) })
}
