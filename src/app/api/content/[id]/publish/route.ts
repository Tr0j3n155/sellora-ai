import { guard, ok, fail, readJson } from '@/server/guard'
import { db } from '@/lib/db'
import { publishContentToDestinations, type DestinationOutcome } from '@/server/social/publish'

// ─── Cross-platform publish (POST /api/content/[id]/publish) ─────────────────
// Body: { destinations?: [{ accountId, payload? }] } — omitted → fan out to the
// content's own account + per-platform defaults. Every destination receives an
// INDEPENDENT result: one platform failing never marks the whole post failed.

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g0 = await guard(req, 'content.publish')
  if ('response' in g0) return g0.response

  const existing = await db.contentItem.findFirst({ where: { id, workspaceId: g0.ctx.workspaceId }, select: { id: true, status: true, workspaceId: true } })
  if (!existing) return fail(404, 'not_found')

  const b = await readJson<{ destinations?: { accountId?: string; payload?: Record<string, unknown> }[] }>(req)
  const destinations = Array.isArray(b.destinations)
    ? b.destinations.filter(d => typeof d.accountId === 'string' && d.accountId.length > 0).map(d => ({ accountId: String(d.accountId), payload: d.payload }))
    : undefined

  try {
    const result = await publishContentToDestinations({
      workspaceId: g0.ctx.workspaceId,
      contentId: id,
      destinations,
      actorId: g0.ctx.user.id,
      actorName: g0.ctx.user.name,
    })
    const outcomes = result.outcomes
    const published = outcomes.filter(o => o.status === 'published').length
    const failed = outcomes.filter(o => o.status === 'failed')
    const unsupported = outcomes.filter(o => o.status === 'unsupported')
    const skipped = outcomes.filter(o => o.status === 'skipped')
    // authoritative aggregate = the content row status computed from ALL
    // destination rows (skipped destinations never count as failures)
    const aggregate = (result.content as { status?: string })?.status ?? (published > 0 ? 'published' : failed.length ? 'failed' : 'pending')
    return ok({
      content: result.content,
      outcomes,
      summary: {
        total: outcomes.length,
        published,
        failed: failed.length,
        unsupported: unsupported.length,
        skipped: skipped.length,
        aggregate,
      },
      partialSuccess: published > 0 && failed.length > 0,
    })
  } catch (e) {
    console.error('[publish] failed:', e instanceof Error ? e.message : e)
    return fail(500, 'publish_failed')
  }
}
