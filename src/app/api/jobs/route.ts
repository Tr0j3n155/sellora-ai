import { guard, ok } from '@/server/guard'
import { queueStats } from '@/server/jobs'
import { db } from '@/lib/db'

// GET /api/jobs — queue health + recent jobs (workspace-scoped)

export async function GET(req: Request) {
  const g = await guard(req, 'settings.manage')
  if ('response' in g) return g.response
  const stats = await queueStats()
  const jobs = await db.job.findMany({
    where: { OR: [{ workspaceId: g.ctx.workspaceId }, { workspaceId: null }] },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, type: true, status: true, attempts: true, maxAttempts: true, runAt: true, finishedAt: true, lastError: true, result: true, workspaceId: true, createdAt: true },
  })
  return ok({ stats, jobs })
}
