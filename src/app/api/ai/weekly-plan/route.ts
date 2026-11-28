import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, readJson, str } from '@/server/guard'
import { json } from '@/server/serialize'
import { llmJson } from '@/server/ai'
import { generateWeeklyPlan } from '@/lib/aim/engine'
import { mapWeeklyPlan } from '@/server/serialize'
import type { PlannerDay } from '@/lib/aim/types'

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
const THEMES = ['product_education', 'product_showcase', 'problem_solution', 'carousel', 'promotion', 'engagement', 'brand_story'] as const

/** POST /api/ai/weekly-plan {productIds?} — AI content planner (LLM, engine fallback). */
export async function POST(req: Request) {
  const g = await guard(req, 'content.create')
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId
  const b = await readJson<Record<string, unknown>>(req)

  const products = await db.product.findMany({ where: { workspaceId: wsId, ...(Array.isArray(b.productIds) && b.productIds.length ? { id: { in: b.productIds.slice(0, 7) } } : {}) } })
  const fallbackDays = generateWeeklyPlan(products.map(p => ({ id: p.id, name: p.name }) as never))

  const ai = await llmJson<{ days: { day: string; theme: string; productId?: string; note: string; format: string; time: string }[] }>(
    `You are Aimee, a social media content planner. Build a 7-day content plan (Monday→Sunday) for this e-commerce workspace.
Products: ${products.map(p => `${p.id} = ${p.name} (${p.category})`).join('; ') || 'general brand content'}.
Themes to use across the week: product_education, product_showcase, problem_solution, carousel, promotion, engagement, brand_story (each theme exactly once).
Return JSON {days:[{day:"Monday".."Sunday", theme, productId?, note (1 sentence on the angle), format (instagram_post|instagram_carousel|instagram_story|instagram_reel|educational_post|engagement_post|promo_campaign), time ("7:30 PM")}]} — 7 entries, in order.`,
    'Create a content plan for next week.',
    30_000,
  )

  let days: PlannerDay[] = fallbackDays
  if (ai?.days && Array.isArray(ai.days) && ai.days.length >= 7) {
    const mapped = DAYS.map((day) => {
      const hit = ai.days.find(d => String(d.day).toLowerCase() === day.toLowerCase())
      const fb = fallbackDays[DAYS.indexOf(day)]
      if (!hit) return fb
      return {
        day,
        theme: THEMES.includes(hit.theme as never) ? hit.theme : fb.theme,
        productId: hit.productId && products.some(p => p.id === hit.productId) ? hit.productId : fb.productId,
        note: hit.note || fb.note,
        format: hit.format || fb.format,
        time: hit.time || fb.time,
        approved: false,
      } as PlannerDay
    })
    days = mapped
  }

  const plan = await db.weeklyPlan.create({ data: {
    id: `wp-${Math.random().toString(36).slice(2, 10)}`, workspaceId: wsId,
    title: `Week plan — ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`,
    days: json(days) as never, status: 'draft',
  } })

  return ok({ plan: mapWeeklyPlan(plan), engine: days === fallbackDays ? 'fallback' : 'llm' })
}
