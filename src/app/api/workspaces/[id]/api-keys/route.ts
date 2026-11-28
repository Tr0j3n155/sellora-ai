import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapApiKey } from '@/server/serialize'
import { hashApiKey, newSessionToken } from '@/server/auth'

/** POST /api/workspaces/[id]/api-keys {action:'create'|'revoke', ...} */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await readJson(req)
  const action = String(body.action ?? 'create')

  if (action === 'create') {
    const g = await guard(req, 'api_keys.create', id)
    if ('response' in g) return g.response
    const name = String(body.name ?? '').trim() || 'Untitled key'
    const scopes = Array.isArray(body.scopes) ? body.scopes.filter((s: unknown) => typeof s === 'string') : []
    const secret = `sk_live_${newSessionToken().slice(0, 24)}`
    const key = await db.apiKey.create({ data: {
      id: `key-${Math.random().toString(36).slice(2, 10)}`, workspaceId: id, name,
      prefix: secret.slice(0, 12), keyHash: hashApiKey(secret), scopes, createdById: g.ctx.user.id,
    } })
    await writeAudit({ workspaceId: id, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'api_keys', action: 'Created API key', resource: name, detail: `Scopes: ${scopes.join(', ') || '—'}`, req })
    return ok({ apiKey: mapApiKey(key), secret }) // secret shown exactly once
  }

  if (action === 'revoke') {
    const keyId = String(body.keyId ?? '')
    const key = await db.apiKey.findUnique({ where: { id: keyId } })
    if (!key || key.workspaceId !== id) return fail(404, 'not_found')
    const g = await guard(req, 'api_keys.revoke', id)
    if ('response' in g) return g.response
    await db.apiKey.update({ where: { id: keyId }, data: { revoked: true } })
    await writeAudit({ workspaceId: id, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'api_keys', action: 'Revoked API key', resource: key.name, req })
    return ok({ ok: true })
  }

  return fail(400, 'unknown_action')
}
