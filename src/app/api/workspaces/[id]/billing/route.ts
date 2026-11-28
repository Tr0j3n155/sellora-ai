import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, writeAudit } from '@/server/guard'
import { mapSubscription } from '@/server/serialize'
import { PLANS } from '@/lib/aim/saas-types'
import { paymentsMode } from '@/server/config'
import { usageSnapshot } from '@/server/entitlements'

/** GET /api/workspaces/[id]/billing — server-computed plan + real usage snapshot (billing.view). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, 'billing.view', id)
  if ('response' in g) return g.response
  const snapshot = await usageSnapshot(id)
  const sub = await db.subscription.findUnique({ where: { workspaceId: id } })
  return ok({ ...snapshot, subscription: sub ? mapSubscription(sub) : null })
}

/**
 * POST /api/workspaces/[id]/billing {plan} — change subscription plan.
 * Live mode (STRIPE_SECRET_KEY set): creates a Stripe Checkout Session and
 * returns { checkoutUrl } — the plan is applied by the webhook after payment.
 * Sandbox mode: applies the plan immediately and records an open invoice.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, 'billing.manage', id)
  if ('response' in g) return g.response
  const body = await readJson(req)
  const plan = String(body.plan ?? '')
  const target = PLANS.find(p => p.id === plan)
  if (!target) return fail(400, 'unknown_plan')

  const sub = await db.subscription.findUnique({ where: { workspaceId: id } })
  if (!sub) return fail(404, 'no_subscription')

  // ── live mode: Stripe Checkout ───────────────────────────────────────────
  if (paymentsMode().mode === 'live') {
    const origin = new URL(req.url).origin
    const form = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price_data][currency]': sub.currency.toLowerCase(),
      'line_items[0][price_data][product_data][name]': `Sellora ${target.name} — ${id}`,
      'line_items[0][price_data][unit_amount]': String(Math.round(target.priceMonthly * 100)),
      'line_items[0][price_data][recurring][interval]': 'month',
      'line_items[0][quantity]': '1',
      success_url: `${origin}/#/workspace`,
      cancel_url: `${origin}/#/workspace`,
      'metadata[workspaceId]': id,
      'metadata[plan]': plan,
      client_reference_id: id,
    })
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: form,
    })
    const session = (await res.json()) as { url?: string; error?: { message?: string } }
    if (!res.ok || !session.url) {
      console.error('[billing] stripe checkout failed:', session.error?.message)
      return fail(502, 'stripe_checkout_failed', { detail: session.error?.message })
    }
    await writeAudit({ workspaceId: id, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'billing', action: 'Checkout session created', resource: `${target.name} ($${target.priceMonthly}/mo)`, req })
    return ok({ checkoutUrl: session.url, mode: 'live' })
  }

  // ── sandbox mode: apply immediately with an open invoice ─────────────────
  const invoices = ((sub.invoices ?? []) as { id: string; date: string; amount: number; currency: string; status: string; plan: string }[])
  invoices.unshift({ id: `bill-${Math.random().toString(36).slice(2, 8)}`, date: new Date().toISOString(), amount: target.priceMonthly, currency: sub.currency, status: 'open', plan })
  const updated = await db.subscription.update({ where: { workspaceId: id }, data: { plan, status: 'active', invoices } })
  await writeAudit({ workspaceId: id, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'billing', action: 'Plan changed', resource: `${target.name} ($${target.priceMonthly}/mo)`, req })
  return ok({ subscription: mapSubscription(updated), mode: 'sandbox' })
}
