import { db } from '@/lib/db'
import { emitRealtime } from '@/server/realtime'
import { writeAudit } from '@/server/guard'
import { mapNotification, mapContent } from '@/server/serialize'
import { ADAPTERS, accessTokenFor, adapterFor, appCredentialsFor, modeFor } from './registry'
import { canPublishPosts } from './capabilities'
import type { PublishContentInput } from './contract'
import { Prisma } from '@prisma/client'
import { decodeDataUrl, putMedia } from '@/server/storage'

// ─── Cross-platform publishing pipeline ──────────────────────────────────────
// One ContentItem fans out to N destinations (one per connected account).
// EVERY destination gets an independent result row (ContentDestination):
//   • one platform failing NEVER marks the whole post failed
//   • retries target a single destination and are idempotent-safe
//   • unsupported platform capabilities are recorded as 'unsupported' with the
//     honest reason — never simulated as success
//   • sandbox-mode results are labelled 'sandbox' so the UI can display them

interface DestinationSpec {
  accountId: string
  payload?: Record<string, unknown>
}

function contentToPublishInput(content: {
  title: string; caption: string; headline?: string | null; cta?: string | null
  hashtags: unknown; format: string
}, imageUrl?: string | null, videoUrl?: string | null, payload?: Record<string, unknown>, imageUrls?: string[]): PublishContentInput {
  return {
    title: content.title,
    caption: content.caption,
    headline: content.headline ?? undefined,
    cta: content.cta ?? undefined,
    hashtags: Array.isArray(content.hashtags) ? (content.hashtags as string[]) : [],
    format: content.format,
    imageUrl: imageUrl ?? undefined,
    videoUrl: videoUrl ?? undefined,
    imageUrls,
    payload,
  }
}

/**
 * Resolves a publicly fetchable URL for a generated image so PULL_FROM_URL
 * adapters (Instagram, TikTok) can actually pull the media. data: URIs are
 * uploaded to object storage once and the resulting URL is cached on the
 * GeneratedImage.externalUrl column; existing hosted URLs pass through.
 * Returns undefined when nothing publishable exists — adapters then fail
 * honestly instead of posting an unreachable URL.
 */
async function resolvePublicMediaUrl(workspaceId: string, image: { id: string; dataUrl: string | null; externalUrl: string | null } | null): Promise<string | undefined> {
  if (!image) return undefined
  if (image.externalUrl && !image.externalUrl.startsWith('data:')) return image.externalUrl
  if (image.dataUrl?.startsWith('data:')) {
    const decoded = decodeDataUrl(image.dataUrl)
    if (decoded) {
      try {
        const target = await putMedia(workspaceId, `image-${image.id}.png`, decoded.buffer, decoded.contentType)
        await db.generatedImage.update({ where: { id: image.id }, data: { externalUrl: target.url } }).catch(() => {})
        return target.url
      } catch (e) {
        console.error('[publish] media upload failed:', e instanceof Error ? e.message : e)
        return undefined
      }
    }
  }
  return undefined
}

/** Resolves additional carousel images (payload.carouselImages = generated-image ids) into public URLs. */
async function resolveCarouselImageUrls(workspaceId: string, payload: Record<string, unknown> | null | undefined): Promise<string[]> {
  const ids = Array.isArray(payload?.carouselImages) ? (payload!.carouselImages as unknown[]).slice(0, 10).map(String) : []
  if (!ids.length) return []
  const rows = await db.generatedImage.findMany({ where: { id: { in: ids }, workspaceId }, select: { id: true, dataUrl: true, externalUrl: true } })
  const urls: string[] = []
  for (const row of rows) {
    const url = await resolvePublicMediaUrl(workspaceId, row)
    if (url) urls.push(url)
  }
  return urls
}

export interface DestinationOutcome {
  destinationId: string
  accountId: string
  platform: string
  status: 'published' | 'failed' | 'unsupported' | 'skipped'
  mode: 'live' | 'sandbox'
  providerPostId?: string
  permalink?: string
  error?: { code: string; message: string; retryable: boolean; rateLimited?: boolean }
}

/** Publishes one content item to the given destination accounts (or all eligible connected accounts). */
export async function publishContentToDestinations(opts: {
  workspaceId: string
  contentId: string
  destinations?: DestinationSpec[] // omitted → fan out to the content's own account + default accounts
  actorId?: string
  actorName?: string
  immediate?: boolean // bypass scheduledAt gate
}): Promise<{ ok: boolean; outcomes: DestinationOutcome[]; content: unknown }> {
  const content = await db.contentItem.findFirst({ where: { id: opts.contentId, workspaceId: opts.workspaceId }, include: { destinations: true } })
  if (!content) throw new ObjectNotFoundError('content')

  const image = content.imageId
    ? (await db.generatedImage.findFirst({ where: { id: content.imageId, workspaceId: opts.workspaceId }, select: { id: true, dataUrl: true, externalUrl: true } }))
    : null
  const imageUrl = await resolvePublicMediaUrl(opts.workspaceId, image)

  // Resolve the destination set.
  let specs: DestinationSpec[] = opts.destinations ?? []
  if (!specs.length) {
    const accounts = await db.socialAccount.findMany({ where: { workspaceId: opts.workspaceId, disabled: false } })
    const eligible = accounts.filter(a => {
      if (a.id === content.accountId) return true
      const adapter = ADAPTERS[a.platform]
      return adapter && canPublishPosts(a.platform)
    })
    // Prefer the content's own account, then per-platform defaults, then first eligible per platform.
    const chosen = new Map<string, typeof accounts[number]>()
    const own = eligible.find(a => a.id === content.accountId)
    if (own) chosen.set(own.platform, own)
    for (const a of eligible) if (!chosen.has(a.platform) && a.isDefault) chosen.set(a.platform, a)
    for (const a of eligible) if (!chosen.has(a.platform)) chosen.set(a.platform, a)
    specs = [...chosen.values()].map(a => ({ accountId: a.id }))
  }

  const accounts = await db.socialAccount.findMany({ where: { workspaceId: opts.workspaceId, id: { in: specs.map(s => s.accountId) } } })
  const byId = new Map(accounts.map(a => [a.id, a]))

  const outcomes: DestinationOutcome[] = []

  for (const spec of specs) {
    const account = byId.get(spec.accountId)
    if (!account) continue
    const adapter = adapterFor(account.platform)

    const existing = content.destinations.find(d => d.accountId === account.id)
    if (existing && (existing.status === 'published') && !opts.immediate) {
      outcomes.push({ destinationId: existing.id, accountId: account.id, platform: account.platform, status: 'skipped', mode: existing.mode as 'live' | 'sandbox' })
      continue
    }

    // Unregisterable platform → honest unsupported record.
    if (!adapter) {
      const row = await upsertDestination(content.id, account.id, account.platform, opts.workspaceId, {
        status: 'unsupported',
        error: { code: 'unsupported', message: `No official API adapter is implemented for ${account.platform} yet.`, retryable: false },
        mode: account.connectionMode === 'live' ? 'live' : 'sandbox',
      })
      outcomes.push({ destinationId: row.id, accountId: account.id, platform: account.platform, status: 'unsupported', mode: row.mode as 'live' | 'sandbox', error: row.error as DestinationOutcome['error'] })
      continue
    }

    // Platform capability gate — the hard truth from the capability matrix.
    if (!canPublishPosts(account.platform)) {
      const cap = adapter.capability
      const row = await upsertDestination(content.id, account.id, account.platform, opts.workspaceId, {
        status: 'unsupported',
        error: {
          code: 'unsupported',
          message: `${cap.label} does not support organic publishing through its official API${account.platform === 'whatsapp' ? ' (messaging platform — use conversations instead)' : ''}.`,
          retryable: false,
        },
        mode: modeFor(account.platform),
      })
      outcomes.push({ destinationId: row.id, accountId: account.id, platform: account.platform, status: 'unsupported', mode: row.mode as 'live' | 'sandbox', error: row.error as DestinationOutcome['error'] })
      continue
    }

    // Disconnected account → failed destination, not a hard error.
    if (account.status !== 'connected' || account.disabled) {
      const row = await upsertDestination(content.id, account.id, account.platform, opts.workspaceId, {
        status: 'failed',
        error: { code: 'account_disconnected', message: `${account.handle} is not connected. Reconnect the account, then retry this destination.`, retryable: false },
        mode: modeFor(account.platform),
      })
      outcomes.push({ destinationId: row.id, accountId: account.id, platform: account.platform, status: 'failed', mode: row.mode as 'live' | 'sandbox', error: row.error as DestinationOutcome['error'] })
      continue
    }

    await db.contentDestination.updateMany({
      where: { contentId: content.id, accountId: account.id, status: { not: 'published' } },
      data: { status: 'publishing', lastAttemptAt: new Date() },
    }).catch(() => undefined)

    const token = accessTokenFor(account)
    const creds = appCredentialsFor(account.platform)
    const mode = modeFor(account.platform)
    const carouselUrls = await resolveCarouselImageUrls(opts.workspaceId, spec.payload)
    const input = contentToPublishInput(content, imageUrl, undefined, spec.payload, carouselUrls.length ? carouselUrls : undefined)
    const result = await adapter.publish({ account, token, content: input, ctx: creds, mode })

    const row = await upsertDestination(content.id, account.id, account.platform, opts.workspaceId, {
      status: result.ok ? 'published' : result.error?.code === 'unsupported' ? 'unsupported' : 'failed',
      providerPostId: result.providerPostId,
      permalink: result.permalink,
      error: result.error ?? null,
      mode: result.mode,
      attempts: (existing?.attempts ?? 0) + 1,
      publishedAt: result.ok ? new Date() : undefined,
    })

    outcomes.push({
      destinationId: row.id, accountId: account.id, platform: account.platform,
      status: row.status as DestinationOutcome['status'], mode: result.mode,
      providerPostId: result.providerPostId, permalink: result.permalink, error: result.error ?? undefined,
    })

    if (result.ok) {
      await db.socialAccount.update({ where: { id: account.id }, data: { contentPublished: { increment: 1 }, lastSync: new Date() } }).catch(() => {})
    }
  }

  // Roll up the content status: independent destinations, honest aggregate.
  const allRows = await db.contentDestination.findMany({ where: { contentId: content.id } })
  const publishedCount = allRows.filter(d => d.status === 'published').length
  const failedCount = allRows.filter(d => d.status === 'failed').length
  const unsupportedCount = allRows.filter(d => d.status === 'unsupported').length
  const actionable = publishedCount + failedCount
  let contentStatus: string
  if (allRows.length === 0) contentStatus = 'failed'
  else if (publishedCount === allRows.length) contentStatus = 'published'
  else if (publishedCount > 0 && (failedCount > 0 || unsupportedCount > 0)) contentStatus = 'partial'
  else if (failedCount > 0 && publishedCount === 0) contentStatus = 'failed'
  else contentStatus = 'published'
  if (actionable === 0 && unsupportedCount > 0) contentStatus = 'failed' // nothing publishable at all

  await db.contentItem.update({
    where: { id: content.id },
    data: {
      status: contentStatus,
      publishedAt: publishedCount > 0 ? (content.publishedAt ?? new Date()) : content.publishedAt,
    },
  })

  // fresh row set (with destinations) for the response
  const finalContent = await db.contentItem.findFirst({ where: { id: content.id }, include: { destinations: { orderBy: { createdAt: 'asc' } } } })
  const finalEngagement = finalContent?.status === 'published' || finalContent?.status === 'partial'
    ? (finalContent.engagement ?? { likes: 0, comments: 0, shares: 0, saves: 0, reach: 0 })
    : finalContent?.engagement

  // Realtime + notifications per destination (workspace-scoped fan-out)
  for (const o of outcomes) {
    emitRealtime(opts.workspaceId, 'destination:updated', { contentId: content.id, ...o })
  }
  emitRealtime(opts.workspaceId, 'content:updated', { id: content.id, status: contentStatus })
  const failed = outcomes.filter(o => o.status === 'failed')
  if (failed.length && publishedCount === 0) {
    const n = await db.notification.create({
      data: { workspaceId: opts.workspaceId, kind: 'publish_failed', title: `“${content.title}” failed to publish`, body: failed.map(f => `${f.platform}: ${f.error?.message ?? 'unknown error'}`).join(' · '), view: 'social' },
    })
    emitRealtime(opts.workspaceId, 'notification:new', n)
  } else if (publishedCount > 0) {
    const n = await db.notification.create({
      data: { workspaceId: opts.workspaceId, kind: 'content_published', title: `“${content.title}” is live`, body: `Published to ${publishedCount} destination${publishedCount === 1 ? '' : 's'}${failed.length ? ` — ${failed.length} failed destination${failed.length === 1 ? '' : 's'} can be retried` : ''}.`, view: 'social' },
    })
    emitRealtime(opts.workspaceId, 'notification:new', mapNotification(n))
  }

  if (opts.actorId) {
    await writeAudit({
      workspaceId: opts.workspaceId, actorId: opts.actorId, actorName: opts.actorName ?? 'Publishing', category: 'content',
      action: `Published content to ${publishedCount}/${outcomes.length} destinations`, resource: content.title,
      detail: outcomes.map(o => `${o.platform}: ${o.status}${o.error ? ` (${o.error.code})` : ''}`).join('; '),
      result: publishedCount > 0 ? 'success' : 'failure',
    }).catch(() => {})
  }

  return { ok: publishedCount > 0, outcomes, content: mapContent({ ...finalContent, engagement: finalEngagement }) }
}

/** Retries ONE destination (idempotent; safe to call repeatedly). */
export async function retryDestination(opts: { workspaceId: string; destinationId: string; actorId?: string; actorName?: string }): Promise<DestinationOutcome | undefined> {
  const dest = await db.contentDestination.findFirst({ where: { id: opts.destinationId, workspaceId: opts.workspaceId }, include: { content: true, account: true } })
  if (!dest) return undefined
  return (await publishContentToDestinations({
    workspaceId: opts.workspaceId,
    contentId: dest.contentId,
    destinations: [{ accountId: dest.accountId, payload: (dest.payload ?? undefined) as Record<string, unknown> | undefined }],
    actorId: opts.actorId,
    actorName: opts.actorName ?? 'Retry',
    immediate: true,
  })).outcomes[0]
}

/** Cron entry: publishes due scheduled content through the real pipeline. */
export async function publishDueContentViaAdapters(): Promise<{ posts: number; destinations: number }> {
  const due = await db.contentItem.findMany({
    where: { status: 'scheduled', scheduledAt: { lte: new Date() } },
    take: 25,
    orderBy: { scheduledAt: 'asc' },
  })
  let destinationCount = 0
  for (const post of due) {
    const res = await publishContentToDestinations({ workspaceId: post.workspaceId, contentId: post.id, immediate: true })
    destinationCount += res.outcomes.filter(o => o.status === 'published').length
  }
  return { posts: due.length, destinations: destinationCount }
}

async function upsertDestination(contentId: string, accountId: string, platform: string, workspaceId: string, data: {
  status: string; providerPostId?: string; permalink?: string; error?: DestinationOutcome['error'] | null
  mode: string; attempts?: number; publishedAt?: Date
}): Promise<{ id: string; error: unknown; mode: string; status: string }> {
  const payload: Prisma.ContentDestinationUpsertArgs = {
    where: { contentId_accountId: { contentId, accountId } },
    create: {
      workspaceId, contentId, accountId, platform,
      status: data.status, providerPostId: data.providerPostId, permalink: data.permalink,
      error: (data.error ?? undefined) as Prisma.InputJsonValue | undefined,
      mode: data.mode, attempts: data.attempts ?? 1, lastAttemptAt: new Date(),
      publishedAt: data.publishedAt,
    },
    update: {
      status: data.status, providerPostId: data.providerPostId ?? null, permalink: data.permalink ?? null,
      error: data.error == null ? Prisma.JsonNull : (data.error as Prisma.InputJsonValue),
      mode: data.mode, attempts: data.attempts ?? undefined, lastAttemptAt: new Date(),
      publishedAt: data.publishedAt ?? undefined,
    },
  }
  const row = await db.contentDestination.upsert(payload)
  return { id: row.id, error: row.error, mode: row.mode, status: row.status }
}

class ObjectNotFoundError extends Error {
  constructor(entity: string) { super(`${entity} not found in workspace scope`) }
}
