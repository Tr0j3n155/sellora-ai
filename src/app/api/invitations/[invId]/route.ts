import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapInvitation } from '@/server/serialize'

const DAY = 24 * 60 * 60 * 1000

/** POST /api/invitations/[invId] {action:'revoke'|'resend'} — members.invite. */
export async function POST(req: Request, { params }: { params: Promise<{ invId: string }> }) {
  const { invId } = await params
  const body = await readJson(req)
  const inv = await db.invitation.findUnique({ where: { id: invId } })
  if (!inv) return fail(404, 'not_found')
  const g = await guard(req, 'members.invite', inv.workspaceId)
  if ('response' in g) return g.response
  const action = String(body.action ?? '')

  if (action === 'revoke') {
    if (inv.status !== 'pending') return fail(400, 'only_pending_can_be_revoked')
    await db.invitation.update({ where: { id: invId }, data: { status: 'revoked' } })
    await writeAudit({ workspaceId: inv.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'members', action: 'Invitation revoked', resource: inv.email, req })
    return ok({ ok: true, status: 'revoked' })
  }

  if (action === 'resend') {
    if (inv.status !== 'pending' && inv.status !== 'expired') return fail(400, 'only_pending_or_expired_can_be_resent')
    await db.invitation.update({ where: { id: invId }, data: { status: 'pending', invitedAt: new Date(), expiresAt: new Date(Date.now() + DAY * 7) } })
    await writeAudit({ workspaceId: inv.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'members', action: 'Invitation resent', resource: inv.email, req })
    const fresh = await db.invitation.findUnique({ where: { id: invId } })
    return ok({ ok: true, invitation: fresh ? mapInvitation(fresh) : null })
  }

  return fail(400, 'unknown_action')
}
