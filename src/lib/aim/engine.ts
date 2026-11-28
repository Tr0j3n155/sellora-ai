import type {
  AdCampaign, AdCreative, AdPlatform, AiTask, ApprovalType, CommentItem, ContentFormat,
  ContentItem, Customer, GeneratedImage, InventoryRecord, PlannerDay, PlannerDayTheme, Product,
} from './types'
import { CONTENT_FORMATS } from './types'

// ─── helpers ─────────────────────────────────────────────────────────────────

let counter = Date.now() % 100000
export const uid = (prefix: string) => `${prefix}-${++counter}`
export const nowIso = () => new Date().toISOString()
export const fmtAed = (n: number) => `AED ${n.toLocaleString('en-AE', { maximumFractionDigits: 0 })}`
export const fmtNum = (n: number) => n.toLocaleString('en-US')

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.round(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h}h ago`
  const dd = Math.round(h / 24)
  return `${dd}d ago`
}

export function clockOf(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function dateOf(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

const PALETTES: [string, string][] = [
  ['#7C3AED', '#170024'], ['#E879F9', '#3B0764'], ['#F59E0B', '#1C0A33'],
  ['#DB2777', '#4A044E'], ['#0D9488', '#134E4A'], ['#FBBF24', '#3B2200'],
]
export const pickPalette = (seed: number): [string, string] => PALETTES[Math.abs(seed) % PALETTES.length]

// ─── Command parsing ─────────────────────────────────────────────────────────

export type CommandIntent =
  | 'create_posts' | 'promote_product' | 'campaign_social' | 'reply_price_comments'
  | 'follow_ups' | 'ad_campaign' | 'sales_report' | 'ready_to_buy' | 'whatsapp_campaign'
  | 'generate_image' | 'general'

export interface ParsedCommand {
  intent: CommandIntent
  productName?: string
  count?: number
  platformHint?: string
  audienceHint?: string
  requiresApproval: boolean
  summary: string
  steps: { step: string; status: 'pending' }[]
  result: string
  /** set when the AI refused the command due to missing user permissions */
  refused?: string
}

const productByFuzzy = (text: string, products: Product[]): Product | undefined =>
  products.find(p => text.toLowerCase().includes(p.name.toLowerCase().split(' ')[0].toLowerCase())) ??
  products.find(p => text.toLowerCase().includes(p.category.toLowerCase()))

export function parseCommand(text: string, products: Product[]): ParsedCommand {
  const t = text.toLowerCase()
  const numMatch = t.match(/\b(\d{1,2})\s+(posts?|videos?|ideas?)/)
  const count = numMatch ? parseInt(numMatch[1]) : undefined
  const product = productByFuzzy(t, products)
  const platformHint =
    t.includes('instagram') ? 'instagram' :
    t.includes('tiktok') ? 'tiktok' :
    t.includes('facebook') ? 'facebook' :
    t.includes('linkedin') ? 'linkedin' :
    t.includes('youtube') ? 'youtube' : undefined

  if ((t.includes('post') || t.includes('content')) && (t.includes('create') || t.includes('make') || t.includes('write'))) {
    const n = count ?? 3
    return {
      intent: 'create_posts', productName: product?.name, count: n, platformHint,
      requiresApproval: true,
      summary: `Create ${n} social posts${product ? ` for ${product.name}` : ' for this week'}${platformHint ? ` on ${platformHint}` : ''}`,
      steps: [
        { step: 'Analyze brand voice, products & best posting windows', status: 'pending' },
        { step: `Generate ${n} content pieces with captions, hashtags & CTAs`, status: 'pending' },
        { step: 'Attach AI visuals and preview each post', status: 'pending' },
        { step: 'Schedule at optimal time slots (pending approval)', status: 'pending' },
      ],
      result: `${n} posts created and queued for approval in the Approval Center.`,
    }
  }
  if (t.includes('promote') || (t.includes('campaign') && t.includes('instagram'))) {
    return {
      intent: 'promote_product', productName: product?.name, platformHint,
      requiresApproval: true,
      summary: `Run a promotion for ${product?.name ?? 'your latest product'}`,
      steps: [
        { step: `Pull ${product?.name ?? 'product'} knowledge base (features, offers, objections)`, status: 'pending' },
        { step: 'Design promotion angle & offer', status: 'pending' },
        { step: 'Create post + story + comment replies', status: 'pending' },
        { step: 'Propose paid boost plan (no spend without approval)', status: 'pending' },
      ],
      result: `Promotion package for ${product?.name ?? 'the product'} is ready for review.`,
    }
  }
  if (t.includes('reply') && (t.includes('price') || t.includes('comment'))) {
    return {
      intent: 'reply_price_comments',
      requiresApproval: false,
      summary: 'Reply to customers asking about prices',
      steps: [
        { step: 'Scan comments & DMs for price intent', status: 'pending' },
        { step: 'Match each question against the product knowledge base', status: 'pending' },
        { step: 'Send personalised replies with current pricing', status: 'pending' },
      ],
      result: 'Replies sent to all price inquiries. 1 flagged for approval due to offer wording.',
    }
  }
  if (t.includes('follow') && (t.includes('up') || t.includes('didn'))) {
    return {
      intent: 'follow_ups', requiresApproval: true,
      summary: 'Follow up with customers who didn\'t purchase',
      steps: [
        { step: 'Identify no-purchase enquiries from the last 7 days', status: 'pending' },
        { step: 'Match each lead to the right follow-up sequence & delay', status: 'pending' },
        { step: 'Send first follow-ups via WhatsApp', status: 'pending' },
        { step: 'Queue the rest per delay rules and report', status: 'pending' },
      ],
      result: 'Follow-up sequence started for eligible leads. Stop rules active (purchase = stop).',
    }
  }
  if ((t.includes('ad') || t.includes('ads')) && (t.includes('campaign') || t.includes('create'))) {
    return {
      intent: 'ad_campaign', productName: product?.name,
      audienceHint: extractAudience(t), requiresApproval: true,
      summary: `Create an ad campaign${product ? ` for ${product.name}` : ''}${extractAudience(t) ? ` targeting ${extractAudience(t)}` : ''}`,
      steps: [
        { step: 'Build audience & objective from your instruction', status: 'pending' },
        { step: 'Generate campaign structure (ad sets, budget, schedule)', status: 'pending' },
        { step: 'Generate 2–3 ad creative variations for A/B testing', status: 'pending' },
        { step: 'Launch campaign — only after your explicit approval', status: 'pending' },
      ],
      result: 'Campaign plan is in the Approval Center. No budget spent until approved.',
    }
  }
  if (t.includes('whatsapp') && (t.includes('campaign') || t.includes('follow'))) {
    return {
      intent: 'whatsapp_campaign', requiresApproval: true,
      summary: 'Create a WhatsApp follow-up campaign',
      steps: [
        { step: 'Segment customers by intent & last interaction', status: 'pending' },
        { step: 'Write message templates per segment', status: 'pending' },
        { step: 'Queue broadcast (bulk send requires approval)', status: 'pending' },
      ],
      result: 'WhatsApp campaign drafted and queued in the Approval Center.',
    }
  }
  if (t.includes('sales') && (t.includes('today') || t.includes('show') || t.includes('report'))) {
    return {
      intent: 'sales_report', requiresApproval: false,
      summary: 'Show today\'s sales',
      steps: [
        { step: 'Collect today\'s orders & revenue', status: 'pending' },
        { step: 'Compare against 7-day average', status: 'pending' },
        { step: 'Summarise highlights', status: 'pending' },
      ],
      result: 'Today: AED 1,280 from 2 orders · +18% vs 7-day average. Top channel: WhatsApp.',
    }
  }
  if (t.includes('ready to buy') || t.includes('ready to purchase') || t.includes('high intent')) {
    return {
      intent: 'ready_to_buy', requiresApproval: false,
      summary: 'Identify customers who are ready to buy',
      steps: [
        { step: 'Score all active leads on intent signals', status: 'pending' },
        { step: 'Rank by lead score & recent behaviour', status: 'pending' },
        { step: 'Recommend next action per lead', status: 'pending' },
      ],
      result: '5 customers are ready to buy (score ≥ 75). Top: Fatima A. (97) — she viewed checkout today.',
    }
  }
  if (t.includes('image') || t.includes('picture') || t.includes('visual')) {
    return {
      intent: 'generate_image', productName: product?.name, requiresApproval: false,
      summary: `Generate a marketing visual${product ? ` for ${product.name}` : ''}`,
      steps: [
        { step: 'Read product look, brand colors & campaign objective', status: 'pending' },
        { step: 'Generate creative concept + variations', status: 'pending' },
        { step: 'Deliver in Image Studio for review', status: 'pending' },
      ],
      result: 'Visual generated — open the Content Studio → Image Studio to review variations.',
    }
  }
  return {
    intent: 'general', requiresApproval: false,
    summary: text,
    steps: [
      { step: 'Interpret the request against business context', status: 'pending' },
      { step: 'Execute using connected tools', status: 'pending' },
      { step: 'Report results', status: 'pending' },
    ],
    result: 'Done. I\'ve handled it with the current business context — see the activity feed.',
  }
}

function extractAudience(t: string): string | undefined {
  const g = t.match(/women|men|female|male/i)?.[0]
  const age = t.match(/(\d{2})\s*[-–to]+\s*(\d{2})/i)
  const loc = t.match(/in\s+(dubai|abu dhabi|sharjah|uae|ksa|saudi|gcc|riyadh|qatar|kuwait|bahrain|oman)/i)?.[1]
  const parts: string[] = []
  if (g) parts.push(g[0].toUpperCase() + g.slice(1))
  if (age) parts.push(`Ages ${age[1]}–${age[2]}`)
  if (loc) parts.push(loc.toUpperCase())
  return parts.length ? parts.join(' · ') : undefined
}

// ─── Content generation ──────────────────────────────────────────────────────

const TONE_OPENER: Record<string, string> = {
  'Elegant & warm': 'Some things are worth slowing down for. ✨',
  'Sensual & poetic': 'Some evenings deserve a signature. 🌙',
  'Playful & energetic': 'POV: your new obsession has entered the chat 💫',
  'Professional & proud': 'Behind every piece is a decision most brands skip.',
  'Authentic': 'No script — just a customer who hasn\'t taken it off in 6 weeks.',
  'Exciting': 'STOP SCROLLING. This is the one. 🔥',
}

const FORMAT_CTA: Record<ContentFormat, string> = {
  instagram_post: 'Shop via link in bio →',
  instagram_carousel: 'Swipe, then tap the link in bio →',
  instagram_story: 'Tap the sticker to shop →',
  instagram_reel: 'Watch the reel · link in bio →',
  facebook_post: 'Order now →',
  facebook_video: 'Watch, then order →',
  tiktok_concept: 'Link in bio 🛍️',
  tiktok_script: 'Link in bio — sound on 🔊',
  tiktok_photo_post: 'Swipe the photos · link in bio 🛍️',
  x_post: 'Details + order link ↓',
  x_image_post: 'See the thread · order link ↓',
  x_video_post: 'Watch with sound on · order link ↓',
  youtube_title: 'Watch now →',
  youtube_description: 'Shop the look in the description ↓',
  linkedin_post: 'Read the full story on our site',
  ad_creative: 'Shop Now',
  educational_post: 'Save this for later 🔖',
  engagement_post: 'Comment your pick 👇',
  promo_campaign: 'Claim the offer →',
}

export function generateContent(input: {
  productId?: string; objective: string; platform: string; format: ContentFormat;
  audience: string; tone: string; offer?: string; productName: string; product?: Product; createdBy?: 'ai' | 'owner'
}): ContentItem {
  const { productName, product, platform, format, audience, tone, offer, objective } = input
  const seed = (productName + format + Date.now()).length
  const opener = TONE_OPENER[tone] ?? 'This one is special. ✨'
  const benefit = product?.benefits[0] ?? 'Designed to be noticed'
  const feature = product?.features[0] ?? 'Crafted from premium materials'
  const price = product ? fmtAed(product.price) : 'our best price'
  const isVideo = format.startsWith('tiktok') || format.startsWith('youtube') || format === 'instagram_reel'

  const caption = isVideo
    ? `${opener}\n\n${productName}: ${feature.toLowerCase()} — ${benefit.toLowerCase()}.\n\n${offer ? `🎁 ${offer}` : 'Tap the link in bio'} — we deliver across the UAE in 1–2 days.`
    : `${opener}\n\nMeet ${productName} — ${feature.toLowerCase()}, made for ${audience.toLowerCase()}.\n\n${benefit}. ${offer ? `${offer} — this week only.` : `Now ${price}.`}\n\nWhich colour would you pick? Tell us below 👇`

  const hashtags = [
    '#LunaBloom', `#${productName.split(' ')[0].replace(/[^a-z0-9]/gi, '')}`,
    '#DubaiFashion', '#UAEStyle', platform === 'tiktok' ? '#TikTokMadeMeBuyIt' : '#LuxuryLifestyle',
    product ? `#${product.category.replace(/[^a-z0-9]/gi, '')}` : '#NewIn',
  ]

  return {
    id: uid('c'), title: `${productName} — ${objective}`,
    productId: input.productId, objective, platform: (platform as ContentItem['platform']),
    format, audience, tone, offer,
    idea: isVideo
      ? `15–30s ${format.includes('script') ? 'scripted video' : 'concept'}: hook in first 2s ("Stop scrolling…"), quick ${product?.category.toLowerCase() ?? 'product'} showcase, transition to lifestyle moment, end with offer card.`
      : `${format.includes('carousel') ? '5-slide carousel' : 'Single hero image'}: ${productName} in a golden-hour setting, close-up of ${product?.features[1]?.toLowerCase() ?? 'the signature detail'}, lifestyle shot, text overlay "${offer ?? 'New in'}".`,
    caption,
    headline: `${productName} — ${benefit}`,
    cta: FORMAT_CTA[format],
    hashtags,
    recommendedTime: platform === 'instagram' ? '19:30 GST' : platform === 'tiktok' ? '13:00 GST' : platform === 'linkedin' ? '08:30 GST' : platform === 'facebook' ? '11:00 GST' : '17:00 GST',
    status: 'draft', createdAt: nowIso(), createdBy: input.createdBy ?? 'ai',
  }
}

export function generatePostsForWeek(products: Product[], count: number): ContentItem[] {
  const fmts: ContentFormat[] = ['instagram_post', 'instagram_carousel', 'tiktok_concept', 'instagram_story', 'facebook_post', 'linkedin_post']
  const tones = ['Elegant & warm', 'Playful & energetic', 'Sensual & poetic', 'Authentic']
  const out: ContentItem[] = []
  for (let i = 0; i < count; i++) {
    const p = products[i % products.length]
    const fmt = fmts[i % fmts.length]
    const f = CONTENT_FORMATS.find(x => x.id === fmt)!
    out.push(generateContent({
      productId: p.id, productName: p.name, product: p, objective: 'Weekly content plan',
      platform: f.platform, format: fmt, audience: 'Women 20–35, UAE & GCC',
      tone: tones[i % tones.length], offer: i % 2 === 0 ? 'Free engraving this week' : undefined,
    }))
  }
  return out
}

// ─── Image generation (mock spec — external API plugs in here) ───────────────

export function generateImageSpec(input: {
  prompt: string; productId?: string; productName?: string; style: string;
  product?: Product; aspect?: GeneratedImage['aspect']
}): GeneratedImage {
  const seed = input.prompt.length + (input.productName?.length ?? 0)
  const palette: [string, string] = input.product?.palette ?? pickPalette(seed)
  const motifs = ['👜', '🌸', '✨', '👗', '👛', '🖼️', '🎬', '💎']
  return {
    id: uid('img'), prompt: input.prompt, productId: input.productId,
    style: input.style, palette, motif: input.product?.motif ?? motifs[Math.abs(seed) % motifs.length],
    aspect: input.aspect ?? '4:5', withLogo: true, overlayText: input.productName,
    createdAt: nowIso(),
  }
}

export function variationOf(base: GeneratedImage, i: number): GeneratedImage {
  return {
    ...base, id: uid('img'), style: `${base.style} · v${i + 2}`,
    palette: pickPalette(Math.abs(hashStr(base.prompt)) + i * 7),
    overlayText: base.overlayText, createdAt: nowIso(),
  }
}

function hashStr(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}

// ─── Campaign generation ─────────────────────────────────────────────────────

export function generateCampaign(input: {
  instruction: string; product?: Product; productName: string; audience?: string;
  platform?: AdPlatform
}): AdCampaign {
  const audience = input.audience ?? 'Women 22–38 · Dubai & Abu Dhabi'
  const platform: AdPlatform = input.platform ?? 'meta_ads'
  const budget = 120 + Math.abs(hashStr(input.instruction)) % 280
  const creativeSeeds: { motif: string; headline: string; primary: string }[] = [
    { motif: input.product?.motif ?? '✨', headline: `${input.productName} — Made for You`, primary: `${input.product?.benefits[0] ?? 'Limited launch offer'}. ${input.product ? fmtAed(input.product.price) : ''} — free UAE delivery.` },
    { motif: '🎬', headline: `The ${input.productName} Everyone Is Asking About`, primary: `4.9★ from real customers. ${input.product?.salesArguments[0] ?? 'See why it\'s our bestseller.'}` },
    { motif: '💬', headline: `"Where is that ${input.product?.category.toLowerCase() ?? 'piece'} from?"`, primary: `You'll get asked. ${input.product?.benefits[1] ?? 'Order today, delivered tomorrow.'}` },
  ]
  const creatives: AdCreative[] = creativeSeeds.slice(0, 3).map((c, i) => ({
    id: uid('acr'), name: `${input.productName} · Variant ${'ABC'[i]}`, variant: 'ABC'[i] as AdCreative['variant'],
    palette: input.product?.palette ?? pickPalette(hashStr(input.productName) + i * 11),
    motif: c.motif, headline: c.headline, primaryText: c.primary, cta: 'Shop Now',
    audience, metrics: { impressions: 0, clicks: 0, conversions: 0 },
  }))
  return {
    id: uid('ad'), name: `${input.productName} — ${audience.split('·')[0].trim()}`,
    platform, objective: 'Conversions (Purchases)', status: 'pending_approval',
    audience: {
      gender: audience.toLowerCase().includes('women') ? 'Women' : undefined,
      ageMin: parseInt(audience.match(/(\d{2})\s*[-–]/)?.[1] ?? '22'),
      ageMax: parseInt(audience.match(/[-–]\s*(\d{2})/)?.[1] ?? '38'),
      location: audience.split('·').pop()?.trim() ?? 'Dubai',
      interests: input.product ? [input.product.category, 'Luxury', 'Online shopping'] : ['Fashion', 'Lifestyle'],
    },
    dailyBudget: budget, spend: 0, impressions: 0, reach: 0, clicks: 0, leads: 0, purchases: 0, revenue: 0,
    startDate: nowIso(), structure: { adSets: 2, adsPerSet: creatives.length }, createdBy: 'ai', creatives,
  }
}

// ─── Comment AI reply ────────────────────────────────────────────────────────

export function suggestReplyFor(comment: CommentItem, products: Product[]): string {
  const mentioned = products.find(p => comment.text.toLowerCase().includes(p.name.toLowerCase().split(' ')[0].toLowerCase()))
  const p = mentioned ?? products[0]
  switch (comment.intent) {
    case 'price inquiry':
      return `Hi ${comment.customerName.replace('@', '')}! ${p.name} is ${fmtAed(p.price)}${p.compareAtPrice ? ` (launch price — down from ${fmtAed(p.compareAtPrice)})` : ''}. ${p.salesArguments[0]}. I'll DM you the link so you can order in one tap ✨`
    case 'product question':
      return `Great question, ${comment.customerName.replace('@', '')}! ${p.faqs[0]?.a ?? p.features[0] + '.'} ${p.shipping}. Want me to DM you the full details?`
    case 'purchase intent':
      return `${comment.customerName.replace('@', '')}, great choice! 🎉 ${p.name} is in stock (${p.inventory} left). I'm sending you a DM with the checkout link + current offer — it takes 30 seconds to order.`
    case 'objection':
      return `Fair point! ${p.objections[0]?.response ?? 'Here\'s why customers love it: ' + p.benefits[0]}. Happy to answer any other questions here or in DMs 💛`
    case 'complaint':
      return `We're so sorry to hear this 💛 Please DM us your order number — we'll make it right immediately with a full refund or replacement, your choice.`
    case 'praise':
      return `This made our whole team smile 🥰 Thank you for the love, ${comment.customerName.replace('@', '')}!`
    default:
      return `Thank you, ${comment.customerName.replace('@', '')}! 💜 DM us anytime — we reply within minutes.`
  }
}

// ─── Lead next-best-action ───────────────────────────────────────────────────

export function nextBestAction(c: Customer): string {
  if (c.stage === 'won') return 'Confirm fulfilment, then enrol in post-purchase care sequence'
  if (c.stage === 'lost') return 'Archive lead — optionally add to quarterly win-back campaign'
  if (c.stage === 'negotiating') return 'Close the deal: confirm terms, send final quote and payment link'
  if (c.leadScore >= 80) return 'Send checkout link + urgency (low stock / offer deadline) via WhatsApp'
  if (c.leadScore >= 65) return 'Send product info + social proof, offer size/colour help'
  if (c.leadScore >= 45) return 'Share styling content and ask an engagement question'
  return 'Nurture with brand content; avoid hard sell'
}

// ─── Ads metrics derivation ──────────────────────────────────────────────────

export function campaignKpis(c: AdCampaign) {
  const ctr = c.impressions ? (c.clicks / c.impressions) * 100 : 0
  const cpc = c.clicks ? c.spend / c.clicks : 0
  const cpm = c.impressions ? (c.spend / c.impressions) * 1000 : 0
  const cpa = c.purchases ? c.spend / c.purchases : 0
  const roas = c.spend ? c.revenue / c.spend : 0
  return { ctr, cpc, cpm, cpa, roas }
}

export const AD_PLATFORM_LABEL: Record<AdPlatform, string> = {
  meta_ads: 'Meta Ads', instagram_ads: 'Instagram Ads', tiktok_ads: 'TikTok Ads', google_ads: 'Google Ads',
}

export const APPROVAL_LABEL: Record<ApprovalType, string> = {
  publish_content: 'Publish content', bulk_message: 'Bulk message', launch_ads: 'Launch ads',
  budget_increase: 'Budget change', discount: 'Discount', sensitive_message: 'Sensitive message',
}

// ─── Inventory helpers (stock-aware sales UI) ───────────────────────────────

export type StockCheck = { status: 'available' | 'low' | 'out'; total: number; records: InventoryRecord[] }

export function stockCheckFor(productId: string, variantId: string | null, inventory: InventoryRecord[]): StockCheck {
  const records = inventory.filter(i => i.productId === productId && (variantId === null || i.variantId === variantId))
  const total = records.reduce((s, r) => s + r.available, 0)
  const threshold = records.length ? Math.max(...records.map(r => r.lowStockThreshold)) : 5
  const status: StockCheck['status'] = total === 0 ? 'out' : total <= threshold ? 'low' : 'available'
  return { status, total, records }
}

// ─── AI weekly content planner ──────────────────────────────────────────────

const WEEK_THEMES: { day: PlannerDay['day']; theme: PlannerDayTheme; note: (p: string) => string; format: ContentFormat; time: string }[] = [
  { day: 'Monday', theme: 'product_education', note: p => `Educate: how ${p} is made and why it matters`, format: 'instagram_carousel', time: '19:30' },
  { day: 'Tuesday', theme: 'product_showcase', note: p => `Showcase: golden-hour hero shots of ${p}`, format: 'instagram_post', time: '19:30' },
  { day: 'Wednesday', theme: 'problem_solution', note: p => `Problem → solution: the everyday struggle ${p} fixes`, format: 'tiktok_concept', time: '13:00' },
  { day: 'Thursday', theme: 'carousel', note: p => `5-slide carousel: style ${p} three ways`, format: 'instagram_carousel', time: '20:00' },
  { day: 'Friday', theme: 'promotion', note: p => `Promotion: weekend offer on ${p} with urgency`, format: 'instagram_story', time: '18:00' },
  { day: 'Saturday', theme: 'engagement', note: () => `Engagement: this-or-that poll + reply to comments`, format: 'instagram_story', time: '12:00' },
  { day: 'Sunday', theme: 'brand_story', note: () => `Brand story: founder note or behind-the-scenes`, format: 'instagram_post', time: '17:00' },
]

export function generateWeeklyPlan(products: Product[]): PlannerDay[] {
  return WEEK_THEMES.map((t, i) => ({
    day: t.day, theme: t.theme, productId: products[i % Math.max(1, products.length)]?.id,
    note: t.note(products[i % Math.max(1, products.length)]?.name ?? 'your hero product'),
    format: t.format, time: t.time, approved: false,
  }))
}

export const PLANNER_THEME_LABEL: Record<PlannerDayTheme, string> = {
  product_education: 'Product education', product_showcase: 'Product showcase', problem_solution: 'Customer problem / solution',
  carousel: 'Carousel', promotion: 'Promotion', engagement: 'Engagement', brand_story: 'Brand story',
}

export function taskFromCommand(command: string, parsed: ParsedCommand): AiTask {
  return {
    id: uid('task'), command, status: parsed.requiresApproval ? 'awaiting_approval' : 'running',
    progress: parsed.requiresApproval ? 50 : 25,
    createdAt: nowIso(),
    steps: parsed.steps.map(s => ({ ...s, status: 'pending' as const })),
    result: parsed.requiresApproval ? undefined : parsed.result,
  }
}
