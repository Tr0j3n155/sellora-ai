import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, SESSION_COOKIE } from '@/server/auth'
import { writeAudit } from '@/server/guard'

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const allDevices = !!body.allDevices
  const user = await getSessionUser(req)
  if (user) {
    if (allDevices) {
      await db.session.updateMany({ where: { userId: user.id, revoked: false }, data: { revoked: true } })
    } else {
      await db.session.update({ where: { id: user.sessionId }, data: { revoked: true } }).catch(() => {})
    }
    await db.loginEvent.create({ data: { userId: user.id, device: req.headers.get('user-agent')?.slice(0, 60) ?? 'Browser', ip: '—', location: '—', result: 'logout' } })
    await writeAudit({ workspaceId: 'global', actorId: user.id, actorName: user.name, category: 'auth', action: allDevices ? 'Logged out from all devices' : 'Logged out', resource: allDevices ? 'All sessions' : 'Current session', req })
  }
  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', secure: false, expires: new Date(0), path: '/' })
  return res
}
