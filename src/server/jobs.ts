import { db } from '@/lib/db'
import { Prisma } from '@prisma/client'

// ─── Durable background jobs ─────────────────────────────────────────────────
// Database-backed job queue: retries with exponential backoff + jitter,
// deduplication via unique dedupeKey, crash recovery (stale running claims),
// and dead-letter status after maxAttempts. The cron worker (and any request
// handler that wants opportunistic draining) drives the runner.

export type JobHandler = (payload: Record<string, unknown>, job: { id: string; workspaceId?: string | null }) => Promise<Record<string, unknown> | void>

const handlers = new Map<string, JobHandler>()

/** Registers a job type handler. Must be called at module load of consumers. */
export function registerJobType(type: string, handler: JobHandler): void {
  handlers.set(type, handler)
}

export interface EnqueueOptions {
  type: string
  payload: Record<string, unknown>
  workspaceId?: string | null
  dedupeKey?: string
  runAt?: Date
  priority?: number
  maxAttempts?: number
}

/** Enqueues a job. When a dedupeKey is given and a queued/running job with the same key exists, that job is returned untouched. */
export async function enqueue(opts: EnqueueOptions): Promise<{ id: string; deduped: boolean }> {
  if (opts.dedupeKey) {
    const existing = await db.job.findFirst({
      where: { dedupeKey: opts.dedupeKey, status: { in: ['queued', 'running'] } },
      select: { id: true },
    })
    if (existing) return { id: existing.id, deduped: true }
  }
  const row = await db.job.create({
    data: {
      type: opts.type,
      payload: opts.payload as never,
      workspaceId: opts.workspaceId ?? undefined,
      dedupeKey: opts.dedupeKey,
      runAt: opts.runAt ?? new Date(),
      priority: opts.priority ?? 0,
      maxAttempts: opts.maxAttempts ?? 5,
    },
  })
  return { id: row.id, deduped: false }
}

/** Exponential backoff with jitter: base 30s, doubling per attempt, capped at 30 min. */
function backoffDelay(attempts: number): number {
  const base = Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 30 * 60_000)
  return base + Math.floor(Math.random() * Math.min(10_000, base * 0.25))
}

/** Claims the next runnable job (queued + due, highest priority first). Crash recovery requeues jobs stuck running > 10 min. */
async function claimNext(): Promise<{ id: string; type: string; payload: Record<string, unknown>; workspaceId: string | null; attempts: number; maxAttempts: number } | null> {
  // recover stale running jobs (worker crash) — best-effort, bounded
  const staleBefore = new Date(Date.now() - 10 * 60_000)
  await db.job.updateMany({
    where: { status: 'running', startedAt: { lt: staleBefore } },
    data: { status: 'queued', startedAt: null },
  }).catch(() => {})

  const candidate = await db.job.findFirst({
    where: { status: 'queued', runAt: { lte: new Date() } },
    orderBy: [{ priority: 'desc' }, { runAt: 'asc' }],
    select: { id: true, type: true, payload: true, workspaceId: true, attempts: true, maxAttempts: true },
  })
  if (!candidate) return null

  // atomic-ish claim: only succeeds if the row is still queued
  const claimed = await db.job.updateMany({
    where: { id: candidate.id, status: 'queued' },
    data: { status: 'running', startedAt: new Date(), attempts: { increment: 1 } },
  })
  if (!claimed.count) return null
  return { ...candidate, payload: candidate.payload as Record<string, unknown>, attempts: candidate.attempts + 1 }
}

export interface DrainReport { processed: number; succeeded: number; failed: number; dead: number; deduped: number }

/** Drains up to `limit` runnable jobs within `budgetMs`. Never throws — job failures are contained per job. */
export async function drainJobs(limit = 20, budgetMs = 25_000): Promise<DrainReport> {
  const report: DrainReport = { processed: 0, succeeded: 0, failed: 0, dead: 0, deduped: 0 }
  const deadline = Date.now() + budgetMs

  while (report.processed < limit && Date.now() < deadline) {
    const job = await claimNext()
    if (!job) break
    report.processed++

    const handler = handlers.get(job.type)
    if (!handler) {
      // unknown type → dead-letter immediately (configuration error, retrying is pointless)
      await db.job.update({
        where: { id: job.id },
        data: { status: 'dead', finishedAt: new Date(), lastError: { code: 'no_handler', message: `No handler registered for job type "${job.type}"` } as never },
      }).catch(() => {})
      report.dead++
      continue
    }

    try {
      const result = await handler(job.payload, { id: job.id, workspaceId: job.workspaceId })
      await db.job.update({
        where: { id: job.id },
        data: { status: 'succeeded', finishedAt: new Date(), result: (result ?? Prisma.JsonNull) as never, lastError: Prisma.JsonNull },
      }).catch(() => {})
      report.succeeded++
    } catch (e) {
      const err = e instanceof Error ? e.message : String(e)
      const retryable = !(e instanceof NonRetryableJobError)
      if (retryable && job.attempts < job.maxAttempts) {
        const delay = backoffDelay(job.attempts)
        await db.job.update({
          where: { id: job.id },
          data: { status: 'queued', runAt: new Date(Date.now() + delay), lastError: { code: 'retryable_error', message: err, attempt: job.attempts, nextAttemptInMs: delay } as never, startedAt: null },
        }).catch(() => {})
        report.failed++
      } else {
        await db.job.update({
          where: { id: job.id },
          data: { status: 'dead', finishedAt: new Date(), lastError: { code: retryable ? 'attempts_exhausted' : 'non_retryable', message: err, attempt: job.attempts } as never },
        }).catch(() => {})
        report.dead++
      }
    }
  }
  return report
}

/** Marks a failure that must not be retried (bad payload, permanent platform rejection, …). */
export class NonRetryableJobError extends Error {}

/** Requeues a dead or failed job (admin action). Returns the job id or null when the job is not requeueable. */
export async function requeueJob(id: string): Promise<string | null> {
  const row = await db.job.findUnique({ where: { id }, select: { id: true, status: true, maxAttempts: true } })
  if (!row) return null
  if (!['dead', 'failed'].includes(row.status)) return row.id // already queued/running/succeeded → nothing to do
  await db.job.update({
    where: { id },
    data: { status: 'queued', runAt: new Date(), attempts: 0, maxAttempts: Math.max(row.maxAttempts, 5), startedAt: null, finishedAt: null, lastError: Prisma.JsonNull },
  })
  return id
}

/** Queue health snapshot for monitoring. */
export async function queueStats() {
  const grouped = await db.job.groupBy({ by: ['status'], _count: { _all: true } })
  const stats: Record<string, number> = {}
  for (const g of grouped) stats[g.status] = g._count._all
  const oldestQueued = await db.job.findFirst({ where: { status: 'queued' }, orderBy: { runAt: 'asc' }, select: { runAt: true } })
  return {
    ...stats,
    oldestQueuedAt: oldestQueued?.runAt?.toISOString() ?? null,
    lastDrain: lastDrain,
  }
}

let lastDrain: DrainReport | null = null
export function noteDrain(r: DrainReport) { lastDrain = { ...r, } }
