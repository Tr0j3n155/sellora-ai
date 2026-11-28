import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { db } from '@/lib/db'
import { PLATFORM_CAPABILITIES } from '@/server/social/capabilities'

// ─── Platform approval readiness (workspace-scoped) ──────────────────────────
// GET  — lists one row per (platform × approval item), auto-seeding from the
//        official capability matrix on first call (status 'not_started').
// PUT  — updates one row's status ({ id, status, notes? }).

const STATUSES = ['not_started', 'submitted', 'approved', 'blocked'] as const
type Status = (typeof STATUSES)[number]

/** Approval gates that are not plain OAuth scopes (business/tier/account gates). */
const NON_SCOPE_ITEMS: Record<string, { item: string; kind: string }[]> = {
  facebook: [{ item: 'Meta Business verification (advanced access)', kind: 'business_verification' }],
  instagram: [{ item: 'Business/Creator account linked to a Facebook Page', kind: 'account_requirement' }],
  tiktok: [{ item: 'TikTok app audit (lifts SELF_ONLY restriction on Direct Post)', kind: 'app_review' }],
  snapchat: [{ item: 'Snap Kit app approval (identity only — organic publishing is unsupported)', kind: 'app_review' }],
  x: [{ item: 'X developer project + paid tier (Basic+ for DMs & Account Activity)', kind: 'developer_tier' }],
  whatsapp: [{ item: 'Meta Business verification + WABA + Embedded Signup', kind: 'business_verification' }],
}

async function ensureSeeded(workspaceId: string) {
  const existing = await db.platformApproval.count({ where: { workspaceId } })
  if (existing > 0) return
  const rows: { workspaceId: string; platform: string; item: string; kind: string }[] = []
  for (const cap of Object.values(PLATFORM_CAPABILITIES)) {
    if (cap.tier !== 'core') continue
    for (const scope of cap.oauthScopes) {
      rows.push({ workspaceId, platform: cap.platform, item: scope, kind: 'app_review' })
    }
    for (const extra of NON_SCOPE_ITEMS[cap.platform] ?? []) {
      rows.push({ workspaceId, platform: cap.platform, item: extra.item, kind: extra.kind })
    }
  }
  await db.platformApproval.createMany({ data: rows as never }).catch(() => { /* concurrent seed race — harmless */ })
}

export async function GET(req: Request) {
  const g = await guard(req, 'integrations.connect')
  if ('response' in g) return g.response
  await ensureSeeded(g.ctx.workspaceId)
  const rows = await db.platformApproval.findMany({ where: { workspaceId: g.ctx.workspaceId }, orderBy: [{ platform: 'asc' }, { kind: 'asc' }, { item: 'asc' }] })
  return ok({ approvals: rows })
}

export async function PUT(req: Request) {
  const g = await guard(req, 'integrations.connect')
  if ('response' in g) return g.response
  const b = await readJson<{ id?: string; status?: string; notes?: string }>(req)
  const id = String(b.id ?? '')
  const status = String(b.status ?? '') as Status
  if (!STATUSES.includes(status)) return fail(400, 'invalid_status', { allowed: STATUSES })
  const row = await db.platformApproval.findUnique({ where: { id } })
  if (!row || row.workspaceId !== g.ctx.workspaceId) return fail(404, 'approval_not_found')
  const updated = await db.platformApproval.update({
    where: { id },
    data: { status, notes: b.notes != null ? String(b.notes).slice(0, 500) : undefined, updatedById: g.ctx.user.id },
  })
  await writeAudit({
    workspaceId: g.ctx.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name,
    category: 'integrations', action: `Approval status → ${status}`, resource: `${row.platform} · ${row.item}`, req,
  })
  return ok({ approval: updated })
}
