// ─── Production configuration & integration mode registry ───────────────────
// Every third-party integration is env-gated: when real credentials exist the
// adapters talk to the live APIs; otherwise they run in sandbox mode using the
// deterministic in-app engine. Nothing crashes when env vars are missing — the
// product degrades honestly and the UI surfaces which mode is active.

export type IntegrationMode = 'live' | 'sandbox'

export interface IntegrationEnvSpec {
  platform: string
  label: string
  envVars: string[]
  mode: IntegrationMode
}

function modeOf(envVars: string[]): IntegrationMode {
  return envVars.every(v => !!process.env[v] && process.env[v]!.trim().length > 0) ? 'live' : 'sandbox'
}

const SPECS: Omit<IntegrationEnvSpec, 'mode'>[] = [
  { platform: 'instagram', label: 'Instagram (Meta Graph API)', envVars: ['META_APP_ID', 'META_APP_SECRET'] },
  { platform: 'facebook', label: 'Facebook Pages (Meta Graph API)', envVars: ['META_APP_ID', 'META_APP_SECRET'] },
  { platform: 'whatsapp', label: 'WhatsApp Business (Cloud API)', envVars: ['META_APP_ID', 'META_APP_SECRET'] },
  { platform: 'tiktok', label: 'TikTok for Business', envVars: ['TIKTOK_APP_ID', 'TIKTOK_APP_SECRET'] },
  { platform: 'snapchat', label: 'Snapchat (Snap Kit Login Kit)', envVars: ['SNAP_CLIENT_ID', 'SNAP_CLIENT_SECRET'] },
  { platform: 'x', label: 'X (Twitter) API v2 + OAuth 2.0 PKCE', envVars: ['X_API_KEY', 'X_API_SECRET'] },
  { platform: 'linkedin', label: 'LinkedIn Pages API', envVars: ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET'] },
]

export function integrationsStatus(): IntegrationEnvSpec[] {
  return SPECS.map(s => ({ ...s, mode: modeOf(s.envVars) }))
}

export function integrationMode(platform: string): IntegrationMode {
  const spec = SPECS.find(s => s.platform === platform.toLowerCase())
  return spec ? modeOf(spec.envVars) : 'sandbox'
}

export const paymentsMode = (): IntegrationEnvSpec => ({
  platform: 'stripe',
  label: 'Stripe Billing',
  envVars: ['STRIPE_SECRET_KEY'],
  mode: process.env.STRIPE_SECRET_KEY?.trim() ? 'live' : 'sandbox',
})

export const configFlags = () => ({
  cronSecretSet: !!process.env.CRON_SECRET?.trim(),
  webhookSecretSet: !!process.env.WEBHOOK_SECRET?.trim(),
  webhookVerifyTokenSet: !!process.env.WEBHOOK_VERIFY_TOKEN?.trim(),
  realtimeSecretSet: !!process.env.REALTIME_SECRET?.trim(),
  openAiCompatibleLlm: true, // z-ai-web-dev-sdk always available in this deployment
})

export const CRON_SECRET = () => process.env.CRON_SECRET ?? ''
export const WEBHOOK_SECRET = () => process.env.WEBHOOK_SECRET ?? ''
export const WEBHOOK_VERIFY_TOKEN = () => process.env.WEBHOOK_VERIFY_TOKEN ?? 'sellora-verify'
export const REALTIME_SECRET = () => process.env.REALTIME_SECRET ?? ''
export const REALTIME_PORT = () => Number(process.env.REALTIME_PORT ?? 3003)
export const REALTIME_EMIT_PORT = () => Number(process.env.REALTIME_EMIT_PORT ?? 3004)

/** Internal base URL for server-to-server calls (cron worker → Next API). */
export const INTERNAL_ORIGIN = () => process.env.INTERNAL_ORIGIN ?? 'http://localhost:3000'
