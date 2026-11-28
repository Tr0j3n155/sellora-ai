import { guard, ok, fail } from '@/server/guard'
import { requeueJob, drainJobs } from '@/server/jobs'
import { db } from '@/lib/db'

// POST /api/jobs/[id]/requeue — re-queues a dead/failed job (owner only)
// Body (optional): { drain?: boolean } → immediately drain a few jobs after requeue

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, 'settings.manage')
  if ('response' in g) return g.response

  const job = await db.job.findUnique({ where: { id }, select: { id: true, workspaceId: true, status: true } })
  if (!job) return fail(404, 'job_not_found')
  if (job.workspaceId && job.workspaceId !== g.ctx.workspaceId) return fail(403, 'not_your_workspace')

  let body: { drain?: boolean } = {}
  try { body = (await req.json()) as typeof body } catch { /* optional */ }

  const requeued = await requeueJob(id)
  if (!requeued) return fail(409, `job is ${job.status} and cannot be requeued`)
  let drained: Awaited<ReturnType<typeof drainJobs>> | null = null
  if (body.drain) drained = await drainJobs(5, 10_000)
  return ok({ requeued: requeued === id, drained })
}
