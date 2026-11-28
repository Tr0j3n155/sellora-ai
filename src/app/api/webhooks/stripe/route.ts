import { createHmac, timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { paymentsMode } from '@/server/config'
import { PLANS } from '@/lib/aim/saas-types'

// ─── Stripe webhook: checkout.session.completed → apply the plan change ─────
// Static route (takes precedence over /api/webhooks/[platform]).

function verifyStripeSignature(raw: string, header: string | null, secret: string): boolean {
  if (!header) return false
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=') as [string, string]))
  const expected = createHmac('sha256', secret).update(`${parts.t}.${raw}`).digest('hex')
  const a = Buffer.from(parts.v1 ?? '')
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function POST(req: Request) {
  if (paymentsMode().mode !== 'live' || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: 'stripe_webhook_not_configured' }, { status: 400 })
  }
  const raw = await req.text()
  if (!verifyStripeSignature(raw, req.headers.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 })
  }
  const event = JSON.parse(raw) as { type: string; data: { object: { metadata?: { workspaceId?: string; plan?: string }; client_reference_id?: string | null; amount_total?: number | null; currency?: string | null; id: string } } }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object
    const workspaceId = session.metadata?.workspaceId ?? session.client_reference_id
    const plan = session.metadata?.plan
    const target = PLANS.find(p => p.id === plan)
    if (!workspaceId || !plan || !target) return NextResponse.json({ received: true, skipped: 'missing_metadata' })
    const sub = await db.subscription.findUnique({ where: { workspaceId } })
    if (!sub) return NextResponse.json({ received: true, skipped: 'unknown_workspace' })
    const invoices = ((sub.invoices ?? []) as { id: string; date: string; amount: number; currency: string; status: string; plan: string }[])
    invoices.unshift({
      id: `stripe-${session.id.slice(-8)}`, date: new Date().toISOString(),
      amount: (session.amount_total ?? target.priceMonthly * 100) / 100,
      currency: (session.currency ?? sub.currency).toUpperCase(), status: 'paid', plan,
    })
    await db.subscription.update({ where: { workspaceId }, data: { plan, status: 'active', invoices } })
    await db.auditEvent.create({
      data: {
        workspaceId, timestamp: new Date(), category: 'billing', actorId: 'stripe', actorName: 'Stripe', actorType: 'user',
        action: 'Payment received — plan activated', resource: `${target.name}`, result: 'success',
      },
    })
  }
  return NextResponse.json({ received: true })
}
