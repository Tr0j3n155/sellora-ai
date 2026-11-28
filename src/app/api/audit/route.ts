import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, fail } from '@/server/guard'
import { mapAudit } from '@/server/serialize'

/** GET /api/audit — audit events of my active workspace (audit.view). */
export async function GET(req: Request) {
  const g = await guard(req, 'audit.view')
  if ('response' in g) return g.response
  const rows = await db.auditEvent.findMany({
    where: { workspaceId: g.ctx.workspaceId },
    orderBy: { timestamp: 'desc' },
    take: 300,
  })
  if (!rows) return fail(404, 'not_found')
  return NextResponse.json({ audit: rows.map(mapAudit) })
}
