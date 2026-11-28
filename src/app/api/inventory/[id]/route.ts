import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit, num } from '@/server/guard'
import { mapInventory } from '@/server/serialize'

/** PATCH /api/inventory/[id] {delta?|available?|threshold?} — inventory.update. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const rec = await db.inventoryRecord.findUnique({ where: { id } })
  if (!rec) return fail(404, 'not_found')
  const g = await guard(req, 'inventory.update', rec.workspaceId)
  if ('response' in g) return g.response

  const b = await readJson(req)
  const data: Record<string, unknown> = { updatedAt: new Date() }
  let auditDetail = ''
  if (typeof b.delta === 'number') {
    data.available = Math.max(0, rec.available + b.delta)
    auditDetail = `${b.delta >= 0 ? '+' : ''}${b.delta} units → ${data.available}`
  } else if (typeof b.available === 'number') {
    data.available = Math.max(0, Math.floor(b.available))
    auditDetail = `set to ${data.available}`
  }
  if (typeof b.threshold === 'number') {
    data.lowStockThreshold = Math.max(0, Math.floor(num(b.threshold)))
    auditDetail += (auditDetail ? ' · ' : '') + `threshold ${data.lowStockThreshold}`
  }
  if (auditDetail === '') return fail(400, 'nothing_to_update')

  const updated = await db.inventoryRecord.update({ where: { id }, data })
  await writeAudit({ workspaceId: rec.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'inventory', action: 'Stock adjusted', resource: rec.sku, detail: auditDetail, req })

  // low-stock / out-of-stock notifications
  const before = rec.available
  const after = updated.available
  if (after <= updated.lowStockThreshold && before > rec.lowStockThreshold) {
    await db.notification.create({ data: {
      id: `ntf-${Math.random().toString(36).slice(2, 10)}`, workspaceId: rec.workspaceId,
      kind: after === 0 ? 'out_of_stock' : 'low_stock',
      title: after === 0 ? `Out of stock: ${rec.sku}` : `Low stock: ${rec.sku}`,
      body: after === 0 ? `${rec.sku} has just run out across all warehouses.` : `${rec.sku} is down to ${after} units (threshold ${updated.lowStockThreshold}).`,
      view: 'inventory',
    } })
  }

  return ok({ record: mapInventory(updated) })
}
