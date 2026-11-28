import { db } from '@/lib/db'
import { CRON_SECRET } from '@/server/config'
import { drainJobs, noteDrain, queueStats } from '@/server/jobs'
import '@/server/job-handlers' // registers all job type handlers
import { markWorkerTick } from '@/server/worker-state'

// ─── Dedicated worker tick ───────────────────────────────────────────────────
// POST /api/jobs/tick — drains the durable job queue only (no scheduled
// publishing / follow-ups / rollups; those stay on the 1-minute cron tick).
// Called by mini-services/worker on a short interval so queued jobs (retries,
// analytics pulls, publishes) start within seconds of enqueue time.
// Authorization: x-cron-secret (shared worker secret, same as the cron tick).

export const dynamic = 'force-dynamic'

function authorized(req: Request): boolean {
  const expected = CRON_SECRET()
  if (!expected) return true // sandbox mode: open, localhost-only deployment
  return req.headers.get('x-cron-secret') === expected
}

export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const started = Date.now()
  const drained = await drainJobs(25, 20_000)
  noteDrain(drained)
  markWorkerTick({ jobsProcessed: drained.processed, jobsSucceeded: drained.succeeded, jobsFailed: drained.failed, jobsDead: drained.dead })
  return Response.json({ ok: true, jobs: drained, queue: await queueStats(), ms: Date.now() - started })
}

export async function GET(req: Request) {
  return POST(req)
}
