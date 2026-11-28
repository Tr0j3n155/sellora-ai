import { NextResponse } from 'next/server'
import { getSessionUser } from '@/server/auth'
import { integrationsStatus, paymentsMode, configFlags } from '@/server/config'
import { realtimeHealth } from '@/server/realtime'
import { workerState } from '@/server/worker-state'

/** GET /api/config — session-gated runtime configuration surfaced to the UI (which integrations are live vs sandbox). */
export async function GET(req: Request) {
  const user = await getSessionUser(req)
  if (!user) return NextResponse.json({ error: 'authentication_required' }, { status: 401 })
  return NextResponse.json({
    integrations: integrationsStatus(),
    payments: paymentsMode(),
    flags: configFlags(),
    worker: workerState(),
    realtime: realtimeHealth(),
    webhookBase: '/api/webhooks',
  })
}
