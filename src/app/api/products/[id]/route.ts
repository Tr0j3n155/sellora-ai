import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapProduct } from '@/server/serialize'

const FIELDS = ['name', 'category', 'description', 'productUrl', 'purchaseUrl', 'shipping', 'returns', 'sku', 'motif'] as const

/** PATCH /api/products/[id] — update (products.update). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.product.findUnique({ where: { id } })
  if (!existing) return fail(404, 'not_found')
  const g = await guard(req, 'products.update', existing.workspaceId)
  if ('response' in g) return g.response

  const b = await readJson(req)
  const data: Record<string, unknown> = {}
  for (const f of FIELDS) if (typeof b[f] === 'string') data[f] = b[f]
  if (typeof b.price === 'number') data.price = b.price
  if (b.compareAtPrice === null || typeof b.compareAtPrice === 'number') data.compareAtPrice = b.compareAtPrice
  if (typeof b.inventory === 'number') data.inventory = b.inventory
  if (Array.isArray(b.features)) data.features = b.features
  if (Array.isArray(b.benefits)) data.benefits = b.benefits
  if (Array.isArray(b.salesArguments)) data.salesArguments = b.salesArguments
  if (Array.isArray(b.faqs)) data.faqs = b.faqs
  if (Array.isArray(b.objections)) data.objections = b.objections
  if (Array.isArray(b.palette)) data.palette = b.palette
  if (b.options !== undefined) data.options = b.options
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')

  const p = await db.product.update({ where: { id }, data })
  await writeAudit({ workspaceId: existing.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'products', action: 'Updated product', resource: (data.name as string) ?? existing.name, detail: Object.keys(data).join(', '), req })
  return ok({ product: mapProduct(p) })
}
