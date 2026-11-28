import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { verifyTotp, verifyPassword, generateTotpSecret, generateRecoveryCodes, otpauthUri, rateLimit, verifyPending2fa } from '@/server/auth'
import { finishLogin } from '../login/route'
import { getSessionUser } from '@/server/auth'
import { fail } from '@/server/guard'

/**
 * POST /api/auth/2fa
 * actions:
 *  - confirm_login {code}     — complete a 2FA login (real TOTP or a recovery code)
 *  - begin {}                 — start setup: returns secret + otpauth URI + recovery codes
 *  - confirm {code}           — verify a live code to activate 2FA
 *  - disable {password}       — turn 2FA off (password re-authentication)
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const action = String(body.action ?? '')
  const code = String(body.code ?? '').trim()

  if (action === 'confirm_login') {
    const userId = verifyPending2fa(String(body.pendingToken ?? ''))
    if (!userId) return fail(400, 'Your sign-in attempt timed out. Start again.', { code: 'no_pending' })
    if (!rateLimit(`2fa:${userId}`, 8, 60_000)) return fail(429, 'Too many attempts. Wait a minute.')
    const user = await db.user.findUnique({ where: { id: userId } })
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) return fail(400, 'no_pending')

    let valid = verifyTotp(user.twoFactorSecret, code)
    let usedRecovery: string | null = null
    if (!valid) {
      const codes = (user.recoveryCodes ?? []) as string[]
      const hit = codes.find(c => c.toLowerCase() === code.toLowerCase())
      if (hit) {
        valid = true
        usedRecovery = hit
      }
    }
    if (!valid) return fail(401, 'That code isn\u2019t right. Check your authenticator app and try again.', { code: 'invalid_code' })

    if (usedRecovery) {
      const remaining = ((user.recoveryCodes ?? []) as string[]).filter(c => c !== usedRecovery)
      await db.user.update({ where: { id: userId }, data: { recoveryCodes: remaining } })
    }
    return finishLogin(user.id, true, req)
  }

  const me = await getSessionUser(req)
  if (!me) return fail(401, 'authentication_required')
  const user = await db.user.findUnique({ where: { id: me.id } })
  if (!user) return fail(401, 'authentication_required')

  if (action === 'begin') {
    const secret = generateTotpSecret()
    const recoveryCodes = generateRecoveryCodes(6)
    // stash the pending secret on the user row (not enabled until confirmed)
    await db.user.update({ where: { id: user.id }, data: { twoFactorSecret: secret, recoveryCodes } })
    return NextResponse.json({ secret, otpauthUri: otpauthUri(secret, user.email), recoveryCodes })
  }

  if (action === 'confirm') {
    if (!user.twoFactorSecret) return fail(400, 'begin_first')
    if (!verifyTotp(user.twoFactorSecret, code)) return fail(401, 'That code isn\u2019t right. Try the next one.', { code: 'invalid_code' })
    await db.user.update({ where: { id: user.id }, data: { twoFactorEnabled: true } })
    return NextResponse.json({ ok: true, recoveryCodes: (user.recoveryCodes ?? []) as string[] })
  }

  if (action === 'disable') {
    const password = String(body.password ?? '')
    if (!verifyPassword(password, user.passwordHash)) return fail(401, 'Incorrect password.', { code: 'wrong_current' })
    await db.user.update({ where: { id: user.id }, data: { twoFactorEnabled: false, twoFactorSecret: null, recoveryCodes: [] } })
    return NextResponse.json({ ok: true })
  }

  return fail(400, 'unknown_action')
}
