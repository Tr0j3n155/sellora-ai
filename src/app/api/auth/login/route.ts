import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyPassword, rateLimit, deviceFromRequest, newSessionToken, hashToken, SESSION_COOKIE, signPending2fa } from '@/server/auth'
import { writeAudit, fail } from '@/server/guard'

const DAY = 24 * 60 * 60 * 1000

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  const remember = !!body.remember

  const dev = deviceFromRequest(req)
  if (!rateLimit(`login:${dev.ip}`, 12, 60_000)) {
    return fail(429, 'Too many attempts. Wait a minute and try again.')
  }

  const user = await db.user.findUnique({ where: { email } })
  if (!user || !verifyPassword(password, user.passwordHash)) {
    if (user) {
      await db.loginEvent.create({ data: { userId: user.id, device: dev.browser, ip: dev.ip, location: '—', result: 'failed' } })
      await writeAudit({ workspaceId: 'global', actorId: user.id, actorName: user.name, category: 'auth', action: 'Login failed', resource: 'Password mismatch', req, result: 'failure' })
    }
    return fail(401, user ? 'Incorrect password. Try again.' : 'No account found with this email.', { code: 'invalid' })
  }

  if (user.twoFactorEnabled && user.twoFactorSecret) {
    return NextResponse.json({ ok: true, needs2FA: true, pendingToken: signPending2fa(user.id) })
  }
  return finishLogin(user.id, remember, req)
}

/** Shared login completion: creates the DB session + cookie (also used by /api/auth/2fa and /api/invitations/accept). */
export async function finishLogin(userId: string, remember: boolean, req: Request) {
  const dev = deviceFromRequest(req)
  const token = newSessionToken()
  const ttl = remember ? 30 * DAY : DAY
  const session = await db.session.create({
    data: {
      id: `ses-${Math.random().toString(36).slice(2, 10)}`,
      userId, tokenHash: hashToken(token), device: dev.device, browser: dev.browser, ip: dev.ip,
      location: '—', expiresAt: new Date(Date.now() + ttl),
    },
  })
  const user = await db.user.findUnique({ where: { id: userId } })
  await db.loginEvent.create({ data: { userId, device: dev.browser, ip: dev.ip, location: '—', result: 'success' } })
  await writeAudit({ workspaceId: 'global', actorId: userId, actorName: user?.name ?? userId, category: 'auth', action: 'Logged in', resource: `Session ${session.id}`, req })

  const firstMembership = await db.membership.findFirst({ where: { userId, status: 'active' }, orderBy: { joinedAt: 'asc' } })
  const res = NextResponse.json({ ok: true, workspaceId: firstMembership?.workspaceId ?? null })
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: false, // sandbox previews may be http; lax+httpOnly keeps it safe
    expires: new Date(Date.now() + ttl), path: '/',
  })
  return res
}
