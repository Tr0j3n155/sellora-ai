import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapContent, json } from '@/server/serialize'
import { assertWithinLimit, EntitlementError, entitlementFail } from '@/server/entitlements'

/** POST /api/content — create one or many items (content.create). */
export async function POST(req: Request) {
  const g = await guard(req, 'content.create')
  if ('response' in g) return g.response
  const b = await readJson(req)
  const items = (Array.isArray(b.items) ? b.items : [b]) as Record<string, unknown>[]
  try {
    await assertWithinLimit(g.ctx.workspaceId, 'contentPerMonth', items.slice(0, 20).length)
  } catch (e) {
    if (e instanceof EntitlementError) { const f = entitlementFail(e); return fail(f.status, f.body.message as string, f.body) }
    throw e
  }
  const created: ReturnType<typeof mapContent>[] = []
  for (const item of items.slice(0, 20)) {
    const title = String(item.title ?? '').trim() || 'Untitled'
    const c = await db.contentItem.create({ data: {
      id: `c-${Math.random().toString(36).slice(2, 10)}`, workspaceId: g.ctx.workspaceId,
      title, productId: item.productId != null ? String(item.productId) : null,
      objective: String(item.objective ?? ''), platform: String(item.platform ?? 'instagram'),
      accountId: item.accountId != null ? String(item.accountId) : null,
      format: String(item.format ?? 'instagram_post'), audience: String(item.audience ?? ''),
      tone: String(item.tone ?? ''), offer: item.offer != null ? String(item.offer) : null,
      idea: String(item.idea ?? ''), caption: String(item.caption ?? ''), headline: String(item.headline ?? ''),
      cta: String(item.cta ?? ''), hashtags: Array.isArray(item.hashtags) ? item.hashtags : [],
      recommendedTime: String(item.recommendedTime ?? ''), status: String(item.status ?? 'draft'),
      scheduledAt: item.scheduledAt ? new Date(String(item.scheduledAt)) : null,
      imageId: item.imageId != null ? String(item.imageId) : null,
      engagement: item.engagement ?? undefined, payload: item.payload ?? undefined, createdBy: String(item.createdBy ?? 'owner'),
    } })
    created.push(mapContent(c))
  }
  await writeAudit({ workspaceId: g.ctx.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'content', action: 'Created content', resource: `${created.length} item(s)`, req })
  return ok({ items: created })
}
