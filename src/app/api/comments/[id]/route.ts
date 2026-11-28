import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson } from '@/server/guard'
import { mapComment } from '@/server/serialize'

const STATUSES = ['pending', 'replied', 'approved', 'escalated', 'ignored']

/** PATCH /api/comments/[id] {status?|suggestedReply?} — conversations.reply. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const existing = await db.commentItem.findUnique({ where: { id } })
  if (!existing) return fail(404, 'not_found')
  const g = await guard(req, 'conversations.reply', existing.workspaceId)
  if ('response' in g) return g.response

  const b = await readJson(req)
  const data: Record<string, unknown> = {}
  if (typeof b.status === 'string' && STATUSES.includes(b.status)) data.status = b.status
  if (typeof b.suggestedReply === 'string') data.suggestedReply = b.suggestedReply
  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')

  const c = await db.commentItem.update({ where: { id }, data })
  return ok({ comment: mapComment(c) })
}
