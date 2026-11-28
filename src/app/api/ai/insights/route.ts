import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok } from '@/server/guard'
import { llmJson } from '@/server/ai'
import { mapInsight } from '@/server/serialize'
import { uid } from '@/lib/aim/engine'
import type { Insight } from '@/lib/aim/types'

/** POST /api/ai/insights — analyse live workspace data and up to 4 fresh insights (LLM, derived fallback). */
export async function POST(req: Request) {
  const g = await guard(req, 'analytics.view')
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId

  const [products, customers, orders, campaigns, metrics, content] = await Promise.all([
    db.product.findMany({ where: { workspaceId: wsId } }),
    db.customer.findMany({ where: { workspaceId: wsId } }),
    db.order.findMany({ where: { workspaceId: wsId }, orderBy: { date: 'desc' }, take: 30 }),
    db.adCampaign.findMany({ where: { workspaceId: wsId } }),
    db.metricDay.findMany({ where: { workspaceId: wsId }, orderBy: { date: 'asc' } }),
    db.contentItem.findMany({ where: { workspaceId: wsId }, orderBy: { createdAt: 'desc' }, take: 20 }),
  ])

  // derive fallback insights from the real numbers
  const fallback: Insight[] = []
  void 0
  const last = metrics.at(-1)
  const prev = metrics.at(-2)
  if (last && prev) {
    const revDelta = prev.revenue ? Math.round(((last.revenue - prev.revenue) / prev.revenue) * 100) : 0
    fallback.push({
      id: uid('ins'), type: (revDelta >= 0 ? 'win' : 'risk') as 'win' | 'risk',
      title: revDelta >= 0 ? `Revenue up ${revDelta}% day-over-day` : `Revenue down ${Math.abs(revDelta)}% day-over-day`,
      detail: `Yesterday closed at AED ${Math.round(last.revenue).toLocaleString()} across ${last.orders} orders.`,
      action: revDelta >= 0 ? 'Keep the momentum — schedule a promo post while engagement is warm.' : 'Check inventory and ad spend for leaks, then follow up with warm leads.',
      createdAt: new Date().toISOString(),
    })
  }
  const hotLeads = customers.filter(c => c.leadScore >= 75)
  if (hotLeads.length) {
    fallback.push({
      id: uid('ins'), type: 'opportunity' as const,
      title: `${hotLeads.length} lead${hotLeads.length > 1 ? 's' : ''} ready to buy now`,
      detail: `${hotLeads.slice(0, 3).map(c => c.name).join(', ')} score 75+ and asked about ${(hotLeads[0].productsDiscussed as string[] | undefined)?.length ? 'your products' : 'pricing'} recently.`,
      action: 'Send a WhatsApp follow-up with a limited-time offer before they go cold.',
      createdAt: new Date().toISOString(),
    })
  }
  const bestCampaign = campaigns.filter(c => c.clicks > 0).sort((a, b) => b.revenue / Math.max(1, b.spend) - a.revenue / Math.max(1, a.spend))[0]
  if (bestCampaign) {
    fallback.push({
      id: uid('ins'), type: 'recommendation' as const,
      title: `"${bestCampaign.name}" is your most efficient campaign`,
      detail: `ROAS ${(bestCampaign.revenue / Math.max(1, bestCampaign.spend)).toFixed(2)} on AED ${Math.round(bestCampaign.spend).toLocaleString()} spend.`,
      action: 'Ask the AI to raise the daily budget by 25% to capture more of the winning audience.',
      createdAt: new Date().toISOString(),
    })
  }

  const ai = await llmJson<{ insights: { type: string; title: string; detail: string; action: string }[] }>(
    `You are Aimee, an e-commerce growth analyst. Analyse this workspace snapshot and return 3-4 sharp insights.
JSON: {insights:[{type:"win"|"risk"|"opportunity"|"recommendation", title (max 10 words), detail (1-2 sentences with a number), action (1 sentence, concrete)}]}.
Snapshot: products=${products.length}, customers=${customers.length}, leads_75plus=${customers.filter(c => c.leadScore >= 75).length}, orders_30d=${orders.length}, revenue_30d=AED ${Math.round(orders.reduce((s, o) => s + o.total, 0)).toLocaleString()}, campaigns=${campaigns.map(c => `${c.name}(spend AED ${Math.round(c.spend)}, revenue AED ${Math.round(c.revenue)}, ${c.status})`).join('; ') || 'none'}, latest_metrics=${JSON.stringify(metrics.slice(-3))}, recent_content=${content.slice(0, 5).map(c => c.title).join('; ')}.`,
    'Give me my insights.',
    30_000,
  )

  let insights: Insight[] = fallback.slice(0, 4)
  if (ai?.insights && Array.isArray(ai.insights) && ai.insights.length) {
    insights = ai.insights.slice(0, 4).map(i => ({
      id: uid('ins'), type: (['win', 'risk', 'opportunity', 'recommendation'].includes(i.type) ? i.type : 'recommendation') as Insight['type'],
      title: i.title, detail: i.detail, action: i.action, createdAt: new Date().toISOString(),
    }))
  }

  // replace today's generated insights (keep the feed fresh, not endless)
  await db.insight.deleteMany({ where: { workspaceId: wsId, createdAt: { gte: new Date(Date.now() - 60_000) } } })
  for (const i of insights) {
    await db.insight.create({ data: {
      id: i.id, workspaceId: wsId, type: i.type, title: i.title, detail: i.detail, action: i.action,
    } })
  }
  const stored = await db.insight.findMany({ where: { workspaceId: wsId }, orderBy: { createdAt: 'desc' }, take: insights.length })
  return ok({ insights: stored.map(mapInsight), engine: ai?.insights ? 'llm' : 'derived' })
}
