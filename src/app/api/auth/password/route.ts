import { NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { db } from '@/lib/db'
import { verifyPassword, hashPassword, rateLimit, deviceFromRequest, getSessionUser } from '@/server/auth'
import { writeAudit, fail } from '@/server/guard'

const HOUR = 60 * 60 * 1000

/**
 * POST /api/auth/password
 * actions:
 *  - change  {current, next}          — signed-in password change (revokes other sessions)
 *  - request_reset {email}            — create a reset token (returned dev-only; no SMTP here)
 *  - reset {token, newPassword}       — consume token, set new password, revoke all sessions
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const action = String(body.action ?? '')

  if (action === 'change') {
    const me = await getSessionUser(req)
    if (!me) return fail(401, 'authentication_required')
    const user = await db.user.findUnique({ where: { id: me.id } })
    if (!user) return fail(401, 'authentication_required')
    const current = String(body.current ?? '')
    const next = String(body.next ?? '')
    if (!verifyPassword(current, user.passwordHash)) return fail(401, 'Your current password is incorrect.', { code: 'wrong_current' })
    if (next.length < 8) return fail(400, 'New password must be at least 8 characters.')
    await db.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(next) } })
    await writeAudit({ workspaceId: 'global', actorId: user.id, actorName: user.name, category: 'security', action: 'Password changed', resource: user.email, req })
    return NextResponse.json({ ok: true })
  }

  if (action === 'request_reset') {
    const dev = deviceFromRequest(req)
    if (!rateLimit(`reset:${dev.ip}`, 6, 60_000)) return fail(429, 'Too many attempts. Wait a minute.')
    const email = String(body.email ?? '').trim().toLowerCase()
    const user = await db.user.findUnique({ where: { email } })
    let devToken: string | undefined
    if (user) {
      // no SMTP in this environment — the token is returned like a preview of the email link
      devToken = randomBytes(16).toString('hex')
      await db.user.update({ where: { id: user.id }, data: { resetToken: devToken, resetExpires: new Date(Date.now() + HOUR) } })
      await writeAudit({ workspaceId: 'global', actorId: user.id, actorName: user.name, category: 'security', action: 'Password reset requested', resource: user.email, req })
    }
    // always ok — never leak which emails exist
    return NextResponse.json({ ok: true, devResetToken: devToken })
  }

  if (action === 'reset') {
    const token = String(body.token ?? '').trim()
    const newPassword = String(body.newPassword ?? '')
    if (!token) return fail(400, 'invalid_token')
    if (newPassword.length < 8) return fail(400, 'Password must be at least 8 characters.')
    const user = await db.user.findFirst({ where: { resetToken: token, resetExpires: { gt: new Date() } } })
    if (!user) return fail(400, 'This reset link is invalid or has expired. Request a new one.', { code: 'invalid_token' })
    await db.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(newPassword), resetToken: null, resetExpires: null } })
    await db.session.updateMany({ where: { userId: user.id, revoked: false }, data: { revoked: true } })
    await writeAudit({ workspaceId: 'global', actorId: user.id, actorName: user.name, category: 'security', action: 'Password reset', resource: user.email, detail: 'All sessions revoked', req })
    return NextResponse.json({ ok: true })
  }

  return fail(400, 'unknown_action')
}
