// ─── Sellora dedicated background worker ─────────────────────────────────────
// Drains the durable job queue on a short interval by pinging the Next.js
// /api/jobs/tick endpoint (retries, backoff, dedup, dead-letter live there).
// The 1-minute cron mini-service keeps its full tick (publishing, follow-ups,
// rollups); this worker only makes queued jobs start within seconds.
// All business logic lives in the API route (single source of truth).

const TICK_MS = Number(process.env.WORKER_TICK_MS ?? 15_000)
const ORIGIN = process.env.INTERNAL_ORIGIN ?? 'http://localhost:3000'
const HEALTH_PORT = Number(process.env.WORKER_HEALTH_PORT ?? 3021)

// Parse ../../.env (project root) for CRON_SECRET.
async function loadRootEnv(): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  try {
    const text = await Bun.file(new URL('../../.env', import.meta.url)).text()
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m) out[m[1]] = m[2]
    }
  } catch { /* no .env — fine in sandbox-open mode */ }
  return out
}

const env = await loadRootEnv()
const SECRET = process.env.CRON_SECRET ?? env.CRON_SECRET ?? ''

let lastOk = 0
let lastResult = ''
let ticks = 0
let consecutiveFailures = 0

async function tick() {
  ticks++
  try {
    const res = await fetch(`${ORIGIN}/api/jobs/tick`, {
      method: 'POST',
      headers: SECRET ? { 'x-cron-secret': SECRET } : {},
      signal: AbortSignal.timeout(120_000),
    })
    const body = await res.text()
    if (res.ok) {
      lastOk = Date.now()
      lastResult = body.slice(0, 300)
      consecutiveFailures = 0
      if (ticks % 20 === 1) console.log(`[worker] tick #${ticks} → ${res.status} ${body.slice(0, 200)}`)
    } else {
      consecutiveFailures++
      console.error(`[worker] tick #${ticks} failed → ${res.status} ${body.slice(0, 200)}`)
    }
  } catch (e) {
    consecutiveFailures++
    console.error(`[worker] tick #${ticks} error:`, e instanceof Error ? e.message : e)
  }
}

setTimeout(tick, 3_000)
setInterval(tick, TICK_MS)

Bun.serve({
  port: HEALTH_PORT,
  fetch(req) {
    const url = new URL(req.url)
    if (url.pathname === '/health') {
      return Response.json({ ok: consecutiveFailures < 5, ticks, lastOkAt: lastOk || null, lastResult, tickMs: TICK_MS, consecutiveFailures })
    }
    return Response.json({ service: 'sellora-worker', ticks, lastOkAt: lastOk || null })
  },
})

console.log(`[worker] started — draining ${ORIGIN}/api/jobs/tick every ${TICK_MS / 1000}s (health on :${HEALTH_PORT})`)
