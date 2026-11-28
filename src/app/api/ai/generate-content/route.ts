import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, str } from '@/server/guard'
import { llmJson } from '@/server/ai'
import { assertWithinLimit, EntitlementError, entitlementFail } from '@/server/entitlements'
import { generateContent, generatePostsForWeek } from '@/lib/aim/engine'
import type { ContentFormat, Platform, Product } from '@/lib/aim/types'

/**
 * POST /api/ai/generate-content {productId?, productName?, objective, platform, format, audience, tone, offer?, count?}
 * Real LLM copywriting with the deterministic engine as fallback. Returns draft
 * items (status draft) — nothing is published; the caller saves via /api/content.
 */
export async function POST(req: Request) {
  const g = await guard(req, 'content.create')
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId
  const b = await readJson(req)

  const productId = b.productId != null ? String(b.productId) : undefined
  const productRow = productId ? await db.product.findFirst({ where: { id: productId, workspaceId: wsId } }) : undefined
  const product = productRow ? {
    id: productRow.id, name: productRow.name, category: productRow.category, price: productRow.price,
    palette: (productRow.palette ?? ['#7C3AED', '#170024']) as [string, string], motif: productRow.motif,
  } as unknown as Product : undefined

  const input = {
    productId: product?.id,
    productName: str(b.productName, product?.name ?? 'our product'),
    product,
    objective: str(b.objective, 'Product awareness'),
    platform: (str(b.platform, 'instagram')) as Platform,
    format: (str(b.format, 'instagram_post')) as ContentFormat,
    audience: str(b.audience, 'Women 20–35, UAE & GCC'),
    tone: str(b.tone, 'Elegant & warm'),
    offer: b.offer != null ? str(b.offer) : undefined,
  }

  const count = Math.min(7, Math.max(1, Number(b.count) || 1))
  try {
    await assertWithinLimit(g.ctx.workspaceId, 'aiGenerationsPerMonth', count)
  } catch (e) {
    if (e instanceof EntitlementError) { const f = entitlementFail(e); return fail(f.status, f.body.message as string, f.body) }
    throw e
  }
  const fallbackItems = count > 1 ? generatePostsForWeek(product ? [product] : [], count) : [generateContent(input)]

  // real LLM copywriting for single-item generation
  let items = fallbackItems
  if (count === 1) {
    const ai = await llmJson<{ title: string; idea: string; headline: string; caption: string; cta: string; hashtags: string[]; recommendedTime: string }>(
      `You are Aimee, an expert social media copywriter for an e-commerce brand.
Business product: ${input.productName}${productRow ? ` — ${productRow.description.slice(0, 200)}` : ''}
Objective: ${input.objective}. Platform: ${input.platform}. Format: ${input.format}.
Audience: ${input.audience}. Tone: ${input.tone}.${input.offer ? ` Offer: ${input.offer}.` : ''}
Return JSON: {title, idea (content angle, 1 sentence), headline (max 8 words), caption (max 70 words, with line breaks ok), cta (2-4 words), hashtags: [6 hashtags with #], recommendedTime (e.g. "7:30 PM GST")}.`,
      `Write the ${input.format.replace(/_/g, ' ')} now.`,
      30_000,
    )
    if (ai?.caption) {
      items = [{ ...fallbackItems[0], title: ai.title || fallbackItems[0].title, idea: ai.idea || fallbackItems[0].idea, headline: ai.headline || fallbackItems[0].headline, caption: ai.caption, cta: ai.cta || fallbackItems[0].cta, hashtags: Array.isArray(ai.hashtags) && ai.hashtags.length ? ai.hashtags : fallbackItems[0].hashtags, recommendedTime: ai.recommendedTime || fallbackItems[0].recommendedTime }]
    }
  } else {
    // weekly batch: one LLM pass to sharpen captions, keep engine structure
    const ai = await llmJson<{ title: string; caption: string; hashtags: string[] }[]>(`You are Aimee. Given these planned posts for ${input.productName}, return a JSON array of ${count} objects {title, caption (max 60 words), hashtags: [5 tags]} matching the same order and themes.`, JSON.stringify(fallbackItems.map(i => ({ title: i.title, theme: i.idea }))), 30_000)
    if (Array.isArray(ai) && ai.length >= count) {
      items = fallbackItems.map((f, i) => ({ ...f, title: ai[i]?.title || f.title, caption: ai[i]?.caption || f.caption, hashtags: Array.isArray(ai[i]?.hashtags) && ai[i]!.hashtags!.length ? ai[i]!.hashtags! : f.hashtags }))
    }
  }

  return ok({ items: items.map(i => ({ ...i, status: 'draft' as const, createdBy: 'ai' as const })), engine: items === fallbackItems ? 'fallback' : 'llm' })
}
