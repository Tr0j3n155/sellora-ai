import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/server/auth'
import { mapSession, mapLoginEvent } from '@/server/serialize'
import { writeAudit, fail } from '@/server/guard'

/** GET — my active sessions + login history (account security page). */
export async function GET(req: Request) {
  const me = await getSessionUser(req)
  if (!me) return fail(401, 'authentication_required')
  const [sessions, logins] = await Promise.all([
    db.session.findMany({ where: { userId: me.id, revoked: false }, orderBy: { lastActiveAt: 'desc' } }),
    db.loginEvent.findMany({ where: { userId: me.id }, orderBy: { time: 'desc' }, take: 30 }),
  ])
  return NextResponse.json({ sessions: sessions.map(s => mapSession(s, me.sessionId)), loginHistory: logins.map(mapLoginEvent) })
}

/** POST {action:'revoke'|'revoke_all', id?} */
export async function POST(req: Request) {
  const me = await getSessionUser(req)
  if (!me) return fail(401, 'authentication_required')
  const body = await req.json().catch(() => ({}))
  const action = String(body.action ?? '')

  if (action === 'revoke') {
    const id = String(body.id ?? '')
    const target = await db.session.findFirst({ where: { id, userId: me.id, revoked: false } })
    if (!target) return fail(404, 'not_found')
    await db.session.update({ where: { id }, data: { revoked: true } })
    await writeAudit({ workspaceId: 'global', actorId: me.id, actorName: me.name, category: 'security', action: 'Session revoked', resource: `${target.device} (${target.location || '—'})`, req })
    return NextResponse.json({ ok: true })
  }

  if (action === 'revoke_all') {
    await db.session.updateMany({ where: { userId: me.id, revoked: false }, data: { revoked: true } })
    await writeAudit({ workspaceId: 'global', actorId: me.id, actorName: me.name, category: 'security', action: 'Revoked all sessions', resource: 'All devices', req })
    return NextResponse.json({ ok: true })
  }

  return fail(400, 'unknown_action')
}
