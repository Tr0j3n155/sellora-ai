import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { llmAvailable } from '@/server/ai'
import { realtimeHealth } from '@/server/realtime'
import { integrationsStatus, paymentsMode, configFlags } from '@/server/config'
import { storageMode } from '@/server/storage'
import { queueStats } from '@/server/jobs'
import { workerState } from '@/server/worker-state'

const bootedAt = Date.now()

/** GET /api/health — liveness + dependency probe for load balancers / uptime checks. */
export async function GET() {
  let dbOk = false
  try {
    await db.$queryRaw`SELECT 1`
    dbOk = true
  } catch {
    dbOk = false
  }

  const dayAgo = new Date(Date.now() - 24 * 3600_000)
  const [liveAccounts, invalidAccounts, webhookRejected, webhookFailed] = await Promise.all([
    db.socialAccount.count({ where: { status: 'connected', connectionMode: 'live' } }).catch(() => -1),
    db.socialAccount.count({ where: { status: 'connected', connectionMode: 'live', healthStatus: 'invalid' } }).catch(() => -1),
    db.webhookEvent.count({ where: { receivedAt: { gte: dayAgo }, status: 'rejected' } }).catch(() => -1),
    db.webhookEvent.count({ where: { receivedAt: { gte: dayAgo }, status: { in: 'failed error'.split(' ') } } }).catch(() => -1),
  ])
  const queue = dbOk ? await queueStats().catch(() => null) : null
  const q = (queue ?? {}) as Record<string, unknown>

  return NextResponse.json({
    status: dbOk ? 'healthy' : 'degraded',
    uptimeSeconds: Math.round((Date.now() - bootedAt) / 1000),
    dependencies: { database: dbOk, llm: llmAvailable(), realtime: realtimeHealth().ok },
    realtime: realtimeHealth(),
    integrations: {
      live: integrationsStatus().filter(i => i.mode === 'live').map(i => i.platform),
      payments: paymentsMode().mode,
      liveAccounts,
      invalidTokenAccounts: invalidAccounts,
      webhooksLast24h: { rejected: webhookRejected, failed: webhookFailed },
    },
    storage: { mode: storageMode(), note: storageMode() === 's3' ? 'S3-compatible object storage configured' : 'local public/uploads fallback — set S3_* env for production' },
    queue: dbOk ? { queued: Number(q.queued ?? 0), running: Number(q.running ?? 0), dead: Number(q.dead ?? 0), oldestQueuedAt: (q.oldestQueuedAt as string | null) ?? null } : null,
    worker: workerState(),
    flags: configFlags(),
    version: '1.0.0',
  }, { status: dbOk ? 200 : 503 })
}
