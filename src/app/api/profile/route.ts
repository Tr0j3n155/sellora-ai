import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/server/auth'
import { readJson, fail } from '@/server/guard'

/** PATCH /api/profile — update my own profile (name, job title, prefs, avatar color, timezone, language). */
export async function PATCH(req: Request) {
  const me = await getSessionUser(req)
  if (!me) return fail(401, 'authentication_required')
  const patch = await readJson(req)

  const data: Record<string, unknown> = {}
  if (typeof patch.name === 'string' && patch.name.trim().length >= 2) data.name = patch.name.trim()
  if (typeof patch.jobTitle === 'string') data.jobTitle = patch.jobTitle
  if (typeof patch.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(patch.avatarColor)) data.avatarColor = patch.avatarColor
  if (typeof patch.timezone === 'string') data.timezone = patch.timezone
  if (typeof patch.language === 'string') data.language = patch.language
  if (patch.notifications && typeof patch.notifications === 'object') data.notifyPrefs = patch.notifications

  if (Object.keys(data).length === 0) return fail(400, 'nothing_to_update')
  const user = await db.user.update({ where: { id: me.id }, data })
  return NextResponse.json({
    user: {
      id: user.id, name: user.name, email: user.email, avatarColor: user.avatarColor,
      jobTitle: user.jobTitle, timezone: user.timezone, language: user.language,
      notifications: user.notifyPrefs, emailVerified: user.emailVerified,
    },
  })
}

/** POST /api/profile — verify my email with the 6-digit code. */
export async function POST(req: Request) {
  const me = await getSessionUser(req)
  if (!me) return fail(401, 'authentication_required')
  const body = await readJson(req)
  const code = String(body.code ?? '').trim()
  const user = await db.user.findUnique({ where: { id: me.id } })
  if (!user) return fail(401, 'authentication_required')
  if (user.emailVerified) return NextResponse.json({ ok: true, alreadyVerified: true })
  if (!user.verificationCode || user.verificationCode !== code || (user.verificationExpires && user.verificationExpires.getTime() < Date.now())) {
    return fail(400, 'That code isn\u2019t valid or has expired.', { code: 'invalid_code' })
  }
  await db.user.update({ where: { id: me.id }, data: { emailVerified: true, verificationCode: null, verificationExpires: null } })
  return NextResponse.json({ ok: true })
}
