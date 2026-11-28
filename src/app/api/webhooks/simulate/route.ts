import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, writeAudit } from '@/server/guard'
import { ingestEvent, type InboundEvent, type InboundEventKind } from '@/server/ingest'

// ─── Inbound simulation (sandbox mode demo driver) ──────────────────────────
// Fabricates one realistic inbound event on a real connected account of the
// caller's workspace and runs it through the same ingest engine as production
// webhooks — so the full pipeline (ingest → rows → realtime → UI) is
// demonstrable without external platform credentials.

const MESSAGE_TEMPLATES = [
  'Hi! Is the {product} still available? Can you deliver to {city}?',
  'Hello, how much is the {product}? And do you have it in black?',
  'Hey! I saw your post about the {product} — can I pay cash on delivery?',
  'Do you have the {product} in size M? How long does shipping take?',
  'Salam, I want to order two {product} for my sisters 🌸 what is the price?',
]
const COMMENT_TEMPLATES = [
  { text: 'This is gorgeous 😍😍', sentimentHint: 'positive' },
  { text: 'How much is this one?', sentimentHint: 'buy' },
  { text: 'Love the fabric and the color! 🔥', sentimentHint: 'positive' },
  { text: 'Price please 🙏', sentimentHint: 'buy' },
  { text: 'Do you ship to Abu Dhabi?', sentimentHint: 'buy' },
  { text: 'The quality looks amazing, want it!', sentimentHint: 'positive' },
]
const LEAD_TEMPLATES = [
  'New lead from the {product} campaign form — wants a callback today.',
  'Lead magnet download: summer collection lookbook ({product} fan).',
]
const NAMES = ['Noura Al Mansouri', 'Fatima K.', 'Aisha', 'Mariam Al Suwaidi', 'Sara H.', 'Hessa', 'Latifa M.', 'Sheikha', 'Reem A.', 'Noora']
const CITIES = ['Dubai', 'Abu Dhabi', 'Sharjah', 'Al Ain', 'Ajman']
const HANDLES = ['@noura.m', '@fatima_k', '@aisha.style', '@mariam.sw', '@sara.h', '@hessa.ae', '@latifa_m', '@sheikha_', '@reem.a', '@noora.dxb']

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)] }

/** POST /api/webhooks/simulate { kind?, platform? } — any workspace member with inbox/comments access. */
export async function POST(req: Request) {
  const g = await guard(req)
  if ('response' in g) return g.response
  const wsId = g.ctx.workspaceId
  if (!g.ctx.can('conversations.view') && !g.ctx.can('comments.view')) {
    return fail(403, 'missing_permission', { permission: 'conversations.view' })
  }

  let body: { kind?: string; platform?: string; accountId?: string } = {}
  try { body = (await req.json()) as typeof body } catch { /* optional body */ }

  const accounts = await db.socialAccount.findMany({ where: { workspaceId: wsId, disabled: false, status: 'connected' } })
  const pool = body.platform ? accounts.filter(a => a.platform === body.platform) : accounts
  const account = pool.length ? pick(pool) : null
  const platform = account?.platform ?? 'instagram'
  const products = await db.product.findMany({ where: { workspaceId: wsId }, select: { id: true, name: true }, take: 12 })
  const product = products.length ? pick(products) : null
  const productLabel = product?.name ?? 'new collection'

  const idx = Math.floor(Math.random() * NAMES.length)
  const kind: InboundEventKind = (['message.received', 'comment.created', 'lead.created'] as const).includes(body.kind as InboundEventKind)
    ? (body.kind as InboundEventKind)
    : pick(['message.received', 'message.received', 'comment.created', 'comment.created', 'lead.created'] as InboundEventKind[])

  let text: string
  if (kind === 'comment.created') {
    const t = pick(COMMENT_TEMPLATES)
    text = t.text
  } else if (kind === 'lead.created') {
    text = pick(LEAD_TEMPLATES).replace('{product}', productLabel)
  } else {
    text = pick(MESSAGE_TEMPLATES).replace('{product}', productLabel).replace('{city}', pick(CITIES))
  }

  const ev: InboundEvent = {
    kind,
    workspaceId: wsId,
    platform,
    accountId: body.accountId ?? account?.id ?? undefined,
    customer: {
      name: NAMES[idx],
      handle: HANDLES[idx],
      phone: kind === 'lead.created' ? `+9715${Math.floor(10_000_000 + Math.random() * 89_999_999)}` : undefined,
    },
    text,
    postId: kind === 'comment.created' ? await pickPostId(wsId, platform) : undefined,
  }

  try {
    const result = await ingestEvent(ev)
    await writeAudit({
      workspaceId: wsId, actorId: g.ctx.user.id, actorName: g.ctx.user.name, category: 'integrations',
      action: 'Simulated inbound event', resource: `${kind} on ${platform}`, req,
    })
    return ok({ ok: true, simulated: true, event: kind, platform, text, ...result })
  } catch (e) {
    console.error('[simulate] ingest failed:', e instanceof Error ? e.message : e)
    return fail(500, 'ingest_failed')
  }
}

async function pickPostId(wsId: string, platform: string): Promise<string | undefined> {
  const posts = await db.contentItem.findMany({
    where: { workspaceId: wsId, platform, status: { in: ['published', 'scheduled'] } },
    select: { id: true }, take: 20,
  })
  return posts.length ? pick(posts).id : undefined
}
