import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapConversation, mapMessage } from '@/server/serialize'
import { nowIso } from '@/lib/aim/engine'

const STATUSES = ['new', 'open', 'waiting', 'qualified', 'won', 'lost', 'escalated']

/** POST /api/conversations/[id] {from:'owner'|'customer'|'ai', text} — send a message (conversations.reply for humans). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const conv = await db.conversation.findUnique({ where: { id } })
  if (!conv) return fail(404, 'not_found')
  const g = await guard(req, 'conversations.reply', conv.workspaceId)
  if ('response' in g) return g.response

  const b = await readJson(req)
  const text = String(b.text ?? '').trim()
  const from = ['customer', 'ai', 'owner'].includes(String(b.from)) ? String(b.from) : 'owner'
  if (!text) return fail(400, 'empty_message')

  const msg = await db.message.create({ data: { id: `m-${Math.random().toString(36).slice(2, 10)}`, conversationId: id, sender: from, text } })
  const updated = await db.conversation.update({ where: { id }, data: {
    lastTime: new Date(),
    unread: from === 'customer' ? { increment: 1 } : conv.unread,
    status: conv.status === 'new' && from !== 'customer' ? 'open' : conv.status,
  }, include: { messages: { orderBy: { time: 'asc' } } } })

  return ok({ message: mapMessage(msg), conversation: mapConversation(updated) })
}

/** PATCH /api/conversations/[id] {status?|assigneeId?|read?:true} — status (reply perm), assignment (conversations.assign). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const conv = await db.conversation.findUnique({ where: { id } })
  if (!conv) return fail(404, 'not_found')
  const b = await readJson(req)

  if (b.read === true) {
    const g = await guard(req, 'conversations.view', conv.workspaceId)
    if ('response' in g) return g.response
    const updated = await db.conversation.update({ where: { id }, data: { unread: 0 }, include: { messages: { orderBy: { time: 'asc' } } } })
    return ok({ conversation: mapConversation(updated) })
  }

  if (b.assigneeId !== undefined) {
    const g = await guard(req, 'conversations.assign', conv.workspaceId)
    if ('response' in g) return g.response
    const data: Record<string, unknown> = { assigneeId: b.assigneeId }
    if (b.assigneeId) { data.assignedBy = g.ctx.user.id; data.assignedAt = new Date() }
    else { data.assignedBy = null; data.assignedAt = null }
    const updated = await db.conversation.update({ where: { id }, data, include: { messages: { orderBy: { time: 'asc' } } } })
    await writeAudit({ workspaceId: conv.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'members', action: 'Resource assigned', resource: `conversation ${id}`, detail: b.assigneeId ? `Assigned to: ${b.assigneeId}` : 'Unassigned', req })
    return ok({ conversation: mapConversation(updated) })
  }

  if (typeof b.status === 'string') {
    if (!STATUSES.includes(b.status)) return fail(400, 'unknown_status')
    const g = await guard(req, 'conversations.reply', conv.workspaceId)
    if ('response' in g) return g.response
    const updated = await db.conversation.update({ where: { id }, data: { status: b.status }, include: { messages: { orderBy: { time: 'asc' } } } })
    return ok({ conversation: mapConversation(updated) })
  }

  return fail(400, 'nothing_to_update')
}
