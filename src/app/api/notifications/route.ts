import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, str } from '@/server/guard'
import { mapNotification } from '@/server/serialize'

/** POST /api/notifications {action:'read'|'read_all', id?} */
export async function POST(req: Request) {
  const g = await guard(req, 'workspace.view')
  if ('response' in g) return g.response
  const b = await readJson(req)
  const action = str(b.action, 'read')

  if (action === 'read_all') {
    await db.notification.updateMany({ where: { workspaceId: g.ctx.workspaceId, read: false }, data: { read: true } })
    return ok({ ok: true })
  }
  const id = str(b.id)
  const n = await db.notification.update({ where: { id }, data: { read: true } }).catch(() => null)
  if (!n || n.workspaceId !== g.ctx.workspaceId) return fail(404, 'not_found')
  return ok({ notification: mapNotification(n) })
}
