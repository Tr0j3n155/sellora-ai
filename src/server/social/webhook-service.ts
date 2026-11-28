import { db } from '@/lib/db'
import { ingestEvent, type InboundEvent, type InboundEventKind } from '@/server/ingest'
import { ADAPTERS, appCredentialsFor } from './registry'
import type { NormalizedWebhookEvent } from './contract'

// ─── Webhook processing (verify-first, tenant-resolved, idempotent) ──────────
// The receiver never trusts a workspaceId from the wire: tenants are resolved
// by looking up which connected account (workspace + externalId) the platform
// event belongs to. Every event is persisted in WebhookEvent BEFORE processing
// (audit trail + dedup via platform-external event id unique constraint).

export interface ProcessOutcome {
  status: 'processed' | 'duplicate' | 'rejected' | 'ignored'
  kind?: string
  workspaceId?: string
  results?: unknown[]
  reason?: string
}

export async function processVerifiedEvents(opts: {
  platform: string
  events: NormalizedWebhookEvent[]
  signatureValid: boolean
  verified: boolean
  sandbox: boolean
}): Promise<ProcessOutcome[]> {
  const outcomes: ProcessOutcome[] = []

  for (const ev of opts.events) {
    // ── tenant resolution via connected account (never from the wire) ──
    let account = null as Awaited<ReturnType<typeof db.socialAccount.findFirst>> | null
    if (ev.accountExternalId) {
      account = await db.socialAccount.findFirst({
        where: { platform: opts.platform, externalId: ev.accountExternalId, status: { not: 'disconnected' } },
      })
    }

    // dedup + audit row (unique [platform, externalEventId] rejects replays)
    let eventRow
    try {
      eventRow = await db.webhookEvent.create({
        data: {
          platform: opts.platform,
          externalEventId: ev.externalEventId ?? null,
          signatureValid: opts.signatureValid,
          verified: opts.verified,
          sandbox: opts.sandbox,
          kind: ev.kind,
          workspaceId: account?.workspaceId ?? null,
          accountId: account?.id ?? null,
          payload: sanitizePayload(ev) as never,
          status: 'received',
        },
      })
    } catch {
      // unique constraint hit → replay/duplicate
      outcomes.push({ status: 'duplicate', kind: ev.kind, reason: 'event id already processed' })
      continue
    }

    if (!account) {
      await db.webhookEvent.update({ where: { id: eventRow.id }, data: { status: 'rejected', error: 'no connected account matches the event (tenant unresolved)', processedAt: new Date() } })
      outcomes.push({ status: 'rejected', kind: ev.kind, reason: 'tenant unresolved — event does not belong to a connected account' })
      continue
    }

    // ── event kinds the platform officially supports ──
    if (ev.kind === 'message.received' || ev.kind === 'comment.created') {
      const inbound: InboundEvent = {
        kind: ev.kind as InboundEventKind,
        workspaceId: account.workspaceId,
        platform: opts.platform,
        accountId: account.id,
        customer: ev.customer ?? { name: `${opts.platform} user` },
        text: ev.text ?? '',
        postId: ev.postId,
        at: ev.at,
      }
      try {
        const result = await ingestEvent(inbound)
        await db.webhookEvent.update({ where: { id: eventRow.id }, data: { status: 'processed', processedAt: new Date() } })
        outcomes.push({ status: 'processed', kind: ev.kind, workspaceId: account.workspaceId, results: [result] })
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'ingest failed'
        await db.webhookEvent.update({ where: { id: eventRow.id }, data: { status: 'failed', error: msg, processedAt: new Date() } })
        outcomes.push({ status: 'rejected', kind: ev.kind, reason: msg })
      }
    } else if (ev.kind === 'post.published' || ev.kind === 'post.failed') {
      // publishing completion callbacks (e.g. TikTok async render): update destination rows
      if (ev.postId && ev.externalEventId) {
        const dest = await db.contentDestination.findFirst({ where: { workspaceId: account.workspaceId, providerPostId: ev.postId } }).catch(() => null)
        if (dest && ev.kind === 'post.published') {
          await db.contentDestination.update({ where: { id: dest.id }, data: { status: 'published', publishedAt: new Date() } }).catch(() => {})
        }
      }
      await db.webhookEvent.update({ where: { id: eventRow.id }, data: { status: 'processed', processedAt: new Date() } })
      outcomes.push({ status: 'processed', kind: ev.kind, workspaceId: account.workspaceId })
    } else {
      await db.webhookEvent.update({ where: { id: eventRow.id }, data: { status: 'ignored', processedAt: new Date() } })
      outcomes.push({ status: 'ignored', kind: ev.kind, reason: 'event type has no processor' })
    }
  }

  return outcomes
}

/** Strips anything that could carry secrets from stored payloads. */
function sanitizePayload(ev: NormalizedWebhookEvent): Record<string, unknown> {
  return {
    kind: ev.kind,
    externalEventId: ev.externalEventId,
    accountExternalId: ev.accountExternalId,
    customer: ev.customer,
    text: ev.text ? ev.text.slice(0, 500) : undefined,
    postId: ev.postId,
    commentId: ev.commentId,
    at: ev.at,
  }
}

/** Verifies + parses a webhook for one platform using its adapter. */
export function verifyAndParseWebhook(opts: {
  platform: string
  headers: Record<string, string>
  rawBody: string
  query: URLSearchParams
}) {
  const adapter = ADAPTERS[opts.platform]
  if (!adapter) return undefined
  const ctx = appCredentialsFor(opts.platform)
  return adapter.verifyWebhook({ headers: opts.headers, rawBody: opts.rawBody, query: opts.query, ctx })
}
