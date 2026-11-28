import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, str, num, bool } from '@/server/guard'
import { llmJson, generateImage } from '@/server/ai'
import { assertWithinLimit, EntitlementError, entitlementFail } from '@/server/entitlements'
import { mapImage } from '@/server/serialize'
import type { Aspect } from '@/lib/aim/types'

const ASPECTS = ['1:1', '4:5', '9:16', '16:9']

/**
 * POST /api/ai/generate-image {prompt, productId?, style?, aspect, withLogo, overlayText?, count?}
 * Real image generation via the platform model; falls back to a deterministic
 * visual spec (palette + motif, rendered by the client) when unavailable.
 * The first image is persisted immediately; variations are spec-only until saved.
 */
export async function POST(req: Request) {
  const g = await guard(req, 'content.create')
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId
  const b = await readJson(req)

  const prompt = str(b.prompt).trim()
  if (!prompt) return fail(400, 'Describe the image you want.')
  try {
    await assertWithinLimit(wsId, 'aiGenerationsPerMonth', Math.min(4, Math.max(1, Number(b.count) || 1)))
  } catch (e) {
    if (e instanceof EntitlementError) { const f = entitlementFail(e); return fail(f.status, f.body.message as string, f.body) }
    throw e
  }
  const aspect = (ASPECTS.includes(str(b.aspect, '1:1')) ? str(b.aspect, '1:1') : '1:1') as Aspect
  const count = Math.min(4, Math.max(1, Number(b.count) || 1))
  const productId = b.productId != null ? String(b.productId) : null
  const productRow = productId ? await db.product.findFirst({ where: { id: productId, workspaceId: wsId } }) : null

  // let the LLM enrich the prompt with art direction
  const enriched = await llmJson<{ prompt: string }>(`You are an art director. Rewrite the user's product-image idea into one vivid image-generation prompt (max 60 words). Mention lighting, mood, background and composition. Return JSON {prompt}.`, `Product: ${productRow?.name ?? '—'} ${productRow ? `(${productRow.description.slice(0, 140)})` : ''}. Style: ${str(b.style, 'editorial')}. Idea: ${prompt}. Aspect: ${aspect}.`, 15_000)
  const finalPrompt = enriched?.prompt ?? prompt

  const images: (ReturnType<typeof mapImage> & { generated: boolean })[] = []
  for (let i = 0; i < count; i++) {
    const base = {
      prompt: finalPrompt, productId, style: str(b.style, 'editorial'),
      palette: (productRow?.palette ?? ['#7C3AED', '#170024']) as [string, string],
      motif: productRow?.motif ?? '✦', aspect, withLogo: bool(b.withLogo),
      overlayText: b.overlayText != null ? str(b.overlayText) : undefined,
    }
    let dataUrl: string | null = null
    if (i === 0) dataUrl = await generateImage(finalPrompt, aspect)
    const row = await db.generatedImage.create({ data: { id: `img-${Math.random().toString(36).slice(2, 10)}`, workspaceId: wsId, ...base, dataUrl: dataUrl ?? undefined } })
    images.push({ ...mapImage(row), generated: !!dataUrl })
  }

  // log AI activity
  await db.aiActivity.create({ data: {
    id: `act-${Math.random().toString(36).slice(2, 10)}`, workspaceId: wsId, kind: 'content',
    text: `Generated ${count} image concept${count > 1 ? 's' : ''} for "${prompt.slice(0, 60)}" (${images[0].generated ? 'AI render' : 'design spec'})`, view: 'studio',
  } })

  return ok({ images })
}
