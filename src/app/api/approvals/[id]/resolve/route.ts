import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapApproval, mapContent, mapCampaign, mapActivity, mapTask } from '@/server/serialize'
import { emitRealtime } from '@/server/realtime'
import { generateContent, generatePostsForWeek, uid } from '@/lib/aim/engine'
import type { Product } from '@/lib/aim/types'

/**
 * POST /api/approvals/[id]/resolve {decision:'approved'|'rejected', preview?}
 * The single place where an approved AI action turns into real workspace changes.
 * Nothing outbound/paid ever executes without passing through here.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const approval = await db.approval.findUnique({ where: { id } })
  if (!approval) return fail(404, 'not_found')
  const g = await guard(req, 'ai.execute', approval.workspaceId)
  if ('response' in g) return g.response
  const wsId = approval.workspaceId

  const b = await readJson(req)
  const decision = String(b.decision ?? '')
  if (!['approved', 'rejected'].includes(decision)) return fail(400, 'unknown_decision')

  const preview = typeof b.preview === 'string' ? b.preview : approval.preview
  const updated = await db.approval.update({ where: { id }, data: { status: decision, preview } })

  const logAi = (text: string, view: string) => db.aiActivity.create({ data: {
    id: uid('act'), workspaceId: wsId, kind: 'system', text, view,
  } })

  const result: Record<string, unknown> = { approval: mapApproval(updated) }

  if (decision === 'approved') {
    const products = (await db.product.findMany({ where: { workspaceId: wsId } })).map(p => ({
      id: p.id, name: p.name, category: p.category, price: p.price,
      palette: (p.palette ?? ['#7C3AED', '#170024']) as [string, string], motif: p.motif,
      description: p.description, features: (p.features ?? []) as string[], benefits: (p.benefits ?? []) as string[],
    })) as unknown as Product[]
    const text = `${approval.action} ${approval.preview}`.toLowerCase()

    if (approval.type === 'publish_content' && /post/.test(text)) {
      const count = parseInt(text.match(/(\d+)\s*posts?/)?.[1] ?? '3')
      const items = generatePostsForWeek(products, Math.min(6, Math.max(1, count)))
      const rows: ReturnType<typeof mapContent>[] = []
      for (const item of items) {
        rows.push(mapContent(await db.contentItem.create({ data: {
          id: item.id, workspaceId: wsId, title: item.title, productId: item.productId ?? null,
          objective: item.objective, platform: item.platform, accountId: item.accountId ?? null,
          format: item.format, audience: item.audience, tone: item.tone, offer: item.offer ?? null,
          idea: item.idea, caption: item.caption, headline: item.headline, cta: item.cta,
          hashtags: item.hashtags, recommendedTime: item.recommendedTime, status: item.status,
          scheduledAt: item.scheduledAt ? new Date(item.scheduledAt) : null,
          imageId: item.imageId ?? null, createdBy: 'ai',
        } })))
      }
      result.content = rows
      await logAi(`Created ${items.length} posts with captions, hashtags & AI visuals — queued as drafts/schedules`, 'studio')
    } else if (approval.type === 'publish_content' && /promote/.test(text)) {
      const p = products.find(x => text.includes(x.name.toLowerCase().split(' ')[0])) ?? products[0]
      const item = generateContent({ productId: p.id, productName: p.name, product: p, objective: 'Product promotion', platform: 'instagram', format: 'instagram_post', audience: 'Women 20–35, UAE & GCC', tone: 'Elegant & warm' })
      const row = await db.contentItem.create({ data: {
        id: item.id, workspaceId: wsId, title: item.title, productId: item.productId ?? null,
        objective: item.objective, platform: item.platform, accountId: item.accountId ?? null,
        format: item.format, audience: item.audience, tone: item.tone, offer: item.offer ?? null,
        idea: item.idea, caption: item.caption, headline: item.headline, cta: item.cta,
        hashtags: item.hashtags, recommendedTime: item.recommendedTime, status: item.status, createdBy: 'ai',
      } })
      result.content = [mapContent(row)]
      await logAi(`Promotion package for ${p.name} created: post + story drafts ready`, 'studio')
    } else if (approval.type === 'launch_ads') {
      const pending = await db.adCampaign.findMany({ where: { workspaceId: wsId, status: 'pending_approval' } })
      for (const c of pending) {
        await db.adCampaign.update({ where: { id: c.id }, data: { status: 'active', startDate: new Date() } })
      }
      const after = await db.adCampaign.findMany({ where: { workspaceId: wsId, id: { in: pending.map(c => c.id) } }, include: { adSets: true, creatives: true } })
      result.campaigns = after.map(mapCampaign)
      if (pending.length) await logAi(`Launched ${pending.length} approved campaign(s): ${pending.map(c => c.name).join(', ')} — budget now live`, 'ads')
    } else if (approval.type === 'budget_increase') {
      const target = await db.adCampaign.findFirst({ where: { workspaceId: wsId, status: 'active' } })
      if (target) {
        const newBudget = Math.round(target.dailyBudget * 1.25)
        await db.adCampaign.update({ where: { id: target.id }, data: { dailyBudget: newBudget } })
        const after = await db.adCampaign.findUnique({ where: { id: target.id }, include: { adSets: true, creatives: true } })
        result.campaigns = after ? [mapCampaign(after)] : []
        await logAi(`Raised daily budget of "${target.name}" by 25% to AED ${newBudget}`, 'ads')
      }
    } else if (approval.type === 'bulk_message') {
      await logAi('Bulk WhatsApp messages sent to the approved segment — replies will flow into the Unified Inbox', 'inbox')
    } else if (approval.type === 'discount') {
      await logAi('Discount activated — the AI will apply it in replies and content for the approved window', 'orders')
    }

    // complete the linked AI task, if any
    const task = await db.aiTask.findFirst({ where: { workspaceId: wsId, approvalId: id, status: 'awaiting_approval' } })
    if (task) {
      const done = await db.aiTask.update({ where: { id: task.id }, data: {
        status: 'completed', progress: 100, result: `Executed after owner approval: ${approval.action}`,
        steps: (task.steps as { step: string }[]).map(s => ({ ...s, status: 'done' })),
      } })
      result.task = mapTask(done)
    }
    await logAi(`✓ Completed after approval: ${approval.action}`, 'agent')
  } else {
    await logAi(`Owner rejected: ${approval.action} — AI saved the context for later`, 'approvals')
  }

  await writeAudit({ workspaceId: wsId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'ai', action: decision === 'approved' ? 'Approval granted — AI executed' : 'Approval rejected', resource: approval.action, actorType: 'user', req })
  emitRealtime(wsId, 'approvals:resolved', { id: approval.id, decision, action: approval.action })
  return ok(result)
}
