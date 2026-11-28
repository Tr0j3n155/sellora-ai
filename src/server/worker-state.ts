// ─── Worker heartbeat state (in-process, surfaced via /api/health & /api/config) ──

const g = globalThis as unknown as { __workerLastTick?: string; __workerLastSummary?: Record<string, number> }

export function markWorkerTick(summary: Record<string, number>) {
  g.__workerLastTick = new Date().toISOString()
  g.__workerLastSummary = summary
}

export function workerState() {
  return { lastTick: g.__workerLastTick ?? null, lastSummary: g.__workerLastSummary ?? null }
}
