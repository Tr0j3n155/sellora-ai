// ─── Sellora cron worker ────────────────────────────────────────────────────
// Timer process: pings the Next.js /api/cron/tick endpoint every minute so
// scheduled content, follow-up sequences and metric rollups run without any
// user interaction. All business logic lives in the API route (single source
// of truth); this process only keeps time.

const TICK_MS = Number(process.env.TICK_MS ?? 60_000)
const ORIGIN = process.env.INTERNAL_ORIGIN ?? 'http://localhost:3000'
const HEALTH_PORT = Number(process.env.CRON_HEALTH_PORT ?? 3020)

function readEnvSecret(): string {
  if (process.env.CRON_SECRET) return process.env.CRON_SECRET
  try {
    const env = Bun.file('../.env')
    // fallback: parse the project .env relative to this folder
    return ''
  } catch { return '' }
}

// Parse ../../.env (project root) for CRON_SECRET / DATABASE_URL.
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

async function tick() {
  ticks++
  try {
    const res = await fetch(`${ORIGIN}/api/cron/tick`, {
      method: 'POST',
      headers: SECRET ? { 'x-cron-secret': SECRET } : {},
      signal: AbortSignal.timeout(120_000),
    })
    const body = await res.text()
    if (res.ok) {
      lastOk = Date.now()
      lastResult = body.slice(0, 300)
      console.log(`[cron] tick #${ticks} → ${res.status} ${body.slice(0, 200)}`)
    } else {
      console.error(`[cron] tick #${ticks} failed → ${res.status} ${body.slice(0, 200)}`)
    }
  } catch (e) {
    console.error(`[cron] tick #${ticks} error:`, e instanceof Error ? e.message : e)
  }
}

// first tick shortly after boot, then every TICK_MS
setTimeout(tick, 5_000)
setInterval(tick, TICK_MS)

Bun.serve({
  port: HEALTH_PORT,
  fetch(req) {
    const url = new URL(req.url)
    if (url.pathname === '/health') {
      return Response.json({ ok: true, ticks, lastOkAt: lastOk || null, lastResult, tickMs: TICK_MS })
    }
    return Response.json({ service: 'sellora-cron', ticks, lastOkAt: lastOk || null })
  },
})

console.log(`[cron] worker started — ticking ${ORIGIN}/api/cron/tick every ${TICK_MS / 1000}s (health on :${HEALTH_PORT})`)
