import { guard, ok } from '@/server/guard'
import { capabilitySummaries } from '@/server/social/capabilities'
import { ADAPTERS, modeFor } from '@/server/social/registry'
import { integrationsStatus, configFlags } from '@/server/config'
import { tokenEncryptionConfigured } from '@/server/social/crypto'

// ─── Capability matrix + deployment integration status (client-safe) ────────
// Serves the researched official capability matrix for the six core platforms
// and the deployment's live/sandbox mode per platform. No secrets included.

export async function GET(req: Request) {
  const g = await guard(req, 'integrations.view')
  if ('response' in g) return g.response

  const statuses = integrationsStatus()
  const envMode = Object.fromEntries(statuses.map(s => [s.platform, s.mode]))

  return ok({
    platforms: capabilitySummaries().map(cap => ({
      ...cap,
      adapterImplemented: !!ADAPTERS[cap.platform],
      deploymentMode: modeFor(cap.platform),
      envMode: envMode[cap.platform] ?? 'sandbox',
      webhookSignature: cap.webhooks.signature,
    })),
    config: {
      ...configFlags(),
      tokenEncryptionConfigured: tokenEncryptionConfigured(),
    },
  })
}
