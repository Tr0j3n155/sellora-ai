'use client'

// ─── Workspace-scoped data snapshots ─────────────────────────────────────────
// The whole marketing domain lives in the useAim store (one active slice).
// Switching workspaces snapshots the current slice, then loads the target
// workspace's slice — guaranteeing complete isolation between workspaces.
// In a real backend every query would carry a workspace_id clause instead.

import type {
  AccountGroup, AdCampaign, AiActivity, AiConfig, AiTask, Approval, BusinessProfile, CommentItem,
  ContentItem, Conversation, Customer, DayMetric, FollowUpEnrollment, FollowUpSequence,
  GeneratedImage, Insight, InventoryRecord, MediaAsset, MediaFolder, Order, Product,
  ProductVariant, SocialIntegration, Warehouse, AppNotification,
} from './types'
import type { Workspace } from './saas-types'

export interface WorkspaceData {
  integrations: SocialIntegration[]
  accountGroups: AccountGroup[]
  products: Product[]
  content: ContentItem[]
  images: GeneratedImage[]
  customers: Customer[]
  conversations: Conversation[]
  comments: CommentItem[]
  orders: Order[]
  sequences: FollowUpSequence[]
  enrollments: FollowUpEnrollment[]
  campaigns: AdCampaign[]
  metrics: DayMetric[]
  insights: Insight[]
  approvals: Approval[]
  tasks: AiTask[]
  activities: AiActivity[]
  profile: BusinessProfile
  aiConfig: AiConfig
  warehouses: Warehouse[]
  variants: ProductVariant[]
  inventory: InventoryRecord[]
  media: MediaAsset[]
  mediaFolders: MediaFolder[]
  notifications: AppNotification[]
}

export interface AimSnapshot {
  integrations: SocialIntegration[]; accountGroups: AccountGroup[]; products: Product[]; content: ContentItem[]; images: GeneratedImage[]
  customers: Customer[]; conversations: Conversation[]; comments: CommentItem[]; orders: Order[]
  sequences: FollowUpSequence[]; enrollments: FollowUpEnrollment[]; campaigns: AdCampaign[]
  metrics: DayMetric[]; insights: Insight[]; approvals: Approval[]; tasks: AiTask[]; activities: AiActivity[]
  profile: BusinessProfile; aiConfig: AiConfig
  warehouses: Warehouse[]; variants: ProductVariant[]; inventory: InventoryRecord[]
  media: MediaAsset[]; mediaFolders: MediaFolder[]; notifications: AppNotification[]
}

/** Capture the currently active domain slice out of the store. */
export function captureCurrent(getSnapshot: () => AimSnapshot): WorkspaceData {
  const s = getSnapshot()
  return {
    integrations: s.integrations, accountGroups: s.accountGroups, products: s.products, content: s.content, images: s.images,
    customers: s.customers, conversations: s.conversations, comments: s.comments,
    orders: s.orders, sequences: s.sequences, enrollments: s.enrollments, campaigns: s.campaigns,
    metrics: s.metrics, insights: s.insights, approvals: s.approvals, tasks: s.tasks,
    activities: s.activities, profile: s.profile, aiConfig: s.aiConfig,
    warehouses: s.warehouses, variants: s.variants, inventory: s.inventory,
    media: s.media, mediaFolders: s.mediaFolders, notifications: s.notifications,
  }
}

const zeroMetrics = (): DayMetric[] => Array.from({ length: 14 }, (_, i) => {
  const d = new Date(); d.setDate(d.getDate() - (13 - i))
  return {
    date: d.toISOString().slice(0, 10), followers: 0, reach: 0, engagement: 0, comments: 0,
    messages: 0, leads: 0, qualifiedLeads: 0, orders: 0, revenue: 0, adSpend: 0,
  }
})

const defaultAiConfig: AiConfig = {
  autonomy: 'approve_first', creativity: 70, approvalPublish: true, approvalBulkMessages: true,
  approvalAds: true, approvalDiscounts: true, approvalSensitive: true,
  workingHours: '09:00 – 18:00',
}

export function emptyWorkspaceData(ws: Workspace): WorkspaceData {
  return {
    integrations: [], accountGroups: [], products: [], content: [], images: [], customers: [], conversations: [],
    comments: [], orders: [], sequences: [], enrollments: [], campaigns: [], metrics: zeroMetrics(),
    insights: [], approvals: [], tasks: [], activities: [
      { id: 'act-empty-1', time: ws.createdAt, kind: 'system', text: `Workspace "${ws.name}" created — empty product catalog, customer database and integrations ready.`, view: 'settings' },
    ],
    warehouses: [], variants: [], inventory: [], media: [], mediaFolders: [], notifications: [],
    profile: {
      name: ws.businessName, description: ws.description || '', industry: ws.industry,
      targetAudience: '', location: ws.country, brandVoice: '', brandColors: [ws.brandColor, '#f0f0f0'],
      website: ws.website, email: '', phone: '', goals: [],
    },
    aiConfig: { ...defaultAiConfig },
  }
}

// ─── Fashion Brand · "Velour Abbaya" (Riyadh) ───────────────────────────────

const fashionProducts: Product[] = [
  {
    id: 'fp-1', name: 'Noura Silk Abaya', category: 'Occasion Abayas', description: 'Hand-finished silk abaya with tonal embroidery, designed for weddings and evening events.',
    price: 1290, compareAtPrice: 1490, palette: ['#1f2937', '#d4af37'], motif: '✦',
    features: ['100% mulberry silk', 'Hand-embroidered cuffs', 'Matching belt included', 'Dry-clean only'],
    benefits: ['Effortless occasion elegance', 'Flatters every silhouette', 'Limited-edition design'],
    inventory: 24, productUrl: 'https://velour.sa/products/noura-silk', purchaseUrl: 'https://velour.sa/checkout?sku=NOURA-SILK',
    shipping: 'Free express delivery in KSA & UAE, 2–4 days',
    returns: '14-day returns, unworn with tags',
    faqs: [
      { q: 'What sizes are available?', a: 'XS to XXL, true to size with a relaxed cut.' },
      { q: 'Is the embroidery handmade?', a: 'Yes, every cuff is hand-embroidered by our atelier in Riyadh.' },
    ],
    objections: [
      { objection: 'It is too expensive', response: 'It is hand-finished mulberry silk with limited availability — one piece per season, priced below couture equivalents.' },
    ],
    salesArguments: ['Limited seasonal edition', 'Atelier craftsmanship', 'Free express delivery across KSA & UAE'],
  },
  {
    id: 'fp-2', name: 'Layla Linen Abaya', category: 'Everyday Abayas', description: 'Breathable washed-linen everyday abaya with minimal seams and deep pockets.',
    price: 540, palette: ['#a8a29e', '#f5f5f4'], motif: '◇',
    features: ['European washed linen', 'Hidden magnet closure', 'Machine washable'],
    benefits: ['Cool in 40°C summers', 'Zero-iron care', 'Everyday versatile'],
    inventory: 61, productUrl: 'https://velour.sa/products/layla-linen', purchaseUrl: 'https://velour.sa/checkout?sku=LAYLA-LINEN',
    shipping: 'Free delivery over AED 300, 2–5 days', returns: '14-day returns',
    faqs: [{ q: 'Does it wrinkle?', a: 'The washed finish keeps creasing minimal — no ironing needed.' }],
    objections: [{ objection: 'Linen feels heavy', response: 'Ours is 120gsm European linen — lighter than most cotton abayas.' }],
    salesArguments: ['Summer bestseller', 'Machine washable', 'True-to-size relaxed cut'],
  },
  {
    id: 'fp-3', name: 'Marigold Eid Collection Box', category: 'Gift Sets', description: 'Curated Eid gift box: silk scarf, attar oil and gold-plated pin in a keepsake case.',
    price: 380, compareAtPrice: 450, palette: ['#b45309', '#fde68a'], motif: '❖',
    features: ['Silk twill scarf', 'Oud attar 12ml', 'Keepsake case'],
    benefits: ['Ready-to-gift', 'Unisex designs', 'Limited Eid batch'],
    inventory: 8, productUrl: 'https://velour.sa/products/marigold-box', purchaseUrl: 'https://velour.sa/checkout?sku=MARIGOLD-BOX',
    shipping: 'Same-day dispatch in Riyadh', returns: 'Sealed boxes: unopened returns only',
    faqs: [{ q: 'Can I add a gift note?', a: 'Yes — handwritten Arabic or English notes are free at checkout.' }],
    objections: [{ objection: 'Only 8 left?', response: 'Correct — the Eid batch is limited to preserve exclusivity; next restock is next season.' }],
    salesArguments: ['Low stock urgency', 'Perfect Eid gifting', 'Free gift wrapping'],
  },
]

const fashionCustomers: Customer[] = [
  {
    id: 'fc-1', name: 'Reem Al Qahtani', phone: '+966 55 012 8834', email: 'reem.q@example.com', avatarColor: '#8b5cf6',
    socials: [{ platform: 'instagram', handle: '@reem.styled' }, { platform: 'whatsapp', handle: '+966 55 012 8834' }],
    productsDiscussed: ['fp-1', 'fp-3'], leadScore: 88, stage: 'interested', intent: 'high',
    purchaseHistory: [{ productId: 'fp-2', date: '2026-05-14', amount: 540 }],
    tags: ['VIP', 'Riyadh'], notes: 'Stylist, buys for clients too. Asked about bulk pricing for the Eid box.',
    location: 'Riyadh', lastActive: '2026-09-17T15:20:00Z', source: 'whatsapp',
  },
  {
    id: 'fc-2', name: 'Hessa Al Mansoori', phone: '+971 50 771 2210', email: 'hessa.m@example.com', avatarColor: '#d946ef',
    socials: [{ platform: 'instagram', handle: '@hessa.wardrobe' }],
    productsDiscussed: ['fp-1'], leadScore: 64, stage: 'qualified', intent: 'medium',
    purchaseHistory: [], tags: ['Dubai'], notes: 'Wants the Noura silk in olive — we do not have that colourway yet.',
    location: 'Dubai', lastActive: '2026-09-16T19:44:00Z', source: 'instagram',
  },
  {
    id: 'fc-3', name: 'Nouf Al Otaibi', email: 'nouf.o@example.com', avatarColor: '#f59e0b',
    socials: [{ platform: 'instagram', handle: '@nouf.dresses' }], productsDiscussed: ['fp-2'], leadScore: 41,
    stage: 'contacted', intent: 'medium', purchaseHistory: [], tags: ['New'], notes: 'Replied to the linen reel, asked about fit.',
    location: 'Jeddah', lastActive: '2026-09-15T11:02:00Z', source: 'instagram',
  },
  {
    id: 'fc-4', name: 'Latifa Bin Saleh', phone: '+966 54 330 9921', email: 'latifa.b@example.com', avatarColor: '#10b981',
    socials: [{ platform: 'whatsapp', handle: '+966 54 330 9921' }], productsDiscussed: ['fp-3'], leadScore: 92,
    stage: 'won', intent: 'high',
    purchaseHistory: [{ productId: 'fp-2', date: '2026-06-02', amount: 540 }, { productId: 'fp-1', date: '2026-08-19', amount: 1290 }],
    tags: ['Repeat', 'Riyadh'], notes: 'Confirmed Eid box order, waiting for dispatch photo.',
    location: 'Riyadh', lastActive: '2026-09-17T08:12:00Z', source: 'whatsapp',
  },
]

const fashionConversations: Conversation[] = [
  {
    id: 'fcv-1', customerId: 'fc-4', channel: 'whatsapp', status: 'won', unread: 0, aiHandled: true, lastTime: '2026-09-17T08:12:00Z',
    messages: [
      { id: 'fm-1', from: 'customer', text: 'Is the Marigold box still available for Eid?', time: '2026-09-16T20:01:00Z' },
      { id: 'fm-2', from: 'ai', text: 'Yes Latifa! Only 8 remain. As a repeat client you get priority dispatch today if you confirm. Shall I reserve one?', time: '2026-09-16T20:03:00Z' },
      { id: 'fm-3', from: 'customer', text: 'Yes please confirm my order', time: '2026-09-17T08:10:00Z' },
      { id: 'fm-4', from: 'ai', text: 'Reserved ✓ Order #2204 confirmed — 1× Marigold Eid Box (AED 380). Dispatch photo coming this afternoon. Eid Mubarak in advance! 🌙', time: '2026-09-17T08:12:00Z' },
    ],
  },
  {
    id: 'fcv-2', customerId: 'fc-1', channel: 'whatsapp', accountId: 'fint-2', status: 'open', unread: 1, aiHandled: false, lastTime: '2026-09-17T15:20:00Z',
    messages: [
      { id: 'fm-5', from: 'customer', text: 'For my client list, can you do 10 Marigold boxes with a small discount?', time: '2026-09-17T15:20:00Z' },
    ],
  },
  {
    id: 'fcv-3', customerId: 'fc-2', channel: 'instagram', accountId: 'fint-1', status: 'waiting', unread: 0, aiHandled: true, lastTime: '2026-09-16T19:44:00Z',
    messages: [
      { id: 'fm-6', from: 'customer', text: 'Do you have the Noura silk in olive?', time: '2026-09-16T19:40:00Z' },
      { id: 'fm-7', from: 'ai', text: 'Not yet, Hessa — olive launches next season. I can waitlist you and offer the Noir at 10% off in the meantime. Interested?', time: '2026-09-16T19:44:00Z' },
    ],
  },
]

const fashionContent: ContentItem[] = [
  {
    id: 'fct-1', title: 'Eid box countdown', productId: 'fp-3', objective: 'Urgency for Eid batch', platform: 'instagram', format: 'instagram_story',
    audience: 'KSA women 24–40', tone: 'warm', offer: 'Only 8 boxes left', idea: 'Countdown sticker over keepsake case flat-lay',
    caption: '8 boxes. Then the Eid batch is gone. 🌙✦', headline: 'The Marigold Eid Box', cta: 'Reserve yours',
    hashtags: ['#eidgifts', '#velour'], recommendedTime: '19:30', status: 'scheduled', scheduledAt: '2026-09-18T19:30:00Z',
    imageId: 'fi-1', createdAt: '2026-09-16T10:00:00Z', createdBy: 'ai',
  },
  {
    id: 'fct-2', title: 'Silk in motion reel', productId: 'fp-1', objective: 'Showcase craftsmanship', platform: 'instagram', format: 'instagram_post',
    audience: 'Occasion shoppers', tone: 'luxurious', idea: 'Slow-motion drape shot with embroidery macro',
    caption: 'Hand-embroidered. Limited to one drop a season.', headline: 'Noura Silk Abaya', cta: 'See the atelier',
    hashtags: ['#abaya', '#silk', '#atelier'], recommendedTime: '20:00', status: 'published', publishedAt: '2026-09-14T20:00:00Z',
    imageId: 'fi-2', createdAt: '2026-09-13T09:00:00Z', engagement: { likes: 1841, comments: 96, shares: 210, saves: 388, reach: 24100 }, createdBy: 'ai',
  },
  {
    id: 'fct-3', title: 'Linen care tips carousel', productId: 'fp-2', objective: 'Educational engagement', platform: 'instagram', format: 'instagram_carousel',
    audience: 'Everyday buyers', tone: 'helpful', idea: '5 slides: wash cold, no iron, hang dry',
    caption: 'Linen that behaves. Slide for care tips →', headline: 'Layla Linen, zero-iron', cta: 'Shop everyday',
    hashtags: ['#linen', '#summerfit'], recommendedTime: '13:00', status: 'draft', createdAt: '2026-09-15T14:30:00Z', createdBy: 'ai',
  },
]

const fashionImages: GeneratedImage[] = [
  { id: 'fi-1', prompt: 'Eid gift box flat-lay with marigold flowers, warm gold light', productId: 'fp-3', style: 'editorial', palette: ['#b45309', '#fde68a'], motif: '❖', aspect: '4:5', withLogo: true, overlayText: 'Only 8 left', createdAt: '2026-09-16T10:05:00Z' },
  { id: 'fi-2', prompt: 'Silk abaya drape in motion, macro embroidery detail, studio light', productId: 'fp-1', style: 'luxury', palette: ['#1f2937', '#d4af37'], motif: '✦', aspect: '4:5', withLogo: true, createdAt: '2026-09-13T09:10:00Z' },
]

const fashionCampaigns: AdCampaign[] = [
  {
    id: 'fcmp-1', name: 'Eid Box — Riyadh push', platform: 'instagram_ads', objective: 'Sales', status: 'active',
    audience: { gender: 'female', ageMin: 24, ageMax: 40, location: 'Riyadh, KSA', interests: ['luxury fashion', 'Eid', 'gifting'] },
    dailyBudget: 220, spend: 3120, impressions: 96400, reach: 41200, clicks: 2310, leads: 142, purchases: 37, revenue: 14060,
    startDate: '2026-09-08', structure: { adSets: 2, adsPerSet: 2 }, createdBy: 'ai',
    creatives: [
      { id: 'fcra', name: 'Box flat-lay', palette: ['#b45309', '#fde68a'], motif: '❖', imageId: 'fi-1', headline: 'The Eid box everyone asks about', primaryText: '8 boxes left in the seasonal batch. Free gift note.', cta: 'Shop Now', audience: 'Riyadh women 24–40', variant: 'A', metrics: { impressions: 52100, clicks: 1402, conversions: 24 } },
      { id: 'fcrb', name: 'Unboxing motion', palette: ['#b45309', '#fde68a'], motif: '❖', headline: 'Gifting, solved.', primaryText: 'Scarf, attar and pin in one keepsake case.', cta: 'Order Now', audience: 'Riyadh women 24–40', variant: 'B', metrics: { impressions: 44300, clicks: 908, conversions: 13 } },
    ],
  },
]

const fashionOrders: Order[] = [
  { id: '#2204', customerId: 'fc-4', items: [{ productId: 'fp-3', qty: 1, price: 380 }], subtotal: 380, discount: 0, shipping: 0, total: 380, status: 'paid', paymentMethod: 'Mada •• 9921', shippingAddress: 'Riyadh', channel: 'whatsapp', date: '2026-09-17' },
  { id: '#2199', customerId: 'fc-4', items: [{ productId: 'fp-1', qty: 1, price: 1290 }], subtotal: 1290, discount: 0, shipping: 0, total: 1290, status: 'delivered', paymentMethod: 'Apple Pay', shippingAddress: 'Riyadh', channel: 'whatsapp', date: '2026-08-19' },
  { id: '#2190', customerId: 'fc-1', items: [{ productId: 'fp-2', qty: 1, price: 540 }], subtotal: 540, discount: 0, shipping: 25, total: 565, status: 'shipped', paymentMethod: 'Card · Visa •• 8834', shippingAddress: 'Riyadh', channel: 'direct', date: '2026-08-30' },
]

const fashionComments: CommentItem[] = [
  { id: 'fcm-1', customerName: 'Aisha K.', platform: 'instagram', postId: 'fct-2', text: 'Price for the silk one? 😍', time: '2026-09-15T21:12:00Z', sentiment: 'positive', intent: 'price inquiry', intentScore: 78, suggestedReply: 'The Noura Silk is AED 1,290 — hand-embroidered and limited to this season. DM us and we will hold your size! ✦', status: 'replied', avatarColor: '#8b5cf6' },
  { id: 'fcm-2', customerName: 'Sara M.', platform: 'instagram', postId: 'fct-2', text: 'Do you ship to Kuwait?', time: '2026-09-15T22:40:00Z', sentiment: 'neutral', intent: 'product question', intentScore: 52, suggestedReply: 'Yes! GCC shipping is 2–5 days and free over AED 300. Which piece caught your eye?', status: 'pending', avatarColor: '#10b981' },
]

const fashionSequences: FollowUpSequence[] = [
  { id: 'fsq-1', name: 'Eid box waitlist', trigger: 'Asked about sold-out Eid box', delayHours: 24, message: 'Good news — a box was reserved for you. Shall we confirm?', conditions: ['No purchase yet', 'Engaged in last 7 days'], maxFollowUps: 3, stopConditions: ['Purchase completed', 'No reply after 3 attempts'], active: true, channel: 'whatsapp' },
]

export function fashionWorkspaceData(): WorkspaceData {
  return {
    accountGroups: [
      { id: 'fgrp-1', name: 'Boutique', color: '#d4af37' },
      { id: 'fgrp-2', name: 'Client care', color: '#10b981' },
    ],
    integrations: [
      { id: 'fint-1', platform: 'instagram', accountName: 'Velour Abbaya', handle: '@velour.abbaya', status: 'connected', connectionMode: 'sandbox', permissions: ['Publish content', 'Read comments'], lastSync: '2026-09-17T09:00:00Z', followers: 34200, connectedAt: '2026-07-01T10:00:00Z', adapter: 'graph-api-v19', avatarColor: '#8b5cf6', groupId: 'fgrp-1', isDefault: true, contentPublished: 42, messagesCount: 380, leadsCount: 88, revenue: 21400 },
      { id: 'fint-2', platform: 'whatsapp', accountName: 'Velour Client Care', handle: '+966 55 000 1122', status: 'connected', connectionMode: 'sandbox', permissions: ['Read & reply messages'], lastSync: '2026-09-17T08:30:00Z', followers: 0, connectedAt: '2026-07-02T10:00:00Z', adapter: 'cloud-api-v21', avatarColor: '#10b981', groupId: 'fgrp-2', isDefault: true, contentPublished: 0, messagesCount: 610, leadsCount: 126, revenue: 18700 },
      { id: 'fint-3', platform: 'tiktok', accountName: 'Velour Abbaya', handle: '@velour.abbaya', status: 'disconnected', connectionMode: 'sandbox', permissions: [], lastSync: 'never', followers: 0, adapter: 'tiktok-open-api', avatarColor: '#FE2C55', contentPublished: 0, messagesCount: 0, leadsCount: 0, revenue: 0 },
    ],
    products: fashionProducts, content: fashionContent, images: fashionImages,
    customers: fashionCustomers, conversations: fashionConversations, comments: fashionComments,
    orders: fashionOrders, sequences: fashionSequences,
    enrollments: [
      { id: 'fen-1', sequenceId: 'fsq-1', customerId: 'fc-2', step: 1, nextActionAt: '2026-09-18T19:00:00Z', status: 'waiting' },
    ],
    campaigns: fashionCampaigns,
    metrics: Array.from({ length: 14 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (13 - i))
      const wave = Math.sin(i / 2.2) * 0.2 + 1
      return {
        date: d.toISOString().slice(0, 10), followers: 34200 + i * 38, reach: Math.round(5200 * wave), engagement: Math.round(430 * wave),
        comments: Math.round(24 * wave), messages: Math.round(31 * wave), leads: Math.round(11 * wave), qualifiedLeads: Math.round(6 * wave),
        orders: i % 3 === 0 ? 2 : 1, revenue: (i % 3 === 0 ? 1670 : 380), adSpend: 220,
      }
    }),
    insights: [
      { id: 'fins-1', type: 'win', title: 'Eid Box creative A is converting at 1.7%', detail: 'Creative A (flat-lay) drives 60% more purchases than the unboxing motion at the same spend.', action: 'Shift 70% of budget to Creative A', createdAt: '2026-09-17T07:00:00Z' },
      { id: 'fins-2', type: 'opportunity', title: 'Reem Al Qahtani wants a 10-box bulk deal', detail: 'A stylist with repeat history is negotiating a bulk Marigold order.', action: 'Draft a bulk offer for approval', createdAt: '2026-09-17T15:30:00Z' },
    ],
    approvals: [
      { id: 'fapr-1', type: 'discount', action: 'Create 10% bulk discount for stylist order', reasoning: 'Reem (VIP, repeat buyer) requested pricing for 10 Marigold boxes; a 10% bulk discount keeps a 62% margin and wins the deal.', target: '10× Marigold Eid Box', preview: 'Code VELOUR10 · 10 boxes · AED 3,420 total (was 3,800)', expectedResult: '≈ AED 3,420 in one bulk order, repeat-client retention', status: 'pending', createdAt: '2026-09-17T15:35:00Z' },
    ],
    tasks: [], activities: [
      { id: 'fact-1', time: '2026-09-17T15:35:00Z', kind: 'sales', text: 'Detected bulk-order opportunity from Reem Al Qahtani — discount approval drafted.', view: 'approvals' },
      { id: 'fact-2', time: '2026-09-17T08:12:00Z', kind: 'sales', text: 'Confirmed order #2204 (Marigold Eid Box) on WhatsApp for Latifa.', view: 'whatsapp' },
    ],
    profile: {
      name: 'Velour Abbaya', description: 'Modest luxury fashion label — hand-finished silk and linen abayas designed in Riyadh.',
      industry: 'Fashion & Apparel', targetAudience: 'Women 24–45 in KSA & UAE who value quiet luxury',
      location: 'Riyadh, Saudi Arabia', brandVoice: 'Warm, poetic, quietly luxurious',
      brandColors: ['#1f2937', '#d4af37'], website: 'https://velour.sa', email: 'care@velour.sa', phone: '+966 55 000 1122',
      goals: ['Sell out the Eid batch', 'Grow KSA Instagram following', 'Launch olive colourway next season'],
    },
    aiConfig: { ...defaultAiConfig, creativity: 55, workingHours: '10:00 – 19:00' },
    warehouses: [
      { id: 'fwh-1', name: 'Riyadh Atelier Stockroom', city: 'Riyadh' },
      { id: 'fwh-2', name: 'Jeddah Boutique', city: 'Jeddah' },
    ],
    variants: [
      { id: 'fv-1', productId: 'fp-1', name: 'Black · M', sku: 'VLR-NOURA-B-M', options: [{ name: 'Colour', value: 'Black' }, { name: 'Size', value: 'M' }], priceDelta: 0, palette: ['#1f2937', '#111827'] },
      { id: 'fv-2', productId: 'fp-1', name: 'Black · L', sku: 'VLR-NOURA-B-L', options: [{ name: 'Colour', value: 'Black' }, { name: 'Size', value: 'L' }], priceDelta: 0, palette: ['#111827', '#374151'] },
      { id: 'fv-3', productId: 'fp-2', name: 'Sand · One size', sku: 'VLR-LAYLA-S', options: [{ name: 'Colour', value: 'Sand' }], priceDelta: 0, palette: ['#a8a29e', '#d6d3d1'] },
      { id: 'fv-4', productId: 'fp-3', name: 'Eid keepsake box', sku: 'VLR-MARIGOLD', options: [], priceDelta: 0, palette: ['#b45309', '#fde68a'] },
    ],
    inventory: [
      { id: 'finv-1', productId: 'fp-1', variantId: 'fv-1', sku: 'VLR-NOURA-B-M', warehouseId: 'fwh-1', available: 9, reserved: 2, lowStockThreshold: 6, updatedAt: '2026-09-17T09:00:00Z' },
      { id: 'finv-2', productId: 'fp-1', variantId: 'fv-2', sku: 'VLR-NOURA-B-L', warehouseId: 'fwh-1', available: 15, reserved: 1, lowStockThreshold: 6, updatedAt: '2026-09-17T09:00:00Z' },
      { id: 'finv-3', productId: 'fp-2', variantId: 'fv-3', sku: 'VLR-LAYLA-S', warehouseId: 'fwh-2', available: 24, reserved: 3, lowStockThreshold: 8, updatedAt: '2026-09-16T18:00:00Z' },
      { id: 'finv-4', productId: 'fp-3', variantId: 'fv-4', sku: 'VLR-MARIGOLD', warehouseId: 'fwh-1', available: 8, reserved: 1, lowStockThreshold: 10, updatedAt: '2026-09-17T08:30:00Z' },
    ],
    media: [
      { id: 'fmd-1', name: 'Eid box marigold flat-lay.jpg', kind: 'generated', folderId: 'fmdf-gen', tags: ['eid', 'box'], palette: ['#b45309', '#fde68a'], motif: '❖', aspect: '4:5', sizeKb: 1720, productId: 'fp-3', createdAt: '2026-09-16T10:05:00Z' },
      { id: 'fmd-2', name: 'Noura silk atelier.jpg', kind: 'product', folderId: 'fmdf-product', tags: ['silk', 'atelier'], palette: ['#1f2937', '#d4af37'], motif: '✦', aspect: '4:5', sizeKb: 1480, productId: 'fp-1', createdAt: '2026-09-13T09:10:00Z' },
    ],
    mediaFolders: [
      { id: 'fmdf-gen', name: 'AI generated', color: '#d4af37' },
      { id: 'fmdf-product', name: 'Product shots', color: '#1f2937' },
    ],
    notifications: [
      { id: 'fntf-1', kind: 'low_stock', title: 'Low stock — Marigold Eid Box', body: 'Only 8 boxes remain (threshold 10). The Eid batch ends this week.', at: '2026-09-17T08:30:00Z', read: false, view: 'inventory' },
      { id: 'fntf-2', kind: 'new_order', title: 'New order #2204 — AED 380', body: 'Latifa confirmed the Marigold Eid Box via WhatsApp Client Care.', at: '2026-09-17T08:12:00Z', read: true, view: 'orders' },
      { id: 'fntf-3', kind: 'ai_approval', title: 'AI approval required — bulk discount', body: 'Reem Al Qahtani requested 10-box pricing. AI drafted a 10% bulk discount.', at: '2026-09-17T15:35:00Z', read: false, view: 'approvals' },
    ],
  }
}

// ─── Marketing Agency · "Northlight Media" (Dubai) ──────────────────────────

const agencyProducts: Product[] = [
  {
    id: 'ap-1', name: 'Social Growth Retainer', category: 'Retainers', description: 'Monthly social management retainer: 20 posts, community management and weekly reporting.',
    price: 7500, palette: ['#0f766e', '#99f6e4'], motif: '▲',
    features: ['20 posts / month', 'Daily community management', 'Weekly performance call', 'Dedicated strategist'],
    benefits: ['Consistent brand presence', 'Predictable monthly cost', 'Senior strategist oversight'],
    inventory: 6, productUrl: 'https://northlight.ae/social-retainer', purchaseUrl: 'https://northlight.ae/start?sku=RETAINER',
    shipping: 'Digital service — kickoff within 5 business days', returns: 'Pause or cancel any monthly cycle',
    faqs: [{ q: 'Which platforms are covered?', a: 'Instagram, TikTok, LinkedIn and Facebook — up to 3 accounts.' }],
    objections: [{ objection: 'Cheaper freelancers exist', response: 'You get a full pod — strategist, designer, community manager — for less than one senior hire.' }],
    salesArguments: ['Full pod for less than a senior hire', 'Cancel monthly', 'Weekly reporting with ROAS focus'],
  },
  {
    id: 'ap-2', name: 'Launch Campaign Sprint', category: 'Projects', description: 'A 3-week launch sprint: positioning, creative production, paid amplification and a launch-day war room.',
    price: 18500, compareAtPrice: 21000, palette: ['#7c3aed', '#e9d5ff'], motif: '◆',
    features: ['Positioning workshop', '15 creative assets', 'Paid media management', 'Launch war room'],
    benefits: ['Go to market in 3 weeks', 'Senior team only', 'Launch-day coverage'],
    inventory: 2, productUrl: 'https://northlight.ae/launch-sprint', purchaseUrl: 'https://northlight.ae/start?sku=SPRINT',
    shipping: 'Digital service — 2 slots per month', returns: 'Milestone-based, cancellable before week 2',
    faqs: [{ q: 'How fast can we start?', a: 'Two sprints run per month — next kickoff is the 1st.' }],
    objections: [{ objection: 'We already have an in-house team', response: 'Most clients use the sprint to launch a new vertical while in-house runs the core.' }],
    salesArguments: ['Only 2 slots monthly', 'Senior-team guarantee', 'War-room launch coverage'],
  },
]

const agencyCustomers: Customer[] = [
  {
    id: 'ac-1', name: 'Omar Haddad', company: 'Haddad Electronics', phone: '+971 52 118 4400', email: 'omar@haddad.example', avatarColor: '#0ea5e9',
    socials: [{ platform: 'linkedin', handle: 'omar-haddad' }, { platform: 'whatsapp', handle: '+971 52 118 4400' }],
    productsDiscussed: ['ap-2'], leadScore: 85, stage: 'interested', intent: 'high',
    purchaseHistory: [{ productId: 'ap-1', date: '2026-04-01', amount: 7500 }],
    tags: ['Electronics', 'Dubai'], notes: 'Wants the launch sprint for their smart-home line in Q4.',
    location: 'Dubai', lastActive: '2026-09-17T13:05:00Z', source: 'linkedin',
  },
  {
    id: 'ac-2', name: 'Dana Fresco', company: 'Fresco Juice Bars', email: 'dana@fresco.example', avatarColor: '#f97316',
    socials: [{ platform: 'instagram', handle: '@fresco.dana' }], productsDiscussed: ['ap-1'], leadScore: 58,
    stage: 'qualified', intent: 'medium', purchaseHistory: [], tags: ['F&B'], notes: 'Comparing us against two boutique agencies.',
    location: 'Abu Dhabi', lastActive: '2026-09-16T17:30:00Z', source: 'instagram',
  },
  {
    id: 'ac-3', name: 'Karim Nasser', company: 'Nasser Interiors', email: 'karim@nasserinteriors.example', avatarColor: '#84cc16',
    socials: [{ platform: 'linkedin', handle: 'karim-nasser' }], productsDiscussed: ['ap-1', 'ap-2'], leadScore: 74,
    stage: 'contacted', intent: 'medium', purchaseHistory: [], tags: ['Interiors'], notes: 'Downloaded the retainer deck, booked a discovery call.',
    location: 'Dubai', lastActive: '2026-09-15T09:15:00Z', source: 'direct',
  },
]

const agencyConversations: Conversation[] = [
  {
    id: 'acv-1', customerId: 'ac-1', channel: 'whatsapp', accountId: 'aint-3', status: 'open', unread: 1, aiHandled: false, lastTime: '2026-09-17T13:05:00Z',
    messages: [
      { id: 'am-1', from: 'customer', text: 'We are leaning towards the sprint for the smart-home launch. Can you hold a September slot?', time: '2026-09-17T13:05:00Z' },
    ],
  },
  {
    id: 'acv-2', customerId: 'ac-2', channel: 'instagram', accountId: 'aint-2', status: 'waiting', unread: 0, aiHandled: true, lastTime: '2026-09-16T17:30:00Z',
    messages: [
      { id: 'am-2', from: 'customer', text: 'What makes you different from the boutique agencies?', time: '2026-09-16T17:25:00Z' },
      { id: 'am-3', from: 'ai', text: 'Great question, Dana — you get a full pod (strategist, designer, community) with weekly ROAS reporting, for less than one senior in-house hire. Want the Fresco-specific deck?', time: '2026-09-16T17:30:00Z' },
    ],
  },
]

const agencyContent: ContentItem[] = [
  {
    id: 'act-1', title: 'Sprint case study carousel', productId: 'ap-2', objective: 'Demonstrate ROI', platform: 'linkedin', format: 'linkedin_post',
    audience: 'GCC marketing leads', tone: 'confident', idea: 'Before/after metrics of the last launch sprint',
    caption: '3 weeks. 4.2× ROAS. One launch sprint.', headline: 'Launch Campaign Sprint', cta: 'Book a discovery call',
    hashtags: ['#marketing', '#launch', '#roas'], recommendedTime: '08:30', status: 'published', publishedAt: '2026-09-15T08:30:00Z',
    createdAt: '2026-09-14T16:00:00Z', engagement: { likes: 312, comments: 41, shares: 67, saves: 129, reach: 18400 }, createdBy: 'ai',
  },
  {
    id: 'act-2', title: 'Retainer explainer reel', productId: 'ap-1', objective: 'Educate prospects', platform: 'instagram', format: 'instagram_reel' as unknown as ContentItem['format'],
    audience: 'SME owners in UAE', tone: 'energetic', idea: '60-second "what a pod does" explainer',
    caption: 'A whole marketing pod. One invoice.', headline: 'Social Growth Retainer', cta: 'See pricing',
    hashtags: ['#socialmedia', '#uae'], recommendedTime: '18:00', status: 'draft', createdAt: '2026-09-16T11:00:00Z', createdBy: 'ai',
  },
]

const agencyCampaigns: AdCampaign[] = [
  {
    id: 'acmp-1', name: 'Sprint — Dubai decision makers', platform: 'meta_ads', objective: 'Leads', status: 'pending_approval',
    audience: { ageMin: 28, ageMax: 45, location: 'Dubai, UAE', interests: ['marketing', 'entrepreneurship'] },
    dailyBudget: 300, spend: 0, impressions: 0, reach: 0, clicks: 0, leads: 0, purchases: 0, revenue: 0,
    startDate: '2026-09-20', structure: { adSets: 2, adsPerSet: 2 }, createdBy: 'ai',
    creatives: [
      { id: 'acra', name: 'ROAS proof', palette: ['#7c3aed', '#e9d5ff'], motif: '◆', headline: '4.2× ROAS in 3 weeks', primaryText: 'The launch sprint, demonstrated on a real GCC brand.', cta: 'Learn More', audience: 'Dubai marketing leads 28–45', variant: 'A', metrics: { impressions: 0, clicks: 0, conversions: 0 } },
      { id: 'acrb', name: 'Pod explainer', palette: ['#0f766e', '#99f6e4'], motif: '▲', headline: 'A full pod. One invoice.', primaryText: 'Strategist, designer, community manager — sprint-priced.', cta: 'Sign Up', audience: 'Dubai marketing leads 28–45', variant: 'B', metrics: { impressions: 0, clicks: 0, conversions: 0 } },
    ],
  },
]

const agencyOrders: Order[] = [
  { id: '#NS-118', customerId: 'ac-1', items: [{ productId: 'ap-1', qty: 1, price: 7500 }], subtotal: 7500, discount: 0, shipping: 0, total: 7500, status: 'paid', paymentMethod: 'Bank transfer', shippingAddress: 'Dubai', channel: 'direct', date: '2026-09-01' },
]

const agencyComments: CommentItem[] = [
  { id: 'acm-1', customerName: 'Yasmin O.', platform: 'linkedin', postId: 'act-1', text: 'Impressive results. Do you handle F&B brands?', time: '2026-09-15T10:12:00Z', sentiment: 'positive', intent: 'purchase intent', intentScore: 81, suggestedReply: 'We do — Fresco Juice Bars is currently in evaluation. DM me and I will send the F&B deck! ▲', status: 'approved', avatarColor: '#f97316' },
]

const agencySequences: FollowUpSequence[] = [
  { id: 'asq-1', name: 'Deck download → call booking', trigger: 'Downloaded retainer deck', delayHours: 48, message: 'Karim, worth a 20-minute discovery call this week? I can walk you through how the pod runs.', conditions: ['No call booked yet'], maxFollowUps: 2, stopConditions: ['Call booked', 'Replied negatively'], active: true, channel: 'whatsapp' },
]

export function agencyWorkspaceData(): WorkspaceData {
  return {
    accountGroups: [],
    integrations: [
      { id: 'aint-1', platform: 'linkedin', accountName: 'Northlight Media', handle: 'company/northlight', status: 'connected', connectionMode: 'sandbox', permissions: ['Publish content', 'Read insights'], lastSync: '2026-09-17T07:45:00Z', followers: 12800, connectedAt: '2026-06-15T10:00:00Z', adapter: 'linkedin-api-v2', avatarColor: '#0A66C2', isDefault: true, contentPublished: 18, messagesCount: 44, leadsCount: 36, revenue: 12800 },
      { id: 'aint-2', platform: 'instagram', accountName: 'Northlight Media', handle: '@northlight.media', status: 'connected', connectionMode: 'sandbox', permissions: ['Publish content', 'Read comments', 'Read insights'], lastSync: '2026-09-17T07:45:00Z', followers: 9600, connectedAt: '2026-06-15T10:00:00Z', adapter: 'graph-api-v19', avatarColor: '#DD2A7B', isDefault: true, contentPublished: 26, messagesCount: 130, leadsCount: 52, revenue: 8400 },
      { id: 'aint-3', platform: 'whatsapp', accountName: 'Northlight New Business', handle: '+971 4 555 0110', status: 'connected', connectionMode: 'sandbox', permissions: ['Read & reply messages'], lastSync: '2026-09-17T13:10:00Z', followers: 0, connectedAt: '2026-06-20T10:00:00Z', adapter: 'cloud-api-v21', avatarColor: '#25D366', isDefault: true, contentPublished: 0, messagesCount: 240, leadsCount: 64, revenue: 22100 },
    ],
    products: agencyProducts, content: agencyContent, images: [],
    customers: agencyCustomers, conversations: agencyConversations, comments: agencyComments,
    orders: agencyOrders, sequences: agencySequences, enrollments: [],
    campaigns: agencyCampaigns,
    metrics: Array.from({ length: 14 }, (_, i) => {
      const d = new Date(); d.setDate(d.getDate() - (13 - i))
      const wave = Math.cos(i / 2.6) * 0.25 + 1
      return {
        date: d.toISOString().slice(0, 10), followers: 22400 + i * 61, reach: Math.round(3100 * wave), engagement: Math.round(280 * wave),
        comments: Math.round(12 * wave), messages: Math.round(17 * wave), leads: Math.round(7 * wave), qualifiedLeads: Math.round(4 * wave),
        orders: i === 4 ? 1 : 0, revenue: i === 4 ? 7500 : 0, adSpend: 0,
      }
    }),
    insights: [
      { id: 'ains-1', type: 'risk', title: 'Sprint campaign is still pending approval', detail: 'The Dubai decision-makers campaign has been pending for 2 days — every day of delay pushes launch-day past the planned window.', action: 'Review the campaign in Approvals', createdAt: '2026-09-17T08:00:00Z' },
      { id: 'ains-2', type: 'win', title: 'LinkedIn case study drove 6 warm leads', detail: 'The sprint case study post produced 6 leads above 70 lead score, including Omar Haddad.', action: 'Promote the post with a small paid boost', createdAt: '2026-09-16T18:00:00Z' },
    ],
    approvals: [
      { id: 'aapr-1', type: 'launch_ads', action: 'Launch "Sprint — Dubai decision makers"', reasoning: 'Case-study organic results prove the angle; a AED 300/day test to Dubai marketing leads should produce 8–12 qualified leads/week.', target: 'Meta Ads · Dubai', preview: 'AED 300/day · 2 ad sets · 2 creatives · leads objective', expectedResult: '≈ 8–12 qualified leads/week at CPC ≈ AED 4', status: 'pending', createdAt: '2026-09-15T12:00:00Z' },
    ],
    tasks: [], activities: [
      { id: 'aact-1', time: '2026-09-17T13:06:00Z', kind: 'sales', text: 'Omar Haddad asked to hold a September sprint slot — reply drafted for review.', view: 'inbox' },
    ],
    profile: {
      name: 'Northlight Media', description: 'Dubai-based marketing agency running social, content and paid growth for GCC brands.',
      industry: 'Marketing & Advertising', targetAudience: 'SME and mid-market marketing leads across the GCC',
      location: 'Dubai, UAE', brandVoice: 'Confident, data-first, no fluff',
      brandColors: ['#0f766e', '#7c3aed'], website: 'https://northlight.ae', email: 'new@northlight.ae', phone: '+971 4 555 0110',
      goals: ['Book 8 discovery calls / month', 'Fill Q4 sprint slots', 'Grow LinkedIn authority'],
    },
    aiConfig: { ...defaultAiConfig, autonomy: 'auto_pilot', creativity: 80 },
    warehouses: [], variants: [], inventory: [],
    media: [], mediaFolders: [], notifications: [
      { id: 'antf-1', kind: 'ai_approval', title: 'Campaign pending 2 days — Sprint Dubai', body: 'The Dubai decision-makers campaign approval is holding up the launch window.', at: '2026-09-17T08:00:00Z', read: false, view: 'approvals' },
      { id: 'antf-2', kind: 'new_lead', title: 'Warm lead — Omar Haddad (85)', body: 'Asked to hold a September sprint slot for the smart-home launch.', at: '2026-09-17T13:06:00Z', read: false, view: 'leads' },
    ],
  }
}

// ─── Registry (in-memory; the active slice always lives in useAim) ──────────

const registry = new Map<string, WorkspaceData>()

export function primeWorkspaceRegistry(defaultWorkspaceId: string) {
  if (registry.size === 0) {
    registry.set(defaultWorkspaceId, null as unknown as WorkspaceData) // null = "live in store already"
  }
}

export function getWorkspaceData(workspaceId: string, ws: Workspace): WorkspaceData | undefined {
  const hit = registry.get(workspaceId)
  if (hit) return hit
  if (registry.has(workspaceId)) return undefined // default workspace: data already live in store
  // deterministic dataset per well-known workspace name, else empty
  const data = ws.name === 'Fashion Brand' || ws.businessName === 'Velour Abbaya'
    ? fashionWorkspaceData()
    : ws.businessName === 'Northlight Media' || ws.name === 'Marketing Agency'
      ? agencyWorkspaceData()
      : emptyWorkspaceData(ws)
  registry.set(workspaceId, data)
  return data
}

export function rememberWorkspaceData(workspaceId: string, data: WorkspaceData) {
  registry.set(workspaceId, data)
}

export function forgetWorkspaceData(workspaceId: string) {
  registry.delete(workspaceId)
}
