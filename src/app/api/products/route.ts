import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit, num, str } from '@/server/guard'
import { mapProduct, json } from '@/server/serialize'

/** POST /api/products — create (products.create). */
export async function POST(req: Request) {
  const g = await guard(req, 'products.create')
  if ('response' in g) return g.response
  const b = await readJson(req)
  const name = str(b.name).trim()
  if (!name) return fail(400, 'Product needs a name.')
  const p = await db.product.create({ data: {
    id: `p-${Math.random().toString(36).slice(2, 10)}`, workspaceId: g.ctx.workspaceId,
    name, category: str(b.category, 'General'), description: str(b.description),
    price: num(b.price, 100), compareAtPrice: b.compareAtPrice != null ? num(b.compareAtPrice) : null,
    palette: Array.isArray(b.palette) ? b.palette : ['#7C3AED', '#170024'], motif: str(b.motif, '✦'),
    features: Array.isArray(b.features) ? b.features : [], benefits: Array.isArray(b.benefits) ? b.benefits : [],
    inventory: num(b.inventory, 0), productUrl: str(b.productUrl), purchaseUrl: str(b.purchaseUrl),
    shipping: str(b.shipping), returns: str(b.returns),
    faqs: Array.isArray(b.faqs) ? b.faqs : [], objections: Array.isArray(b.objections) ? b.objections : [],
    salesArguments: Array.isArray(b.salesArguments) ? b.salesArguments : [],
    sku: b.sku != null ? str(b.sku) : null, options: b.options ?? undefined,
  } })
  await writeAudit({ workspaceId: g.ctx.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'products', action: 'Created product', resource: name, req })
  return ok({ product: mapProduct(p) })
}
