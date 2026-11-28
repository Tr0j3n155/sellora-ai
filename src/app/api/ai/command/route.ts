import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { llmJson } from '@/server/ai'
import { parseCommand, taskFromCommand, uid, type ParsedCommand } from '@/lib/aim/engine'
import { mapApproval, mapTask, mapActivity } from '@/server/serialize'
import type { Product } from '@/lib/aim/types'

const INTENT_PERMISSION: Record<string, string> = {
  create_posts: 'content.create',
  promote_product: 'content.create',
  campaign_social: 'content.create',
  generate_image: 'content.create',
  ad_campaign: 'ads.create',
  whatsapp_campaign: 'conversations.reply',
  reply_price_comments: 'conversations.reply',
  follow_ups: 'automations.manage',
  sales_report: 'analytics.view',
  ready_to_buy: 'analytics.view',
}

const APPROVAL_TYPE: Record<string, string> = {
  create_posts: 'publish_content',
  promote_product: 'publish_content',
  ad_campaign: 'launch_ads',
  whatsapp_campaign: 'bulk_message',
  follow_ups: 'bulk_message',
}

/**
 * POST /api/ai/command {command}
 * Real AI: an LLM turns the natural-language command into a structured plan
 * (fallback: deterministic parser). The AI is subject to the caller's
 * workspace permissions — it refuses and explains when the user lacks them,
 * and outbound/paid intents become approval requests instead of executing.
 */
export async function POST(req: Request) {
  const g = await guard(req, 'ai.execute')
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId
  const b = await readJson(req)
  const command = String(b.command ?? '').trim()
  if (!command) return fail(400, 'empty_command')

  const products = await db.product.findMany({ where: { workspaceId: wsId } })
  const productsLite = products.map(p => ({ id: p.id, name: p.name, category: p.category, price: p.price, palette: (p.palette ?? ['#7C3AED', '#170024']) as [string, string], motif: p.motif })) as unknown as Product[]

  // 1) understand the command — real LLM first, deterministic engine as fallback
  const fallback = parseCommand(command, productsLite)
  const aiParsed = await llmJson<Partial<ParsedCommand>>(`You are Aimee, the AI marketing & sales employee of an e-commerce workspace. Classify the owner's command into a structured plan.
Available products: ${productsLite.map(p => `${p.id}: ${p.name}`).join('; ') || 'none yet'}.
Possible intents: create_posts, promote_product, campaign_social, reply_price_comments, follow_ups, ad_campaign, sales_report, ready_to_buy, whatsapp_campaign, generate_image, general.
requiresApproval must be true when the command would publish content, send messages to customers, spend money on ads, or create discounts.
Return JSON: {intent, productName?, count?, summary (one sentence), steps: [{step}], result (expected outcome, one sentence)}.`, command, 25_000)

  const parsed: ParsedCommand = aiParsed && aiParsed.intent && Array.isArray(aiParsed.steps) && aiParsed.steps.length > 0
    ? {
        intent: fallback.intent === 'general' && !(aiParsed.intent in INTENT_PERMISSION) ? 'general' : (aiParsed.intent as ParsedCommand['intent']),
        productName: aiParsed.productName ?? fallback.productName,
        count: typeof aiParsed.count === 'number' ? aiParsed.count : fallback.count,
        requiresApproval: fallback.requiresApproval,
        summary: aiParsed.summary ?? fallback.summary,
        steps: aiParsed.steps.slice(0, 8).map(s => ({ step: String(s.step ?? s), status: 'pending' as const })),
        result: aiParsed.result ?? fallback.result,
      }
    : fallback

  // 2) permission gate — the AI never bypasses workspace permissions
  const requiredPerm = INTENT_PERMISSION[parsed.intent] ?? 'ai.execute'
  if (!g.ctx.can(requiredPerm)) {
    const roleName = g.ctx.role.name
    const refused = `I can't do that. This action needs the "${requiredPerm}" permission, and your role (${roleName}) doesn't include it. Ask a workspace admin or the owner.`
    await writeAudit({ workspaceId: wsId, actorId: 'ai', actorName: 'Aimee (AI Employee)', actorType: 'ai', aiAgent: 'Aimee', category: 'ai', action: 'AI command refused — missing permission', resource: command.slice(0, 80), detail: `Required: ${requiredPerm}`, result: 'denied', req })
    const act = await db.aiActivity.create({ data: { id: uid('act'), workspaceId: wsId, kind: 'system', text: `AI refused command "${command}" — missing permission ${requiredPerm}`, view: 'agent' } })
    return ok({ parsed: { ...parsed, refused }, activity: mapActivity(act), refused: true, requiredPermission: requiredPerm })
  }

  // 3) approval gate — outbound/paid intents wait for a human decision
  const approvalType = APPROVAL_TYPE[parsed.intent]
  let approvalRow: Awaited<ReturnType<typeof db.approval.create>> | null = null
  if (parsed.requiresApproval && approvalType) {
    // real LLM writes the preview for content intents so the owner approves actual copy
    let preview = parsed.steps.map(s => `• ${s.step}`).join('\n')
    if (['create_posts', 'promote_product'].includes(parsed.intent)) {
      const product = parsed.productName ? products.find(p => p.name.toLowerCase().includes(parsed.productName!.toLowerCase().split(' ')[0])) : undefined
      const draft = await llmJson<{ headline: string; caption: string; hashtags: string[] }>(`You are Aimee, writing social copy for ${product ? `"${product.name}" (${product.description.slice(0, 120)})` : 'the workspace'} in the brand's voice. Return JSON {headline, caption (max 60 words), hashtags: [5 tags]}.`, `Write an Instagram post: intent "${parsed.intent}", product "${parsed.productName ?? '—'}".`, 20_000)
      if (draft?.caption) {
        preview = `• Headline: ${draft.headline}\n• Caption: ${draft.caption}\n• Hashtags: ${draft.hashtags?.join(' ') ?? ''}\n• Scheduled across the week at peak engagement windows`
      }
    }
    approvalRow = await db.approval.create({ data: {
      id: uid('apr'), workspaceId: wsId, type: approvalType, action: parsed.summary,
      reasoning: `You asked me to "${command}". I matched it to my playbook and prepared ${parsed.steps.length} steps using your products, brand voice and past performance.`,
      target: parsed.productName ?? 'All connected channels', preview,
      expectedResult: parsed.result, status: 'pending', payload: { count: parsed.count, productIds: products.slice(0, 3).map(p => p.id) },
    } })
  }

  // 4) persist the task + activity + audit
  const taskTemplate = taskFromCommand(command, parsed)
  const task = await db.aiTask.create({ data: {
    id: taskTemplate.id, workspaceId: wsId, command, steps: parsed.requiresApproval
      ? taskTemplate.steps.map((s, i) => (i === 0 ? { ...s, status: 'done' } : s))
      : taskTemplate.steps,
    status: parsed.requiresApproval ? 'awaiting_approval' : 'planning',
    progress: parsed.requiresApproval ? Math.round(100 / taskTemplate.steps.length) : 0,
    approvalId: approvalRow?.id ?? null,
  } })
  const act = await db.aiActivity.create({ data: { id: uid('act'), workspaceId: wsId, kind: 'system', text: `New command received: "${command}" → ${parsed.summary}`, view: 'agent' } })
  await writeAudit({ workspaceId: wsId, actorId: 'ai', actorName: 'Aimee (AI Employee)', actorType: 'ai', aiAgent: 'Aimee', category: 'ai', action: parsed.requiresApproval ? 'AI prepared action (awaiting approval)' : 'AI executed command', resource: parsed.productName ? `${parsed.summary} · ${parsed.productName}` : parsed.summary, detail: `Command: "${command}"`, req })

  return ok({
    parsed, task: mapTask(task), approval: approvalRow ? mapApproval(approvalRow) : null,
    activity: mapActivity(act), refused: false,
  })
}
