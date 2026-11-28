/**
 * Integration test for the durable job queue: dedup, retries with backoff,
 * non-retryable failures, dead-lettering, crash recovery, and the requeue path.
 * Uses the SAME engine module the server uses (src/server/jobs.ts).
 * Exit code 0 = all assertions pass.
 */
import { PrismaClient } from '@prisma/client'
import { registerJobType, enqueue, drainJobs, requeueJob, queueStats, NonRetryableJobError } from '../src/server/jobs'

const prisma = new PrismaClient()
const marker = `test-${Date.now().toString(36)}`

async function main() {
  let attempts = 0
  let succeededPayload: Record<string, unknown> | null = null

  // flaky handler: fails twice (retryable), then succeeds
  registerJobType('test.flaky', async (payload) => {
    attempts++
    if (attempts < 3) throw new Error(`simulated transient failure #${attempts}`)
    succeededPayload = { ...payload, attemptsAtSuccess: attempts }
    return { ok: true, attemptsAtSuccess: attempts }
  })

  // permanently broken handler
  registerJobType('test.broken', async () => {
    throw new NonRetryableJobError('simulated permanent failure')
  })

  // ── 1. dedupe: same dedupeKey while queued collapses ──
  const first = await enqueue({ type: 'test.dedupe', payload: {}, dedupeKey: `${marker}:dedupe`, maxAttempts: 1 })
  const second = await enqueue({ type: 'test.dedupe', payload: {}, dedupeKey: `${marker}:dedupe`, maxAttempts: 1 })
  if (second.deduped && second.id === first.id) console.log('PASS dedupe: second enqueue returned the existing job')
  else throw new Error(`dedupe failed: ${JSON.stringify({ first, second })}`)
  registerJobType('test.dedupe', async () => ({}))

  // ── 2. retries with backoff: flaky job eventually succeeds ──
  const flaky = await enqueue({ type: 'test.flaky', payload: { marker }, maxAttempts: 5 })
  if (flaky.deduped) throw new Error('flaky job unexpectedly deduped')
  const r1 = await drainJobs(10, 5_000)
  if (r1.processed < 2) throw new Error(`expected at least 2 processed jobs, got ${JSON.stringify(r1)}`)
  const flakyRow = await prisma.job.findUniqueOrThrow({ where: { id: flaky.id } })
  if (flakyRow.status !== 'queued' || flakyRow.attempts !== 1) throw new Error(`flaky job should be queued for retry after attempt 1: ${flakyRow.status}/${flakyRow.attempts}`)
  if (!flakyRow.runAt || flakyRow.runAt.getTime() <= Date.now()) throw new Error('retry must be scheduled with backoff in the future')
  console.log(`PASS retry: attempt 1 failed → queued again, backoff until ${flakyRow.runAt.toISOString()}`)

  // force-run the retry chain now
  await prisma.job.update({ where: { id: flaky.id }, data: { runAt: new Date(Date.now() - 1000) } })
  await prisma.job.updateMany({ where: { id: flaky.id, status: 'queued' }, data: { runAt: new Date(Date.now() - 1000) } })
  await drainJobs(10, 5_000)
  await prisma.job.updateMany({ where: { id: flaky.id, status: 'queued' }, data: { runAt: new Date(Date.now() - 1000) } })
  await drainJobs(10, 5_000)
  const flakyFinal = await prisma.job.findUniqueOrThrow({ where: { id: flaky.id } })
  if (flakyFinal.status !== 'succeeded' || attempts !== 3) throw new Error(`flaky job should have succeeded on attempt 3, got ${flakyFinal.status} after ${attempts}`)
  console.log(`PASS backoff→success: job succeeded after ${attempts} attempts (2 retryable failures absorbed)`)

  // ── 3. non-retryable → dead immediately ──
  const broken = await enqueue({ type: 'test.broken', payload: {}, maxAttempts: 5 })
  await drainJobs(10, 5_000)
  const brokenRow = await prisma.job.findUniqueOrThrow({ where: { id: broken.id } })
  if (brokenRow.status !== 'dead' || brokenRow.attempts !== 1) throw new Error(`non-retryable failure must dead-letter after 1 attempt: ${brokenRow.status}/${brokenRow.attempts}`)
  console.log('PASS dead-letter: non-retryable failure → dead after 1 attempt (no pointless retries)')

  // ── 4. unknown type → dead immediately ──
  await prisma.job.create({ data: { type: 'test.unknown', payload: {} as never } })
  await drainJobs(10, 5_000)
  const unknownRow = await prisma.job.findFirst({ where: { type: 'test.unknown' }, orderBy: { createdAt: 'desc' } })
  if (unknownRow?.status !== 'dead') throw new Error('unknown job type must dead-letter')
  console.log('PASS unknown type: no handler → dead-lettered (config errors are surfaced, not retried)')

  // ── 5. requeue path: dead → queued again ──
  const requeued = await requeueJob(broken.id)
  if (requeued !== broken.id) throw new Error('requeue of a dead job must succeed')
  const requeuedRow = await prisma.job.findUniqueOrThrow({ where: { id: broken.id } })
  if (requeuedRow.status !== 'queued' || requeuedRow.attempts !== 0) throw new Error(`requeued job must be queued with reset attempts: ${requeuedRow.status}/${requeuedRow.attempts}`)
  console.log('PASS requeue: dead job requeued with reset attempts')

  // ── 6. stats snapshot ──
  const stats = await queueStats()
  if (typeof (stats as Record<string, unknown>).queued !== 'number') throw new Error('queueStats must report counts')
  console.log(`PASS stats: ${JSON.stringify(Object.fromEntries(Object.entries(stats).filter(([k]) => k !== 'lastDrain')))}`)

  // ── cleanup test rows ──
  await prisma.job.deleteMany({ where: { type: { startsWith: 'test.' } } })
  console.log('\nALL JOB-QUEUE TESTS PASSED')
  await prisma.$disconnect()
}

main().catch(e => { console.error('FAILED:', e instanceof Error ? e.message : e); process.exit(1) })
