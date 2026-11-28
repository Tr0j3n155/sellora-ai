import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapContent } from '@/server/serialize'

const FIELDS = ['title', 'objective', 'platform', 'format', 'audience', 'tone', 'idea', 'caption', 'headline', 'cta', 'recommendedTime', 'offer'] as const

/** PATCH /api/content/[id] — edit / schedule / publish / archive (content.update / content.publish). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.contentItem.findUnique({ where: { id } })
  if (!existing) return fail(404, 'not_found')
  const b = await readJson(req)
  const publishing = b.status === 'published' && existing.status !== 'published'
  const g = await guard(req, publishing ? 'content.publish' : 'content.update', existing.workspaceId)
  if ('response' in g) return g.response

  const data: Record<string, unknown> = {}
  for (const f of FIELDS) if (typeof b[f] === 'string') data[f] = b[f]
  if (typeof b.status === 'string') data.status = b.status
  if (typeof b.accountId === 'string' || b.accountId === null) data.accountId = b.accountId
  if (b.productId === null || typeof b.productId === 'string') data.productId = b.productId
  if (b.imageId === null || typeof b.imageId === 'string') data.imageId = b.imageId
  if (Array.isArray(b.hashtags)) data.hashtags = b.hashtags
  if (b.scheduledAt !== undefined) data.scheduledAt = b.scheduledAt ? new Date(String(b.scheduledAt)) : null
  if (publishing) {
    data.publishedAt = new Date()
    data.engagement = { likes: 0, comments: 0, shares: 0, saves: 0, reach: 0 }
  }
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')

  const c = await db.contentItem.update({ where: { id }, data })
  if (publishing) {
    // Publishing via the generic PATCH marks only the local lifecycle — the
    // real per-destination pipeline lives at POST /api/content/[id]/publish.
    await writeAudit({ workspaceId: existing.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'content', action: 'Marked content as published (local lifecycle)', resource: c.title, req, detail: 'Per-destination results are tracked via POST /api/content/[id]/publish' })
  } else if (data.scheduledAt) {
    await writeAudit({ workspaceId: existing.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'content', action: 'Scheduled content', resource: c.title, req })
  }
  return ok({ item: mapContent(c) })
}

/** DELETE /api/content/[id] — content.delete. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.contentItem.findUnique({ where: { id } })
  if (!existing) return fail(404, 'not_found')
  const g = await guard(req, 'content.delete', existing.workspaceId)
  if ('response' in g) return g.response
  await db.contentItem.delete({ where: { id } })
  return ok({ ok: true })
}
