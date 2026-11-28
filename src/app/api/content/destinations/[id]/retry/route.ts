import { guard, ok, fail } from '@/server/guard'
import { retryDestination } from '@/server/social/publish'

// ─── Retry one publishing destination (POST /api/content/destinations/[id]/retry) ──
// Independent per-destination retry: other destinations of the same post are
// untouched. Idempotent-safe; unsupported capabilities keep returning the
// honest 'unsupported' result (never simulated as success).

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, 'content.publish')
  if ('response' in g) return g.response

  const outcome = await retryDestination({
    workspaceId: g.ctx.workspaceId,
    destinationId: id,
    actorId: g.ctx.user.id,
    actorName: g.ctx.user.name,
  })
  if (!outcome) return fail(404, 'not_found')
  return ok({ outcome })
}
