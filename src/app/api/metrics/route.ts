import { db } from '@/lib/db'
import { queueStats } from '@/server/jobs'
import { storageMode } from '@/server/storage'
import { configFlags } from '@/server/config'
import { tokenEncryptionConfigured } from '@/server/social/crypto'

// GET /api/metrics — Prometheus text format. Machine-consumable monitoring:
// queue depth, job outcomes, webhook outcomes, publishing outcomes, DB facts.

export const dynamic = 'force-dynamic'

function authorized(req: Request): boolean {
  const secret = process.env.METRICS_SECRET?.trim()
  if (!secret) return true // sandbox deployment: open, localhost-only
  return req.headers.get('x-metrics-secret') === secret
}

function esc(v: unknown): string {
  return String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

export async function GET(req: Request) {
  if (!authorized(req)) return new Response('unauthorized', { status: 401 })
  try {
    const lines: string[] = []
    const g = (name: string, help: string, value: number, labels = '') => {
      lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} gauge`, `${name}${labels} ${value}`)
    }

    const dayAgo = new Date(Date.now() - 24 * 3600_000)

    // queue / jobs
    const stats = await queueStats()
    for (const status of ['queued', 'running', 'succeeded', 'failed', 'dead']) {
      g(`sellora_jobs_${status}`, `Jobs currently in ${status}`, stats[status] ?? 0)
    }
    if (stats.oldestQueuedAt) {
      g('sellora_jobs_oldest_queued_seconds', 'Age of the oldest queued job in seconds', Math.round((Date.now() - new Date(stats.oldestQueuedAt).getTime()) / 1000))
    }
    const deadSample = await db.job.findMany({ where: { status: 'dead' }, orderBy: { updatedAt: 'desc' }, take: 5, select: { type: true, lastError: true, updatedAt: true } })
    lines.push('# HELP sellora_dead_job_sample Recent dead-lettered jobs (seconds since last attempt)', '# TYPE sellora_dead_job_sample untyped')
    for (const j of deadSample) {
      const err = (j.lastError as { message?: string } | null)?.message ?? ''
      lines.push(`sellora_dead_job_sample{type="${esc(j.type)}",error="${esc(err.slice(0, 120))}"} ${Math.round((Date.now() - new Date(j.updatedAt).getTime()) / 1000)}`)
    }

    // webhooks (24 h)
    const webhookRows = await db.webhookEvent.groupBy({ by: ['status', 'sandbox'], _count: { _all: true }, where: { receivedAt: { gte: dayAgo } } })
    for (const r of webhookRows) {
      g('sellora_webhook_events_24h', 'Webhook events received in the last 24 h', r._count._all, `{status="${r.status}",sandbox="${r.sandbox}"}`)
    }

    // publishing (24 h)
    const destRows = await db.contentDestination.groupBy({ by: ['status', 'mode'], _count: { _all: true }, where: { lastAttemptAt: { gte: dayAgo } } })
    for (const r of destRows) {
      g('sellora_publish_destinations_24h', 'Publish destination attempts in the last 24 h', r._count._all, `{status="${r.status}",mode="${r.mode}"}`)
    }

    // domain counters
    const [accounts, liveAccounts, workspaces, members, contentToday, conversations] = await Promise.all([
      db.socialAccount.count({ where: { status: 'connected' } }),
      db.socialAccount.count({ where: { status: 'connected', connectionMode: 'live' } }),
      db.workspace.count(),
      db.membership.count({ where: { status: 'active' } }),
      db.contentItem.count({ where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
      db.conversation.count({ where: { status: 'open' } }),
    ])
    g('sellora_accounts_connected', 'Connected social accounts', accounts)
    g('sellora_accounts_live', 'Connected accounts with live OAuth tokens', liveAccounts)
    g('sellora_workspaces', 'Workspaces', workspaces)
    g('sellora_members_active', 'Active memberships', members)
    g('sellora_content_created_today', 'Content items created today', contentToday)
    g('sellora_conversations_open', 'Open conversations', conversations)

    // deployment facts
    const flags = configFlags()
    lines.push('# HELP sellora_deployment Deployment facts (info)', '# TYPE sellora_deployment untyped')
    lines.push(`sellora_deployment{storage="${storageMode()}",cronSecret="${flags.cronSecretSet}",webhookSecret="${flags.webhookSecretSet}",tokenEncryption="${tokenEncryptionConfigured()}",llm="${flags.openAiCompatibleLlm}"} 1`)

    return new Response(lines.join('\n') + '\n', { headers: { 'content-type': 'text/plain; version=0.0.4; charset=utf-8' } })
  } catch (e) {
    return new Response(`# metrics collection failed: ${e instanceof Error ? e.message : 'unknown'}\n`, { status: 500 })
  }
}
