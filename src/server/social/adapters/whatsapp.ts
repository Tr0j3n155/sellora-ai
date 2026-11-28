import { PLATFORM_CAPABILITIES } from '../capabilities'
import {
  type PlatformAdapter, type PublishResult,
  type WebhookVerification, type NormalizedWebhookEvent, type HealthResult, type ExternalAccount, type TokenSet,
  platformFetchJson, apiError,
} from '../contract'
import { safeEqualHex, hmacSha256Hex } from '../crypto'
import { NonRetryableJobError } from '@/server/jobs'

// ─── WhatsApp Business Cloud API adapter (Meta) ──────────────────────────────
// WhatsApp is a MESSAGING platform: there is no feed/publication concept, so
// publish() is honestly unsupported. Live messaging goes through
// POST /{phone-number-id}/messages (text, media, templates) and inbound
// events arrive via Meta webhooks (X-Hub-Signature-256 + hub.challenge).

const GRAPH = 'https://graph.facebook.com/v21.0'

function metaSig(secret: string, rawBody: string, header: string | undefined): boolean {
  if (!secret || !header) return false
  const expected = `sha256=${hmacSha256Hex(secret, rawBody)}`
  return safeEqualHex(header, expected)
}

export const whatsappAdapter: PlatformAdapter = {
  id: 'whatsapp',
  capability: PLATFORM_CAPABILITIES.whatsapp,
  webhookSecretEnv: ['META_APP_SECRET'],

  oauth: {
    authorizeUrl({ appId, redirectUri, state, scope }) {
      const u = new URL('https://www.facebook.com/v21.0/dialog/oauth')
      u.searchParams.set('client_id', appId)
      u.searchParams.set('redirect_uri', redirectUri)
      u.searchParams.set('state', state)
      u.searchParams.set('response_type', 'code')
      u.searchParams.set('scope', scope)
      return u.toString()
    },

    async exchangeCode({ code, appId, appSecret, redirectUri }): Promise<TokenSet> {
      const { status, body } = await platformFetchJson<{ access_token?: string; expires_in?: number; error?: { message?: string } }>(
        `${GRAPH}/oauth/access_token?client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&code=${encodeURIComponent(code)}&redirect_uri=${encodeURIComponent(redirectUri)}`,
      )
      if (!body?.access_token) throw new Error(body?.error?.message ?? `token exchange failed (HTTP ${status})`)
      return { accessToken: body.access_token, expiresIn: body.expires_in, tokenType: 'bearer' }
    },

    async extendToken({ accessToken, appId, appSecret }): Promise<TokenSet> {
      const { status, body } = await platformFetchJson<{ access_token?: string; expires_in?: number; error?: { message?: string } }>(
        `${GRAPH}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&fb_exchange_token=${encodeURIComponent(accessToken)}`,
      )
      if (!body?.access_token) throw new Error(body?.error?.message ?? `long-lived exchange failed (HTTP ${status})`)
      return { accessToken: body.access_token, expiresIn: body.expires_in, tokenType: 'bearer' }
    },

    async listAccounts({ accessToken }): Promise<ExternalAccount[]> {
      // List WABA-linked phone numbers (whatsapp_business_management scope).
      const wabas = await platformFetchJson<{ data?: { id: string; name?: string }[]; error?: { message?: string } }>(
        `${GRAPH}/me/businesses?fields=id,name&access_token=${encodeURIComponent(accessToken)}`,
      )
      const numbers: ExternalAccount[] = []
      for (const waba of wabas.body.data ?? []) {
        const pn = await platformFetchJson<{ data?: { id: string; display_phone_number?: string; verified_name?: string; quality_rating?: string }[] }>(
          `${GRAPH}/${waba.id}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating&access_token=${encodeURIComponent(accessToken)}`,
        )
        for (const p of pn.body.data ?? []) {
          numbers.push({
            externalId: p.id,
            accountName: p.verified_name ?? `WhatsApp ${p.display_phone_number ?? p.id}`,
            handle: p.display_phone_number ? `+${p.display_phone_number.replace(/\D/g, '')}` : `wa-${p.id}`,
          })
        }
      }
      return numbers
    },
  },

  verifyWebhook({ headers, rawBody, ctx }): WebhookVerification {
    const sig = headers['x-hub-signature-256'] ?? headers['X-Hub-Signature-256']
    if (!ctx.appSecret) return { ok: false, verified: false, sandbox: true, reason: 'META_APP_SECRET not configured — only internally-signed sandbox events are accepted' }
    if (!sig) return { ok: false, verified: false, sandbox: false, reason: 'missing x-hub-signature-256 header' }
    if (!metaSig(ctx.appSecret, rawBody, sig)) return { ok: false, verified: false, sandbox: false, reason: 'signature mismatch' }
    return { ok: true, verified: true, sandbox: false }
  },

  parseWebhook({ body }): NormalizedWebhookEvent[] {
    const events: NormalizedWebhookEvent[] = []
    const entries = Array.isArray(body.entry) ? (body.entry as Record<string, unknown>[]) : []
    for (const entry of entries) {
      const wabaId = typeof entry.id === 'string' ? entry.id : undefined
      const changes = Array.isArray(entry.changes) ? (entry.changes as Record<string, unknown>[]) : []
      for (const c of changes) {
        const value = (c.value ?? {}) as Record<string, unknown>
        const phoneId = typeof value['metadata'] === 'object' && value['metadata'] !== null
          ? String((value['metadata'] as Record<string, unknown>)['phone_number_id'] ?? '')
          : undefined
        const contacts = Array.isArray(value.contacts) ? (value.contacts as Record<string, unknown>[]) : []
        const messages = Array.isArray(value.messages) ? (value.messages as Record<string, unknown>[]) : []
        for (const m of messages) {
          const from = typeof m.from === 'string' ? m.from : undefined
          const type = typeof m.type === 'string' ? m.type : 'text'
          const textObj = (m.text as Record<string, unknown> | undefined)
          const text = typeof textObj?.body === 'string' ? textObj.body : `[${type} message]`
          const contact = contacts.find(ct => (ct.wa_id === from))
          const profile = (contact?.profile as Record<string, unknown> | undefined)
          events.push({
            kind: 'message.received',
            externalEventId: typeof m.id === 'string' ? m.id : `wa:${from}:${m.timestamp ?? ''}`,
            accountExternalId: phoneId ?? wabaId,
            customer: {
              name: typeof profile?.name === 'string' ? profile.name : `WhatsApp +${from ?? ''}`,
              phone: from ? `+${from}` : undefined,
              handle: from ? `wa-${from}` : undefined,
            },
            text,
            at: typeof m.timestamp === 'string' && /^\d+$/.test(m.timestamp) ? new Date(Number(m.timestamp) * 1000).toISOString() : undefined,
          })
        }
      }
    }
    return events
  },

  async publish({ account, mode }): Promise<PublishResult> {
    // WhatsApp has no publishing surface — honest refusal for both modes.
    return {
      ok: false,
      mode,
      error: {
        code: 'unsupported',
        message: 'WhatsApp is a messaging platform — there is no public feed/post concept. Use messaging (templates, conversations) instead; publishing is unavailable for connected WhatsApp accounts.',
        retryable: false,
      },
    }
  },

  async sendMessage({ account, token, message, mode }) {
    if (mode === 'sandbox' || !token) {
      return { ok: true, mode: 'sandbox', providerMessageId: `sbx-wa-${Date.now().toString(36)}` }
    }
    try {
      const phoneId = account.externalId ?? account.id
      const { status, body } = await platformFetchJson<{ messages?: { id: string }[]; error?: { message?: string } }>(
        `${GRAPH}/${phoneId}/messages`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ messaging_product: 'whatsapp', to: message.to.replace(/\D/g, ''), type: 'text', text: { body: message.text } }),
        },
      )
      const mid = body?.messages?.[0]?.id
      if (!mid) return { ok: false, mode: 'live', error: apiError(status, body?.error?.message ?? 'send failed') }
      return { ok: true, mode: 'live', providerMessageId: mid }
    } catch (e) {
      return { ok: false, mode: 'live', error: { code: 'network_error', message: e instanceof Error ? e.message : 'network failure', retryable: true } }
    }
  },

  async fetchInsights({ account, token, mode }) {
    if (mode !== 'live' || !token) return { skipped: true, reason: 'sandbox mode — insights are never fabricated' }
    const wabaId = account.wabaId
    if (!wabaId) {
      // Conversation analytics requires a WABA id; the phone-number connection
      // alone cannot query it. Honest skip rather than fabricated metrics.
      return { skipped: true, reason: 'conversation analytics requires a linked WABA id — set one with PATCH /api/integrations/{accountId} { action: "set-waba", wabaId }' }
    }
    try {
      // Official conversation-based pricing analytics on the WABA node
      // (WhatsApp Business Account > conversation_analytics), daily buckets
      // for the trailing 7 days. Requires whatsapp_business_messaging permission
      // on the system user token that owns the WABA.
      const end = Math.floor(Date.now() / 1000)
      const start = end - 7 * 24 * 3600
      const { status, body } = await platformFetchJson<{
        conversation_analytics?: { data?: { data_points?: { start?: number; end?: number; conversation?: number; conversation_direction?: string; conversation_type?: string; cost?: number }[] }[] }
        error?: { message?: string; code?: number; type?: string }
      }>(
        `${GRAPH}/${wabaId}?fields=conversation_analytics.start(${start}).end(${end}).granularity(DAILY)&access_token=${encodeURIComponent(token)}`,
      )
      if (status !== 200) {
        if (body?.error?.code === 190) throw new NonRetryableJobError('whatsapp token invalid')
        return { skipped: true, reason: body?.error?.message ?? `conversation analytics HTTP ${status} (requires whatsapp_business_messaging permission on the WABA)` }
      }
      const points = body?.conversation_analytics?.data?.[0]?.data_points ?? []
      let conversations = 0, incoming = 0, outgoing = 0
      const byType: Record<string, number> = {}
      for (const pt of points) {
        const n = pt.conversation ?? 0
        conversations += n
        if (pt.conversation_direction === 'USER_INITIATED') incoming += n
        if (pt.conversation_direction === 'BUSINESS_INITIATED') outgoing += n
        if (pt.conversation_type) byType[pt.conversation_type] = (byType[pt.conversation_type] ?? 0) + n
      }
      if (!points.length) return { skipped: true, reason: 'no conversation buckets in the last 7 days for this WABA (analytics appear after the first conversations)' }
      return { metrics: { conversations, incoming, outgoing, raw: { conversationTypes: byType, wabaId, windowDays: 7 } } }
    } catch (e) {
      if (e instanceof NonRetryableJobError) throw e
      throw new Error(`whatsapp conversation analytics: ${e instanceof Error ? e.message : String(e)}`)
    }
  },

  async healthCheck({ account, token, mode }): Promise<HealthResult> {
    if (mode === 'sandbox' || !token) {
      return { ok: true, state: 'healthy', detail: `Sandbox adapter: simulated healthy connection for ${account.handle}` }
    }
    const phoneId = account.externalId ?? account.id
    const { status, body } = await platformFetchJson<{ id?: string; display_phone_number?: string; error?: { message?: string; code?: number } }>(
      `${GRAPH}/${phoneId}?fields=id,display_phone_number&access_token=${encodeURIComponent(token)}`,
    )
    if (status === 200 && body?.id) return { ok: true, state: 'healthy', detail: `Token verified for +${body.display_phone_number ?? phoneId}` }
    if (status === 401 || body?.error?.code === 190) return { ok: false, state: 'invalid', detail: 'Token rejected (code 190) — reconnect the account' }
    return { ok: false, state: 'degraded', detail: body?.error?.message ?? `Graph API returned HTTP ${status}` }
  },
}
