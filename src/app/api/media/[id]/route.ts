import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson } from '@/server/guard'
import { mapMediaAsset } from '@/server/serialize'

/** PATCH /api/media/[id] — rename / retag / move folder. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.mediaAsset.findUnique({ where: { id } })
  if (!existing) return fail(404, 'not_found')
  const g = await guard(req, 'content.update', existing.workspaceId)
  if ('response' in g) return g.response
  const b = await readJson(req)
  const data: Record<string, unknown> = {}
  if (typeof b.name === 'string') data.name = b.name
  if (Array.isArray(b.tags)) data.tags = b.tags
  if (b.folderId === null || typeof b.folderId === 'string') data.folderId = b.folderId
  if (b.usedIn !== undefined) data.usedIn = b.usedIn
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')
  const m = await db.mediaAsset.update({ where: { id }, data })
  return ok({ asset: mapMediaAsset(m) })
}

/** DELETE /api/media/[id]. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.mediaAsset.findUnique({ where: { id } })
  if (!existing) return fail(404, 'not_found')
  const g = await guard(req, 'content.update', existing.workspaceId)
  if ('response' in g) return g.response
  await db.mediaAsset.delete({ where: { id } })
  return ok({ ok: true })
}
