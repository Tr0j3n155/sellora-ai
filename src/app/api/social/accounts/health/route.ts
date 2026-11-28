import { guard, ok } from '@/server/guard'
import { sweepWorkspaceHealth } from '@/server/social/connections'

// ─── Connection health sweep (POST /api/social/accounts/health) ──────────────
// Probes every connected account of the active workspace through its adapter
// (sandbox adapters answer deterministically; live adapters make one lightweight
// platform call each). Marks accounts healthy / degraded / invalid.

export async function POST(req: Request) {
  const g = await guard(req, 'integrations.view')
  if ('response' in g) return g.response

  const reports = await sweepWorkspaceHealth(g.ctx.workspaceId)
  return ok({ checked: reports.length, reports })
}
