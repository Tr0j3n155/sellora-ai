import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { finishLogin } from '@/app/api/auth/login/route'
import { hashPassword, getSessionUser } from '@/server/auth'
import { writeAudit, fail, readJson } from '@/server/guard'
import { mapUser, mapDirectoryUser } from '@/server/serialize'

/**
 * POST /api/invitations/accept {token, password?}
 * Public. Creates the account if needed, joins the workspace, signs the user in.
 */
export async function POST(req: Request) {
  const body = await readJson(req)
  const token = String(body.token ?? '').trim()
  const password = String(body.password ?? '')

  const inv = await db.invitation.findUnique({ where: { token } })
  if (!inv || inv.status !== 'pending') return fail(400, 'This invitation link is invalid or has already been used.', { code: 'invalid_token' })
  if (inv.expiresAt.getTime() < Date.now()) {
    await db.invitation.update({ where: { id: inv.id }, data: { status: 'expired' } })
    return fail(400, 'This invitation has expired. Ask the workspace admin to resend it.', { code: 'expired' })
  }
  const ws = await db.workspace.findUnique({ where: { id: inv.workspaceId } })
  if (!ws) return fail(400, 'invalid_token')

  let user = await db.user.findUnique({ where: { email: inv.email } })
  const sessionBefore = await getSessionUser(req)
  const isNew = !user
  if (!user) {
    if (password.length < 8) return fail(400, 'Choose a password with at least 8 characters to create your account.')
    user = await db.user.create({ data: {
      id: `u-${Math.random().toString(36).slice(2, 10)}`, email: inv.email,
      name: inv.name || inv.email.split('@')[0].replace(/[._]/g, ' '),
      passwordHash: hashPassword(password), avatarColor: '#0ea5e9', emailVerified: true,
      timezone: ws.timezone, language: 'en',
      notifyPrefs: { productUpdates: true, approvals: true, dailyDigest: false, mentions: true, channel: 'both' },
      twoFactorEnabled: false, recoveryCodes: [],
    } })
  }

  await db.membership.create({ data: {
    id: `mem-${Math.random().toString(36).slice(2, 10)}`, userId: user.id, workspaceId: inv.workspaceId,
    roleId: inv.roleId, status: 'active', invitedBy: inv.invitedById,
  } })
  await db.invitation.update({ where: { id: inv.id }, data: { status: 'accepted' } })
  await writeAudit({ workspaceId: inv.workspaceId, actorId: user.id, actorName: user.name, category: 'members', action: isNew ? 'Joined workspace via invitation' : 'Invitation accepted', resource: ws.name, req })

  // if a different user was signed in, sign them out first (invitation acceptance = identity switch)
  if (sessionBefore && sessionBefore.id !== user.id) {
    await db.session.update({ where: { id: sessionBefore.sessionId }, data: { revoked: true } }).catch(() => {})
  }
  const res = await finishLogin(user.id, true, req)
  const payload = await res.json()
  return NextResponse.json({ ...payload, ok: true, workspaceName: ws.name, user: mapUser(user), directory: [mapDirectoryUser(user)] }, { status: res.status, headers: res.headers })
}
