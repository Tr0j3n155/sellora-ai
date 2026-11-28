import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit, num, str } from '@/server/guard'
import { mapCampaign, json } from '@/server/serialize'
import type { AdCampaign } from '@/lib/aim/types'
import type { Prisma } from '@prisma/client'

/** POST /api/campaigns — create a campaign with ad sets + creatives (ads.create). Starts as draft/pending_approval. */
export async function POST(req: Request) {
  const g = await guard(req, 'ads.create')
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId
  const b = await readJson(req)
  const name = str(b.name).trim() || 'Untitled campaign'
  if (!b.platform) return fail(400, 'campaign_needs_platform')

  const id = `cmp-${Math.random().toString(36).slice(2, 10)}`
  const creatives = Array.isArray(b.creatives) ? b.creatives.slice(0, 8) : []
  const adSets = Array.isArray(b.adSetsDetail) ? b.adSetsDetail.slice(0, 8) : []

  const c = await db.adCampaign.create({ data: {
    id, workspaceId: wsId, name, platform: str(b.platform, 'meta_ads'),
    objective: str(b.objective, 'Conversions'),
    status: str(b.status, 'draft'), // AI-created campaigns land as pending_approval
    audience: b.audience ?? {}, dailyBudget: num(b.dailyBudget, 50), spend: 0,
    impressions: 0, reach: 0, clicks: 0, leads: 0, purchases: 0, revenue: 0,
    startDate: b.startDate ? new Date(String(b.startDate)) : null,
    structure: b.structure ?? { adSets: adSets.length || 1, adsPerSet: creatives.length || 2 },
    createdBy: str(b.createdBy, 'owner'),
    creatives: { create: creatives.map((cr: Record<string, unknown>, i: number) => ({
      id: `${id}-cr${i}`, workspaceId: wsId, name: str(cr.name, `Creative ${String.fromCharCode(65 + i)}`),
      imageId: cr.imageId != null ? String(cr.imageId) : null,
      palette: Array.isArray(cr.palette) ? cr.palette : ['#7C3AED', '#170024'], motif: str(cr.motif, '✦'),
      headline: str(cr.headline, name), primaryText: str(cr.primaryText), cta: str(cr.cta, 'Shop now'),
      audience: str(cr.audience), variant: ['A', 'B', 'C'][i] ?? 'A',
      metrics: cr.metrics ?? { impressions: 0, clicks: 0, conversions: 0 },
    })) },
    adSets: { create: adSets.map((as: Record<string, unknown>, i: number) => ({
      id: `${id}-as${i}`, workspaceId: wsId, name: str(as.name, `Ad set ${i + 1}`),
      audience: str(as.audience), dailyBudget: num(as.dailyBudget, num(b.dailyBudget, 50) / Math.max(1, adSets.length)), ads: num(as.ads, 2),
    })) },
  }, include: { adSets: true, creatives: true } })

  await writeAudit({ workspaceId: wsId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'ads', action: 'Created campaign', resource: name, req })
  return ok({ campaign: mapCampaign(c as unknown as Prisma.AdCampaignGetPayload<{ include: { adSets: true; creatives: true } }>) })
}
