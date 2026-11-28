import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit, str } from '@/server/guard'
import { mapAccount } from '@/server/serialize'
import { adapterFor, appCredentialsFor, modeFor } from '@/server/social/registry'

const ACTIONS = ['connect', 'disconnect', 'sync', 'set_default', 'toggle_disabled', 'remove', 'set_group', 'set_waba']

/** PATCH /api/integrations/[id] {action} — integrations.connect / integrations.disconnect. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const account = await db.socialAccount.findUnique({ where: { id } })
  if (!account) return fail(404, 'not_found')
  const b = await readJson(req)
  const action = str(b.action)

  const perm = action === 'connect' || action === 'set_default' ? 'integrations.connect' : action === 'sync' ? 'integrations.view' : 'integrations.disconnect'
  const g = await guard(req, perm, account.workspaceId)
  if ('response' in g) return g.response
  if (!ACTIONS.includes(action)) return fail(400, 'unknown_action')

  let data: Record<string, unknown> = {}
  const label = `${account.platform} · ${account.handle}`
  switch (action) {
    case 'connect':
      // Without deployment credentials a live connect cannot start — the UI
      // falls back to the sandbox adapter (clearly labelled), tokens stay null.
      data = account.connectionMode === 'live'
        ? { status: 'connected', connectedAt: new Date(), lastSync: new Date() }
        : { status: 'connected', connectedAt: new Date(), lastSync: new Date(), connectionMode: 'sandbox' }
      await writeAudit({ workspaceId: account.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'integrations', action: 'Reconnected account', resource: label, req })
      break
    case 'disconnect':
      data = { status: 'disconnected', permissions: [], connectedAt: null }
      // revoke the token server-side when the platform supports it (best effort)
      {
        const adapter = adapterFor(account.platform)
        const creds = appCredentialsFor(account.platform)
        const token = account.accessTokenEnc
        if (adapter?.oauth.revokeToken && token && modeFor(account.platform) === 'live') {
          const { decryptSecret } = await import('@/server/social/crypto')
          const plain = decryptSecret(token)
          if (plain) {
            await adapter.oauth.revokeToken({ accessToken: plain, appId: creds.appId, appSecret: creds.appSecret }).catch(() => false)
          }
        }
        // purge stored secrets on disconnect
        data = { ...data, accessTokenEnc: null, refreshTokenEnc: null, tokenExpiresAt: null, tokenUpdatedAt: null, healthStatus: 'unknown', healthDetail: 'Disconnected — stored tokens purged' }
      }
      await writeAudit({ workspaceId: account.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'integrations', action: 'Disconnected account', resource: label, req })
      break
    case 'sync':
      data = { lastSync: new Date() }
      break
    case 'set_default':
      // one default per platform
      await db.socialAccount.updateMany({ where: { workspaceId: account.workspaceId, platform: account.platform }, data: { isDefault: false } })
      data = { isDefault: true }
      break
    case 'toggle_disabled':
      data = { disabled: !account.disabled }
      break
    case 'set_group':
      data = { groupId: b.groupId != null ? String(b.groupId) : null }
      break
    case 'set_waba':
      // Link a WhatsApp Business Account id to this phone-number connection so
      // conversation analytics can be pulled (WhatsApp Business Account >
      // conversation_analytics). WhatsApp accounts only.
      if (account.platform !== 'whatsapp') return fail(400, 'set_waba applies to whatsapp accounts only')
      data = { wabaId: b.wabaId != null ? String(b.wabaId).trim() || null : null }
      await writeAudit({ workspaceId: account.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'integrations', action: data.wabaId ? 'Linked WABA id for conversation analytics' : 'Cleared WABA id', resource: label, req })
      return ok({ account: mapAccount(await db.socialAccount.update({ where: { id }, data })), wabaId: data.wabaId })
    case 'remove':
      await db.socialAccount.delete({ where: { id } })
      await writeAudit({ workspaceId: account.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'integrations', action: 'Removed account', resource: label, req })
      return ok({ removed: true })
  }

  const updated = await db.socialAccount.update({ where: { id }, data })
  return ok({ account: mapAccount(updated) })
}
