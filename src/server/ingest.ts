import { db } from '@/lib/db'
import { emitRealtime } from './realtime'
import { mapComment, mapConversation, mapCustomer, mapMessage, mapNotification } from './serialize'

// ─── Inbound event ingest (webhook receiver + simulator share this engine) ──
// Turns raw platform events into real workspace rows: customers, conversations,
// messages, comments, timeline events, notifications — with realtime fan-out.

export type InboundEventKind = 'message.received' | 'comment.created' | 'lead.created'

export interface InboundCustomerRef {
  name: string
  handle?: string
  phone?: string
  email?: string
}

export interface InboundEvent {
  kind: InboundEventKind
  workspaceId: string
  platform: string
  accountId?: string
  customer: InboundCustomerRef
  text: string
  postId?: string
  at?: string
}

// ─── Comment classification (deterministic; used before AI is even asked) ───

const BUY_WORDS = ['price', 'how much', 'cost', 'buy', 'order', 'available', 'in stock', 'delivery', 'ship', 'cash on delivery', 'cod', 'discount', 'اضافة', 'السعر', 'كم', 'اطلب']
const POS_WORDS = ['love', 'amazing', 'beautiful', 'great', 'perfect', 'gorgeous', 'stunning', 'want it', 'need this', 'fire', '❤', '😍', '🔥', 'جميل', 'حبيت']
const NEG_WORDS = ['bad', 'terrible', 'awful', 'scam', 'disappointed', 'waste', 'never again', 'broken', 'poor', 'sad', 'سيء', 'سيئ']

export function classifyComment(text: string, productContext?: string): { sentiment: 'positive' | 'neutral' | 'negative'; intent: string; intentScore: number; suggestedReply: string } {
  const t = text.toLowerCase()
  const buy = BUY_WORDS.some(w => t.includes(w))
  const pos = POS_WORDS.some(w => t.includes(w))
  const neg = NEG_WORDS.some(w => t.includes(w))
  const sentiment: 'positive' | 'neutral' | 'negative' = neg ? 'negative' : pos ? 'positive' : 'neutral'
  let intent = 'general'
  let intentScore = sentiment === 'positive' ? 55 : 40
  if (buy) { intent = /price|how much|cost|السعر|كم/.test(t) ? 'price inquiry' : 'product question'; intentScore = 85 }
  else if (neg) { intent = 'complaint'; intentScore = 20 }
  else if (pos) { intent = 'interest'; intentScore = 65 }
  const suggestedReply = neg
    ? 'We are really sorry about this — this is not the experience we want for you. Our team is sending you a DM right now to make it right.'
    : buy
      ? `Thank you for your interest! ${productContext ? `${productContext} is available now` : 'It is available now'} — sending you the details in a DM. 💜`
      : pos
        ? 'Thank you so much! That means a lot to us. Check our latest collection in the shop — new drops every week. ✨'
        : 'Thanks for reaching out! We just sent you a DM with all the details.'
  return { sentiment, intent, intentScore, suggestedReply }
}

const AVATAR_COLORS = ['#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#f43f5e', '#84cc16']

function pickColor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}

/** Find an existing customer by social handle on this platform, else create one. */
async function findOrCreateCustomer(wsId: string, ev: InboundEvent) {
  const handle = ev.customer.handle?.replace(/^@/, '')
  if (handle) {
    const candidates = await db.customer.findMany({ where: { workspaceId: wsId }, select: { id: true, socials: true } })
    for (const c of candidates) {
      const arr = (c.socials ?? []) as { platform: string; handle: string }[]
      if (arr.some(s => s.handle?.replace(/^@/, '').toLowerCase() === handle.toLowerCase() && s.platform.toLowerCase() === ev.platform.toLowerCase())) {
        return db.customer.findUnique({ where: { id: c.id } })
      }
    }
  }
  if (ev.customer.phone) {
    const byPhone = await db.customer.findFirst({ where: { workspaceId: wsId, phone: ev.customer.phone } })
    if (byPhone) return byPhone
  }
  const color = pickColor(ev.customer.name + (handle ?? ''))
  return db.customer.create({
    data: {
      workspaceId: wsId,
      name: ev.customer.name,
      phone: ev.customer.phone ?? null,
      email: ev.customer.email ?? null,
      avatarColor: color,
      socials: ev.customer.handle ? [{ platform: ev.platform, handle: ev.customer.handle }] : [],
      productsDiscussed: [], productsViewed: [], purchaseHistory: [], tags: [], notes: '',
      leadScore: ev.kind === 'lead.created' ? 60 : 25,
      stage: 'new',
      intent: ev.kind === 'lead.created' ? 'high' : 'medium',
      source: (['instagram', 'facebook', 'whatsapp'].includes(ev.platform) ? ev.platform : 'direct'),
      lastActive: ev.at ? new Date(ev.at) : new Date(),
    },
  })
}

async function notify(wsId: string, kind: string, title: string, body: string, view: string) {
  const n = await db.notification.create({ data: { workspaceId: wsId, kind, title, body, view } })
  emitRealtime(wsId, 'notification:new', mapNotification(n))
}

async function addTimeline(wsId: string, customerId: string, kind: string, text: string, channel?: string) {
  await db.timelineEvent.create({ data: { workspaceId: wsId, customerId, kind, text, channel: channel ?? null } })
}

export interface IngestResult {
  kind: InboundEventKind
  customerId: string
  conversationId?: string
  commentId?: string
  message?: unknown
  comment?: unknown
  customer?: unknown
  notification?: unknown
}

/** Process one inbound platform event into the workspace. */
export async function ingestEvent(ev: InboundEvent): Promise<IngestResult> {
  const wsId = ev.workspaceId
  const customer = await findOrCreateCustomer(wsId, ev)
  if (!customer) throw new Error('customer_create_failed')
  const at = ev.at ? new Date(ev.at) : new Date()

  if (ev.kind === 'comment.created') {
    // attach product context from the post when available
    let productContext: string | undefined
    if (ev.postId) {
      const post = await db.contentItem.findUnique({ where: { id: ev.postId }, select: { productId: true } })
      if (post?.productId) {
        const p = await db.product.findUnique({ where: { id: post.productId }, select: { name: true } })
        productContext = p?.name
      }
    }
    const cls = classifyComment(ev.text, productContext)
    const comment = await db.commentItem.create({
      data: {
        workspaceId: wsId,
        customerName: customer.name,
        platform: ev.platform,
        postId: ev.postId ?? '',
        text: ev.text,
        time: at,
        sentiment: cls.sentiment,
        intent: cls.intent,
        intentScore: cls.intentScore,
        suggestedReply: cls.suggestedReply,
        status: 'pending',
        avatarColor: customer.avatarColor,
      },
    })
    await addTimeline(wsId, customer.id, 'commented', `Commented on ${ev.platform}: “${ev.text.slice(0, 60)}${ev.text.length > 60 ? '…' : ''}”`, ev.platform)
    await db.customer.update({ where: { id: customer.id }, data: { lastActive: at, leadScore: Math.min(100, customer.leadScore + 2) } })
    const n = await db.notification.create({ data: { workspaceId: wsId, kind: 'new_comment', title: `New ${cls.sentiment} comment on ${ev.platform}`, body: `${customer.name}: “${ev.text.slice(0, 80)}${ev.text.length > 80 ? '…' : ''}”`, view: 'comments' } })
    emitRealtime(wsId, 'comments:new', mapComment(comment))
    emitRealtime(wsId, 'notification:new', mapNotification(n))
    return { kind: ev.kind, customerId: customer.id, commentId: comment.id, comment: mapComment(comment), customer: mapCustomer(customer) }
  }

  // message.received & lead.created both produce a conversation + message
  let accountId = ev.accountId ?? null
  if (!accountId) {
    const acc = await db.socialAccount.findFirst({ where: { workspaceId: wsId, platform: { in: [ev.platform, ev.platform === 'facebook' ? 'messenger' : ev.platform] }, disabled: false }, orderBy: { isDefault: 'desc' } })
    accountId = acc?.id ?? null
  }
  const channel = ev.platform === 'facebook' ? 'messenger' : (['instagram', 'whatsapp'].includes(ev.platform) ? ev.platform : 'webchat')
  let conv = await db.conversation.findFirst({ where: { workspaceId: wsId, customerId: customer.id, channel }, orderBy: { lastTime: 'desc' } })
  if (!conv) {
    conv = await db.conversation.create({ data: { workspaceId: wsId, customerId: customer.id, channel, accountId, status: 'new', unread: 0, aiHandled: false, lastTime: at } })
  }
  const msg = await db.message.create({ data: { conversationId: conv.id, sender: 'customer', text: ev.text, time: at } })
  const updated = await db.conversation.update({ where: { id: conv.id }, data: { lastTime: at, unread: { increment: 1 }, status: conv.status === 'new' ? 'new' : conv.status } })

  if (ev.kind === 'lead.created') {
    await db.customer.update({ where: { id: customer.id }, data: { stage: 'new', leadScore: Math.max(customer.leadScore, 60), intent: 'high', lastActive: at } })
    await addTimeline(wsId, customer.id, 'lead', `Joined as a lead from ${ev.platform} campaign`, ev.platform)
    await notify(wsId, 'new_lead', 'New lead captured', `${customer.name} — ${ev.text.slice(0, 70)}${ev.text.length > 70 ? '…' : ''}`, 'leads')
    emitRealtime(wsId, 'leads:new', { customerId: customer.id })
  } else {
    await db.customer.update({ where: { id: customer.id }, data: { lastActive: at, leadScore: Math.min(100, customer.leadScore + 6) } })
    await addTimeline(wsId, customer.id, 'messaged', `Sent a message on ${ev.platform === 'facebook' ? 'Messenger' : ev.platform}`, channel)
    const n = await db.notification.create({ data: { workspaceId: wsId, kind: 'new_message', title: `New ${channel} message from ${customer.name}`, body: `“${ev.text.slice(0, 80)}${ev.text.length > 80 ? '…' : ''}”`, view: 'inbox' } })
    emitRealtime(wsId, 'notification:new', mapNotification(n))
  }

  emitRealtime(wsId, 'inbox:message', {
    conversationId: conv.id,
    message: mapMessage(msg),
    conversation: mapConversation({ ...updated, messages: [msg] }),
    customer: mapCustomer(customer),
  })

  return { kind: ev.kind, customerId: customer.id, conversationId: conv.id, message: mapMessage(msg), customer: mapCustomer(customer) }
}
