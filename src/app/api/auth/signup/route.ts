import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { hashPassword, rateLimit, deviceFromRequest, newSessionToken, hashToken, SESSION_COOKIE, generateRecoveryCodes } from '@/server/auth'
import { writeAudit, fail } from '@/server/guard'

const DAY = 24 * 60 * 60 * 1000
const COLORS = ['#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9']

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}))
  const name = String(body.name ?? '').trim()
  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')

  if (name.length < 2) return fail(400, 'Please enter your name.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, 'Enter a valid email address.')
  if (password.length < 8) return fail(400, 'Password must be at least 8 characters.')

  const dev = deviceFromRequest(req)
  if (!rateLimit(`signup:${dev.ip}`, 6, 60_000)) return fail(429, 'Too many attempts. Wait a minute and try again.')

  const existing = await db.user.findUnique({ where: { email } })
  if (existing) return fail(409, 'An account with this email already exists. Try logging in.', { code: 'exists' })

  // 6-digit verification code — no SMTP in this environment, so the code is
  // surfaced in the response the same way a magic link would be emailed.
  const code = String(Math.floor(100000 + Math.random() * 900000))
  const user = await db.user.create({ data: {
    name, email, passwordHash: hashPassword(password),
    avatarColor: COLORS[Math.floor(Math.random() * COLORS.length)],
    emailVerified: false, timezone: 'Asia/Dubai', language: 'en',
    notifyPrefs: { productUpdates: true, approvals: true, dailyDigest: false, mentions: true, channel: 'both' },
    twoFactorEnabled: false, recoveryCodes: generateRecoveryCodes(0),
    verificationCode: code, verificationExpires: new Date(Date.now() + DAY),
  } })

  const token = newSessionToken()
  await db.session.create({ data: {
    userId: user.id, tokenHash: hashToken(token), device: dev.device, browser: dev.browser,
    ip: dev.ip, location: '—', expiresAt: new Date(Date.now() + 30 * DAY),
  } })
  await db.loginEvent.create({ data: { userId: user.id, device: dev.browser, ip: dev.ip, location: '—', result: 'success' } })
  await writeAudit({ workspaceId: 'global', actorId: user.id, actorName: user.name, category: 'auth', action: 'Account created', resource: user.email, req })

  const res = NextResponse.json({ ok: true, devVerificationCode: code })
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: false,
    expires: new Date(Date.now() + 30 * DAY), path: '/',
  })
  return res
}
