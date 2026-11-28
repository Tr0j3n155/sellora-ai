import type {
  AccountGroup, AppNotification, BusinessProfile, AdCampaign, AdSet, AiActivity, AiConfig, AiTask, Approval, CommentItem,
  ContentItem, Conversation, Customer, DayMetric, FollowUpEnrollment, FollowUpSequence,
  GeneratedImage, Insight, InventoryRecord, MediaAsset, MediaFolder, Order, Product,
  ProductVariant, SocialIntegration, Warehouse,
} from './types'

// Deterministic "now" anchor so mock data stays coherent between reloads.
const now = new Date()
const d = (offsetDays: number, hh = 12, mm = 0) => {
  const t = new Date(now)
  t.setDate(t.getDate() + offsetDays)
  t.setHours(hh, mm, 0, 0)
  return t.toISOString()
}
const hm = (offsetMin: number) => {
  const t = new Date(now.getTime() + offsetMin * 60000)
  return t.toISOString()
}

export const businessProfile: BusinessProfile = {
  name: 'Luna & Bloom',
  description: 'Dubai-based fashion & lifestyle boutique offering curated luxury handbags, signature perfumes and statement jewellery for modern women.',
  industry: 'Fashion & Lifestyle Retail',
  targetAudience: 'Women 20–40, UAE & GCC, mid-to-premium income, active on Instagram & TikTok',
  location: 'Dubai, United Arab Emirates',
  brandVoice: 'Elegant, warm, confident — never pushy. Emojis used sparingly ✨',
  brandColors: ['#7C3AED', '#E879F9', '#F59E0B', '#111111'],
  website: 'https://lunaandbloom.ae',
  email: 'hello@lunaandbloom.ae',
  phone: '+971 50 123 4567',
  goals: [
    'Grow Instagram to 50k followers this quarter',
    'Increase WhatsApp sales conversion above 25%',
    'Launch the Aurora Handbag collection across GCC',
    'Keep blended ROAS above 4.0',
  ],
}

export const aiConfig: AiConfig = {
  autonomy: 'approve_first',
  creativity: 70,
  approvalPublish: true,
  approvalBulkMessages: true,
  approvalAds: true,
  approvalDiscounts: true,
  approvalSensitive: true,
  workingHours: '09:00 – 22:00 (GST)',
}

// ─── Integrations (multi-account: several accounts per platform) ───────────

export const accountGroups: AccountGroup[] = [
  { id: 'grp-retail', name: 'Retail stores', color: '#7C3AED' },
  { id: 'grp-ecom', name: 'E-commerce', color: '#DB2777' },
  { id: 'grp-service', name: 'Customer service', color: '#0D9488' },
]

export const integrations: SocialIntegration[] = [
  { id: 'int-ig', platform: 'instagram', accountName: 'Luna & Bloom', handle: '@brand_main', status: 'connected', permissions: ['Publish content', 'Read comments', 'Read & reply DMs', 'Read insights'], lastSync: hm(-14), followers: 34200, connectedAt: d(-120), adapter: 'instagram-official', avatarColor: '#DD2A7B', groupId: 'grp-ecom', isDefault: true, contentPublished: 128, messagesCount: 1840, leadsCount: 412, revenue: 38400, connectionMode: 'sandbox' },
  { id: 'int-ig-store', platform: 'instagram', accountName: 'Luna & Bloom Store', handle: '@brand_store', status: 'connected', permissions: ['Publish content', 'Read comments', 'Read & reply DMs', 'Read insights'], lastSync: hm(-16), followers: 9840, connectedAt: d(-84), adapter: 'instagram-official', avatarColor: '#8134AF', groupId: 'grp-retail', contentPublished: 64, messagesCount: 620, leadsCount: 158, revenue: 15200, connectionMode: 'sandbox' },
  { id: 'int-ig-uae', platform: 'instagram', accountName: 'Luna & Bloom UAE', handle: '@brand_uae', status: 'connected', permissions: ['Publish content', 'Read comments', 'Read & reply DMs', 'Read insights'], lastSync: hm(-26), followers: 5620, connectedAt: d(-40), adapter: 'instagram-official', avatarColor: '#F58529', groupId: 'grp-retail', contentPublished: 31, messagesCount: 214, leadsCount: 64, revenue: 6100, connectionMode: 'sandbox' },
  { id: 'int-fb', platform: 'facebook', accountName: 'Brand Main', handle: 'fb.com/brandmain', status: 'connected', permissions: ['Publish content', 'Read comments', 'Messenger'], lastSync: hm(-32), followers: 12800, connectedAt: d(-120), adapter: 'facebook-official', avatarColor: '#1877F2', groupId: 'grp-ecom', isDefault: true, contentPublished: 87, messagesCount: 940, leadsCount: 226, revenue: 21700, connectionMode: 'sandbox' },
  { id: 'int-fb-store', platform: 'facebook', accountName: 'Brand Store', handle: 'fb.com/brandstore', status: 'connected', permissions: ['Publish content', 'Read comments', 'Messenger'], lastSync: hm(-47), followers: 3410, connectedAt: d(-70), adapter: 'facebook-official', avatarColor: '#0C59C8', groupId: 'grp-retail', contentPublished: 22, messagesCount: 180, leadsCount: 41, revenue: 3800, connectionMode: 'sandbox' },
  { id: 'int-wa', platform: 'whatsapp', accountName: 'Sales', handle: '+971 50 123 4567', status: 'connected', permissions: ['Send messages', 'Catalog', 'Templates', 'Webhooks'], lastSync: hm(-4), followers: 0, connectedAt: d(-95), adapter: 'whatsapp-official', avatarColor: '#25D366', groupId: 'grp-service', isDefault: true, contentPublished: 0, messagesCount: 3260, leadsCount: 640, revenue: 58200, connectionMode: 'sandbox' },
  { id: 'int-wa-support', platform: 'whatsapp', accountName: 'Support', handle: '+971 50 987 6543', status: 'connected', permissions: ['Send messages', 'Templates'], lastSync: hm(-11), followers: 0, connectedAt: d(-52), adapter: 'whatsapp-official', avatarColor: '#128C7E', groupId: 'grp-service', contentPublished: 0, messagesCount: 1480, leadsCount: 92, revenue: 7400, connectionMode: 'sandbox' },
  { id: 'int-tt', platform: 'tiktok', accountName: 'Brand', handle: '@brand', status: 'expiring', permissions: ['Publish content', 'Read comments'], lastSync: hm(-180), followers: 21400, connectedAt: d(-60), adapter: 'tiktok-official', avatarColor: '#FE2C55', groupId: 'grp-ecom', isDefault: true, contentPublished: 45, messagesCount: 320, leadsCount: 130, revenue: 6080, connectionMode: 'sandbox' },
  { id: 'int-tt-products', platform: 'tiktok', accountName: 'Products', handle: '@brand.products', status: 'connected', permissions: ['Publish content', 'Read comments'], lastSync: hm(-140), followers: 4260, connectedAt: d(-30), adapter: 'tiktok-official', avatarColor: '#25F4EE', groupId: 'grp-ecom', contentPublished: 12, messagesCount: 64, leadsCount: 18, revenue: 1200, connectionMode: 'sandbox' },
  { id: 'int-sc', platform: 'snapchat', accountName: 'Luna & Bloom', handle: '@lunabloom', status: 'connected', permissions: ['Account identity (Login Kit)'], lastSync: hm(-55), followers: 7600, connectedAt: d(-45), adapter: 'snapchat-official', avatarColor: '#FFFC00', groupId: 'grp-ecom', isDefault: true, contentPublished: 0, messagesCount: 0, leadsCount: 0, revenue: 0, connectionMode: 'sandbox' },
  { id: 'int-x', platform: 'x', accountName: 'Luna & Bloom', handle: '@lunabloom', status: 'connected', permissions: ['Publish posts', 'Read replies', 'Read DMs (tier-gated)'], lastSync: hm(-38), followers: 5120, connectedAt: d(-75), adapter: 'x-official', avatarColor: '#1a1a1a', groupId: 'grp-ecom', isDefault: true, contentPublished: 210, messagesCount: 96, leadsCount: 22, revenue: 3100, connectionMode: 'sandbox' },
  { id: 'int-yt', platform: 'youtube', accountName: 'Luna & Bloom', handle: '@lunaandbloom', status: 'disconnected', permissions: [], lastSync: '—', followers: 0, adapter: 'youtube-data-api (mock)', avatarColor: '#FF0000', contentPublished: 0, messagesCount: 0, leadsCount: 0, revenue: 0, connectionMode: 'sandbox' },
  { id: 'int-li', platform: 'linkedin', accountName: 'Luna & Bloom', handle: 'linkedin.com/company/lunaandbloom', status: 'disconnected', permissions: [], lastSync: '—', followers: 0, adapter: 'linkedin-marketing-api (mock)', avatarColor: '#0A66C2', contentPublished: 0, messagesCount: 0, leadsCount: 0, revenue: 0, connectionMode: 'sandbox' },
]

// ─── Products ────────────────────────────────────────────────────────────────

export const products: Product[] = [
  {
    id: 'p-aurora', name: 'Aurora Leather Handbag', category: 'Handbags',
    description: 'A structured top-handle handbag in pebbled Italian leather with a detachable gold chain strap and suede interior. The signature piece of the Aurora collection.',
    price: 890, compareAtPrice: 1150, palette: ['#7C3AED', '#3B0764'], motif: '👜',
    features: ['Full-grain Italian leather', 'Detachable gold chain strap', 'Suede-lined interior with card slots', 'Gold-tone magnetic closure', 'Dust bag & authenticity card included'],
    benefits: ['Elevates both day and evening looks', 'Hands-free versatility', 'Holds daily essentials without bulk', 'A timeless investment piece'],
    inventory: 42, productUrl: 'https://lunaandbloom.ae/products/aurora-handbag', purchaseUrl: 'https://lunaandbloom.ae/cart/aurora-handbag',
    shipping: 'Free express shipping across UAE · 1–2 days · GCC 3–5 days',
    returns: '14-day free returns, unused condition',
    faqs: [
      { q: 'Is the strap adjustable?', a: 'Yes — the leather top handle is fixed and the gold chain is detachable and adjustable.' },
      { q: 'Does it fit an iPhone 15 Pro Max?', a: 'Comfortably, plus a compact wallet, keys and sunglasses.' },
      { q: 'Is it real leather?', a: 'Yes, full-grain Italian leather from a Gold-Rated tannery.' },
    ],
    objections: [
      { objection: 'It\'s too expensive', response: 'It\'s full-grain Italian leather with hardware that won\'t tarnish — cost-per-wear over 5 years is less than a coffee a week, and it holds resale value.' },
      { objection: 'Will it fit my daily items?', response: 'It fits a large phone, compact wallet, keys, sunglasses and a small perfume — the essentials, beautifully.' },
      { objection: 'I\'m not sure about the color', response: 'Aurora comes in Ivory, Noir and Caramel — I can send photos of each in daylight. Ivory is our bestseller.' },
    ],
    salesArguments: ['Italian full-grain leather at a price competitors charge for coated canvas', 'Detachable chain = 2 bags in 1 (day + evening)', 'Bestseller with 4.9★ across 380+ reviews', 'Free engraving until Sunday'],
    sku: 'LB-AUR', options: [{ name: 'Colour', values: ['Ivory', 'Noir', 'Caramel'] }],
  },
  {
    id: 'p-velvet', name: 'Velvet Nuit Eau de Parfum', category: 'Fragrance',
    description: 'A warm, magnetic evening fragrance — black velvet plum, burnt rose and vanilla absolu in a hand-finished amber glass bottle. 50ml, 12-hour wear.',
    price: 240, palette: ['#E879F9', '#4A044E'], motif: '🌸',
    features: ['Eau de Parfum, 22% concentration', '12+ hour longevity', 'Vegan & cruelty-free', 'Refillable amber glass bottle', 'Crafted in Grasse, France'],
    benefits: ['Signature evening scent that gets complimented', 'Refill program saves 30% on repurchases', 'Perfect luxury gift with free wrapping'],
    inventory: 118, productUrl: 'https://lunaandbloom.ae/products/velvet-nuit', purchaseUrl: 'https://lunaandbloom.ae/cart/velvet-nuit',
    shipping: 'Same-day delivery in Dubai · Free shipping over AED 200',
    returns: 'Sealed items can be exchanged within 14 days',
    faqs: [
      { q: 'Is it more sweet or floral?', a: 'It opens with burnt rose, dries down to warm vanilla-plum. Balanced, slightly sweet.' },
      { q: 'How strong is the sillage?', a: 'Moderate-high — noticeable within arm\'s length, not overpowering.' },
    ],
    objections: [
      { objection: 'I can\'t smell perfumes online', response: 'We offer a AED 30 discovery set — the AED 30 is fully credited toward your full bottle.' },
      { objection: 'Will it last in Dubai heat?', response: 'It\'s 22% concentration — it holds 12+ hours even in July. Apply on pulse points in the evening and it outlasts the night.' },
    ],
    salesArguments: ['Compliment-magnet scent — our most re-purchased fragrance', 'Refillable bottle = sustainable + 30% cheaper refills', 'Free gift wrap + handwritten card for gifting'],
    sku: 'LB-VN50', options: [{ name: 'Size', values: ['50ml', '100ml'] }],
  },
  {
    id: 'p-solstice', name: 'Solstice 18k Gold Earrings', category: 'Jewellery',
    description: 'Featherlight 18k gold-plated hoop earrings with a sculpted sun-ray texture. Hypoallergenic, tarnish-resistant, made for everyday luxury.',
    price: 320, palette: ['#F59E0B', '#78350F'], motif: '✨',
    features: ['18k gold plating over recycled brass', 'Hypoallergenic posts', 'Water & tarnish resistant', '3.2g — barely-there feel'],
    benefits: ['Everyday glow that survives showers and gyms', 'Sensitive-ear friendly', 'Layers beautifully with the Solstice pendant'],
    inventory: 67, productUrl: 'https://lunaandbloom.ae/products/solstice-earrings', purchaseUrl: 'https://lunaandbloom.ae/cart/solstice-earrings',
    shipping: 'Free tracked shipping across UAE',
    returns: '30-day returns including pierced earrings',
    faqs: [{ q: 'Do they tarnish?', a: 'No — the 18k plating is sealed against water and sweat.' }],
    objections: [{ objection: 'Gold-plated turns green', response: 'These are sealed 18k plating over hypoallergenic recycled brass — zero green ears, guaranteed, or full refund.' }],
    salesArguments: ['Waterproof & gym-proof — no "taking jewellery off" routine', 'Under AED 350 for 18k gold look', 'Pairs with Solstice pendant for a set discount'],
    sku: 'LB-SOL', options: [{ name: 'Finish', values: ['Gold', 'Rose Gold'] }],
  },
  {
    id: 'p-mira', name: 'Mira Silk Midi Dress', category: 'Dresses',
    description: 'A bias-cut silk midi in champagne with a cowl back and adjustable straps. Designed for Dubai evenings — breezy, elegant, effortlessly flattering.',
    price: 540, compareAtPrice: 690, palette: ['#FBBF24', '#7C2D12'], motif: '👗',
    features: ['100% mulberry silk, 22 momme', 'Bias-cut for fluid drape', 'Cowl back with tie detail', 'Adjustable straps, lined bodice'],
    benefits: ['Flatters every body type', 'Washes beautifully at home', 'Dresses up or down with flats or heels'],
    inventory: 23, productUrl: 'https://lunaandbloom.ae/products/mira-dress', purchaseUrl: 'https://lunaandbloom.ae/cart/mira-dress',
    shipping: 'Free express shipping across UAE · 1–2 days',
    returns: '14-day free returns with free size exchange',
    faqs: [{ q: 'Is it true to size?', a: 'Yes — bias cut skims the body. Size down only if between sizes and want it snug.' }],
    objections: [{ objection: 'Silk is high maintenance', response: 'It\'s machine-washable on cold with the mesh bag included — no dry cleaning needed.' }],
    salesArguments: ['22-momme mulberry silk (most "silk" dresses are 16 or lower)', 'Best-dressed guest at every wedding, guaranteed', 'Only 23 pieces left this season'],
    sku: 'LB-MIR', options: [{ name: 'Size', values: ['XS', 'S', 'M', 'L'] }, { name: 'Colour', values: ['Champagne', 'Noir'] }],
  },
  {
    id: 'p-lumiere', name: 'Lumière Mini Bag', category: 'Handbags',
    description: 'A compact crossbody in glossy patent finish with a pearl-top clasp — the perfect plus-one for dinners, brunches and events.',
    price: 420, palette: ['#F472B6', '#831843'], motif: '👛',
    features: ['Glossy patent leather finish', 'Freshwater pearl clasp', 'Adjustable crossbody strap', 'Fits phone, card holder & lipstick'],
    benefits: ['The "going-out" bag that fits everything that matters', 'Gift-ready packaging', 'Matches every outfit — true neutral'],
    inventory: 58, productUrl: 'https://lunaandbloom.ae/products/lumiere-bag', purchaseUrl: 'https://lunaandbloom.ae/cart/lumiere-bag',
    shipping: 'Same-day delivery in Dubai',
    returns: '14-day free returns',
    faqs: [{ q: 'What fits inside?', a: 'iPhone, card holder, lipstick and keys — the essentials, by design.' }],
    objections: [{ objection: 'Too small', response: 'It\'s intentionally mini — it fits exactly what you actually carry at dinner. If you need a work bag, Aurora is its big sister.' }],
    salesArguments: ['Most-gifted piece this quarter', 'Pearl clasp detail gets asked about — conversation starter', 'AED 420 with free engraving this week'],
    sku: 'LB-LUM', options: [{ name: 'Colour', values: ['Pearl', 'Noir'] }],
  },
]

// ─── Warehouses, variants & inventory ───────────────────────────────────────

export const warehouses: Warehouse[] = [
  { id: 'wh-dxb', name: 'Dubai Flagship Stockroom', city: 'Dubai' },
  { id: 'wh-aum', name: 'Al Quoz Fulfilment Hub', city: 'Dubai' },
  { id: 'wh-auh', name: 'Abu Dhabi Boutique', city: 'Abu Dhabi' },
]

const v = (id: string, productId: string, name: string, sku: string, opts: { name: string; value: string }[], priceDelta: number, palette: [string, string]): ProductVariant =>
  ({ id, productId, name, sku, options: opts, priceDelta, palette })

export const variants: ProductVariant[] = [
  v('v-aur-1', 'p-aurora', 'Ivory', 'LB-AUR-IVO', [{ name: 'Colour', value: 'Ivory' }], 0, ['#F5F5F4', '#D6D3D1']),
  v('v-aur-2', 'p-aurora', 'Noir', 'LB-AUR-NOR', [{ name: 'Colour', value: 'Noir' }], 0, ['#111827', '#374151']),
  v('v-aur-3', 'p-aurora', 'Caramel', 'LB-AUR-CAR', [{ name: 'Colour', value: 'Caramel' }], 40, ['#D97706', '#92400E']),
  v('v-vel-1', 'p-velvet', '50ml', 'LB-VN50', [{ name: 'Size', value: '50ml' }], 0, ['#E879F9', '#4A044E']),
  v('v-vel-2', 'p-velvet', '100ml', 'LB-VN100', [{ name: 'Size', value: '100ml' }], 160, ['#C026D3', '#4A044E']),
  v('v-sol-1', 'p-solstice', 'Gold', 'LB-SOL-G', [{ name: 'Finish', value: 'Gold' }], 0, ['#F59E0B', '#B45309']),
  v('v-sol-2', 'p-solstice', 'Rose Gold', 'LB-SOL-RG', [{ name: 'Finish', value: 'Rose Gold' }], 20, ['#FB7185', '#9F1239']),
  v('v-mir-1', 'p-mira', 'S · Champagne', 'LB-MIR-S-CH', [{ name: 'Size', value: 'S' }, { name: 'Colour', value: 'Champagne' }], 0, ['#FBBF24', '#D97706']),
  v('v-mir-2', 'p-mira', 'M · Champagne', 'LB-MIR-M-CH', [{ name: 'Size', value: 'M' }, { name: 'Colour', value: 'Champagne' }], 0, ['#FBBF24', '#B45309']),
  v('v-mir-3', 'p-mira', 'L · Champagne', 'LB-MIR-L-CH', [{ name: 'Size', value: 'L' }, { name: 'Colour', value: 'Champagne' }], 0, ['#F59E0B', '#92400E']),
  v('v-mir-4', 'p-mira', 'M · Noir', 'LB-MIR-M-NO', [{ name: 'Size', value: 'M' }, { name: 'Colour', value: 'Noir' }], 0, ['#111827', '#1F2937']),
  v('v-lum-1', 'p-lumiere', 'Pearl', 'LB-LUM-PE', [{ name: 'Colour', value: 'Pearl' }], 0, ['#F9A8D4', '#FBCFE8']),
  v('v-lum-2', 'p-lumiere', 'Noir', 'LB-LUM-NO', [{ name: 'Colour', value: 'Noir' }], 0, ['#111827', '#374151']),
]

const inv = (id: string, productId: string, variantId: string | null, sku: string, warehouseId: string, available: number, reserved: number, threshold = 10): InventoryRecord =>
  ({ id, productId, variantId, sku, warehouseId, available, reserved, lowStockThreshold: threshold, updatedAt: hm(-30) })

export const inventory: InventoryRecord[] = [
  inv('inv-1', 'p-aurora', 'v-aur-1', 'LB-AUR-IVO', 'wh-dxb', 18, 4, 8),
  inv('inv-2', 'p-aurora', 'v-aur-1', 'LB-AUR-IVO', 'wh-aum', 9, 2, 8),
  inv('inv-3', 'p-aurora', 'v-aur-2', 'LB-AUR-NOR', 'wh-dxb', 11, 1, 8),
  inv('inv-4', 'p-aurora', 'v-aur-3', 'LB-AUR-CAR', 'wh-aum', 4, 3, 8),
  inv('inv-5', 'p-velvet', 'v-vel-1', 'LB-VN50', 'wh-dxb', 74, 6, 20),
  inv('inv-6', 'p-velvet', 'v-vel-2', 'LB-VN100', 'wh-aum', 32, 2, 10),
  inv('inv-7', 'p-solstice', 'v-sol-1', 'LB-SOL-G', 'wh-dxb', 41, 5, 15),
  inv('inv-8', 'p-solstice', 'v-sol-2', 'LB-SOL-RG', 'wh-aum', 3, 0, 10),
  inv('inv-9', 'p-mira', 'v-mir-1', 'LB-MIR-S-CH', 'wh-dxb', 6, 2, 6),
  inv('inv-10', 'p-mira', 'v-mir-2', 'LB-MIR-M-CH', 'wh-dxb', 9, 3, 6),
  inv('inv-11', 'p-mira', 'v-mir-3', 'LB-MIR-L-CH', 'wh-auh', 5, 0, 5),
  inv('inv-12', 'p-mira', 'v-mir-4', 'LB-MIR-M-NO', 'wh-auh', 0, 0, 4),
  inv('inv-13', 'p-lumiere', 'v-lum-1', 'LB-LUM-PE', 'wh-dxb', 37, 4, 12),
  inv('inv-14', 'p-lumiere', 'v-lum-2', 'LB-LUM-NO', 'wh-aum', 17, 2, 8),
]

// ─── Content library ─────────────────────────────────────────────────────────

export const content: ContentItem[] = [
  { id: 'c-1', title: 'Aurora — Golden Hour Launch', productId: 'p-aurora', objective: 'Launch promotion', platform: 'instagram', format: 'instagram_post', audience: 'Women 20–35, Dubai', tone: 'Elegant & warm', offer: 'Free engraving this week', idea: 'Golden-hour rooftop shot: Aurora against the Dubai skyline, chain catching last light.', caption: 'Meet Aurora — where Italian leather meets golden hour. ✨\n\nStructured by day, chain-strap by night. Your essentials, elevated.\n\nFree engraving this week only.', headline: 'The Bag Dubai Has Been Waiting For', cta: 'Shop Aurora →', hashtags: ['#LunaBloom', '#AuroraBag', '#DubaiFashion', '#HandbagLovers', '#LuxuryStyle'], recommendedTime: 'Sun–Thu 19:30 GST', status: 'published', publishedAt: d(-3, 19, 30), imageId: 'img-1', createdAt: d(-4), engagement: { likes: 2140, comments: 132, shares: 96, saves: 410, reach: 28400 }, createdBy: 'ai' },
  { id: 'c-2', title: 'Velvet Nuit — Evening Ritual', productId: 'p-velvet', objective: 'Product awareness', platform: 'instagram', format: 'instagram_carousel', audience: 'Women 22–38, UAE', tone: 'Sensual & poetic', idea: '5-slide carousel: bottle in moonlight → texture swatch → notes pyramid → woman applying → CTA.', caption: 'Some evenings deserve a signature. 🌙\n\nVelvet Nuit — burnt rose, black plum, vanilla absolu. 12 hours of staying power.\n\nSlide 4 is your sign.', headline: 'Your Evening Signature', cta: 'Discover the scent →', hashtags: ['#VelvetNuit', '#PerfumeLover', '#EveningScent', '#DubaiNights', '#FragranceAddict'], recommendedTime: 'Thu–Sat 21:00 GST', status: 'scheduled', scheduledAt: d(1, 21, 0), imageId: 'img-2', createdAt: d(-1), createdBy: 'ai' },
  { id: 'c-3', title: 'Solstice — Gym to Brunch', productId: 'p-solstice', objective: 'Lifestyle engagement', platform: 'tiktok', format: 'tiktok_concept', audience: 'Women 20–30, GCC', tone: 'Playful & energetic', idea: 'POV trend: "Jewellery that survives your whole day" — gym, shower, brunch montage, earrings never come off.', caption: 'POV: you never take your earrings off. Because you don\'t have to. ✨ #Solstice', headline: 'Jewellery That Survives Your Whole Day', cta: 'Get waterproof shine →', hashtags: ['#TikTokMadeMeBuyIt', '#WaterproofJewelry', '#DubaiTikTok', '#EverydayLuxury'], recommendedTime: 'Fri–Sun 13:00 GST', status: 'scheduled', scheduledAt: d(2, 13, 0), createdAt: d(-1), createdBy: 'ai' },
  { id: 'c-4', title: 'Mira Dress — Wedding Guest Edit', productId: 'p-mira', objective: 'Seasonal campaign', platform: 'instagram', format: 'instagram_story', audience: 'Women 24–40, Dubai & Abu Dhabi', tone: 'Elegant', idea: '3-frame story: champagne silk in motion → size-inclusive fit clip → "RSVP yes" CTA sticker.', caption: 'Wedding season, solved. The Mira silk midi — RSVP-worthy in one slide.', headline: 'RSVP: Yes.', cta: 'Tap to shop →', hashtags: ['#WeddingGuest', '#SilkDress', '#DubaiEvents'], recommendedTime: 'Wed–Fri 18:00 GST', status: 'published', publishedAt: d(-2, 18, 0), createdAt: d(-3), engagement: { likes: 890, comments: 47, shares: 210, saves: 180, reach: 15600 }, createdBy: 'ai' },
  { id: 'c-5', title: 'Lumière — Gift Guide Feature', productId: 'p-lumiere', objective: 'Gifting promotion', platform: 'facebook', format: 'facebook_post', audience: 'Women 25–45, UAE', tone: 'Warm & helpful', idea: 'Mini gift-guide graphic: Lumière + Velvet Nuit + Solstice trio with ribbon, "the birthday trio".', caption: 'The birthday trio she\'ll actually use: Lumière mini bag, Velvet Nuit, Solstice earrings. Wrapped, carded, delivered. 🎁', headline: 'The Birthday Trio', cta: 'Send the perfect gift →', hashtags: ['#GiftIdeas', '#DubaiGifting', '#BirthdayGift'], recommendedTime: 'Sat 11:00 GST', status: 'draft', createdAt: d(0, 9, 15), createdBy: 'ai' },
  { id: 'c-6', title: 'Aurora — LinkedIn Brand Story', productId: 'p-aurora', objective: 'Brand authority', platform: 'linkedin', format: 'linkedin_post', audience: 'Regional retail professionals', tone: 'Professional & proud', idea: 'Founder-style post: building a Dubai lifestyle brand, artisan partnerships, leather sourcing story.', caption: 'Why we fly to Milan twice a year for leather. A note on craft, sourcing, and building Luna & Bloom from Dubai. 🇦🇪🇮🇹', headline: 'Built in Dubai. Crafted in Milan.', cta: 'Read the full story on our site', hashtags: ['#DubaiBusiness', '#FashionRetail', '#BrandStory'], recommendedTime: 'Tue–Wed 08:30 GST', status: 'draft', createdAt: d(0, 10, 0), createdBy: 'ai' },
  { id: 'c-7', title: 'Velvet Nuit — YouTube Title', productId: 'p-velvet', objective: 'Video discoverability', platform: 'youtube', format: 'youtube_title', audience: 'Fragrance enthusiasts, GCC', tone: 'Curious', idea: 'Video concept: "The Compliment Scent" — 60s short on Velvet Nuit dry-down.', caption: 'The Compliment Scent — Why Velvet Nuit Gets Asked About | Luna & Bloom', headline: 'The Compliment Scent 🌙', cta: 'Watch & discover', hashtags: ['#PerfumeReview', '#FragranceTok'], recommendedTime: 'Fri 17:00 GST', status: 'failed', createdAt: d(-1), createdBy: 'ai' },
  { id: 'c-8', title: 'Solstice — UGC Repost', productId: 'p-solstice', objective: 'Social proof', platform: 'instagram', format: 'instagram_post', audience: 'Women 20–35, UAE', tone: 'Authentic', idea: 'Repost @sarah.dxb story wearing Solstice at brunch with quote sticker.', caption: '@sarah.dxb hasn\'t taken these off in 6 weeks. Waterproof, sweat-proof, compliment-proof. ✨', headline: '6 Weeks, Never Off', cta: 'Shop Solstice →', hashtags: ['#Solstice', '#CustomerLove', '#EverydayGold'], recommendedTime: 'Sun 12:00 GST', status: 'published', publishedAt: d(-5, 12, 0), createdAt: d(-6), engagement: { likes: 1320, comments: 88, shares: 41, saves: 260, reach: 19200 }, createdBy: 'ai' },
  { id: 'c-9', title: 'Aurora — TikTok Unboxing Script', productId: 'p-aurora', objective: 'Launch promotion', platform: 'tiktok', format: 'tiktok_script', audience: 'Women 20–30, GCC', tone: 'Exciting', idea: 'ASMR unboxing script: dust bag pull, engraving close-up, chain snap, outfit transition.', caption: 'ASMR: your new Aurora arriving. 🔊 Sound on.', headline: 'Sound ON for this one 🎧', cta: 'Link in bio — free engraving', hashtags: ['#UnboxingASMR', '#AuroraBag', '#LuxuryUnboxing'], recommendedTime: 'Thu 20:00 GST', status: 'scheduled', scheduledAt: d(3, 20, 0), createdAt: d(-1), createdBy: 'ai' },
]

// ─── AI images ───────────────────────────────────────────────────────────────

export const images: GeneratedImage[] = [
  { id: 'img-1', prompt: 'Luxury promotional image for the Aurora handbag — golden hour rooftop, Dubai skyline bokeh', productId: 'p-aurora', style: 'Editorial luxury', palette: ['#F59E0B', '#1C0A33'], motif: '👜', aspect: '4:5', withLogo: true, overlayText: 'The Bag Dubai Has Been Waiting For', createdAt: d(-4), usedIn: 'c-1' },
  { id: 'img-2', prompt: 'Moody perfume still-life — Velvet Nuit bottle with plum smoke and silk draping', productId: 'p-velvet', style: 'Dark glam', palette: ['#E879F9', '#170024'], motif: '🌸', aspect: '4:5', withLogo: true, overlayText: 'Your Evening Signature', createdAt: d(-1), usedIn: 'c-2' },
  { id: 'img-3', prompt: 'Clean e-commerce hero shot — Solstice earrings on champagne silk with sun-rays', productId: 'p-solstice', style: 'Bright minimal', palette: ['#FBBF24', '#3B2200'], motif: '✨', aspect: '1:1', withLogo: false, overlayText: 'Waterproof. Sweat-proof. You-proof.', createdAt: d(-2) },
]

// ─── Customers ───────────────────────────────────────────────────────────────

export const customers: Customer[] = [
  { id: 'cu-1', name: 'Sarah Al Mansouri', phone: '+971 50 445 2210', email: 'sarah.m@gmail.com', avatarColor: '#7C3AED', socials: [{ platform: 'instagram', handle: '@sarah.dxb' }, { platform: 'whatsapp', handle: '+971 50 445 2210' }], productsDiscussed: ['p-aurora', 'p-solstice'], productsViewed: ['p-aurora'], leadScore: 92, stage: 'interested', intent: 'high', purchaseHistory: [{ productId: 'p-lumiere', date: d(-40), amount: 420 }], tags: ['VIP', 'Repeat buyer', 'Dubai Marina'], notes: 'Loves ivory pieces. Asked about Aurora engraving twice — send engraving deadline reminder. Prefers WhatsApp over calls.', location: 'Dubai Marina', lastActive: hm(-25), source: 'whatsapp', timeline: [
    { id: 'tl-1a', kind: 'followed', text: 'Followed @brand_main on Instagram', at: d(-60), channel: 'instagram' },
    { id: 'tl-1b', kind: 'commented', text: 'Commented "obsessed 😍" on the Aurora launch post', at: d(-6), channel: 'instagram' },
    { id: 'tl-1c', kind: 'messaged', text: 'Asked about Aurora availability in ivory via WhatsApp', at: hm(-190), channel: 'whatsapp' },
    { id: 'tl-1d', kind: 'inquiry', text: 'Product inquiry — Aurora Ivory, price confirmed AED 890', at: hm(-30), channel: 'whatsapp' },
    { id: 'tl-1e', kind: 'order', text: 'Order ORD-1040 delivered — Lumière Mini Bag (Pearl)', at: d(-40), channel: 'direct' },
    { id: 'tl-1f', kind: 'review', text: 'Left a 5★ review on Lumière Mini Bag', at: d(-36), channel: 'direct' },
  ] },
  { id: 'cu-2', name: 'Layla Haddad', phone: '+971 55 210 8834', email: 'layla.h@outlook.com', avatarColor: '#DB2777', socials: [{ platform: 'instagram', handle: '@layla.styled' }], productsDiscussed: ['p-velvet'], productsViewed: ['p-velvet'], leadScore: 78, stage: 'qualified', intent: 'high', purchaseHistory: [], tags: ['Fragrance lover', 'Micro-influencer'], notes: 'Bought the discovery set at pop-up. Wants full bottle before her Dubai trip next week. Sent price + refill info.', location: 'Jumeirah', lastActive: hm(-95), source: 'instagram', timeline: [
    { id: 'tl-2a', kind: 'followed', text: 'Followed @brand_main on Instagram', at: d(-90), channel: 'instagram' },
    { id: 'tl-2b', kind: 'messaged', text: 'Asked for Velvet Nuit price in DMs', at: hm(-300), channel: 'instagram' },
    { id: 'tl-2c', kind: 'inquiry', text: 'Discovery-set credit applied — quote AED 210 sent', at: hm(-296), channel: 'instagram' },
    { id: 'tl-2d', kind: 'lead_added', text: 'Added to pipeline as Qualified (score 78)', at: hm(-120), channel: 'direct' },
  ] },
  { id: 'cu-3', name: 'Noura Al Zaabi', phone: '+971 56 908 1123', avatarColor: '#059669', socials: [{ platform: 'whatsapp', handle: '+971 56 908 1123' }], productsDiscussed: ['p-mira'], productsViewed: ['p-mira'], leadScore: 64, stage: 'contacted', intent: 'medium', purchaseHistory: [], tags: ['Wedding season', 'Abu Dhabi'], notes: 'Looking for a wedding-guest dress in 2 weeks. Size M. Concerned about silk care — answered with care instructions.', location: 'Abu Dhabi', lastActive: hm(-240), source: 'whatsapp', assigneeId: 'u-ahmed', timeline: [
    { id: 'tl-3a', kind: 'messaged', text: 'Asked about silk care on WhatsApp', at: hm(-600), channel: 'whatsapp' },
    { id: 'tl-3b', kind: 'lead_added', text: 'Captured as a lead from WhatsApp Sales', at: hm(-595), channel: 'whatsapp' },
    { id: 'tl-3c', kind: 'follow_up', text: 'AI follow-up #1 sent (24h rule) — Mira champagne', at: hm(-240), channel: 'whatsapp' },
  ] },
  { id: 'cu-4', name: 'Emily Carter', phone: undefined, email: 'emily.carter@mail.com', avatarColor: '#D97706', socials: [{ platform: 'webchat', handle: 'Web visitor #8841' }], productsDiscussed: ['p-aurora', 'p-lumiere'], productsViewed: ['p-aurora', 'p-lumiere'], leadScore: 55, stage: 'contacted', intent: 'medium', purchaseHistory: [], tags: ['Tourist', 'Price-sensitive'], notes: 'Visiting Dubai for 5 days. Comparing Aurora vs Lumière. Asked about tax-free shopping — explained VAT refund.', location: 'Downtown Dubai (visiting)', lastActive: hm(-400), source: 'webchat', timeline: [
    { id: 'tl-4a', kind: 'messaged', text: 'Opened web chat asking about tax-free shopping', at: hm(-420), channel: 'webchat' },
    { id: 'tl-4b', kind: 'inquiry', text: 'Compared Aurora vs Lumière — VAT refund explained', at: hm(-418), channel: 'webchat' },
  ] },
  { id: 'cu-5', name: 'Fatima Al Suwaidi', phone: '+971 50 771 3345', avatarColor: '#DC2626', socials: [{ platform: 'whatsapp', handle: '+971 50 771 3345' }, { platform: 'instagram', handle: '@fatima.styles' }], productsDiscussed: ['p-solstice', 'p-lumiere'], productsViewed: ['p-lumiere'], leadScore: 97, stage: 'won', intent: 'high', purchaseHistory: [{ productId: 'p-solstice', date: d(-2), amount: 320 }], tags: ['VIP', 'High AOV', 'Gift buyer'], notes: 'Bought Solstice for herself, now buying Lumière as a gift for sister. Confirm gift wrap + handwritten card. Fast responder — call, don\'t wait.', location: 'Al Barsha', lastActive: hm(-10), source: 'whatsapp', assigneeId: 'u-ahmed', timeline: [
    { id: 'tl-5a', kind: 'order', text: 'Order ORD-1041 — Solstice 18k Gold Earrings delivered', at: d(-2), channel: 'whatsapp' },
    { id: 'tl-5b', kind: 'payment', text: 'Payment received — AED 320 (Solstice)', at: d(-2), channel: 'whatsapp' },
    { id: 'tl-5c', kind: 'delivery', text: 'Courier picked up Lumière gift order — ETA today 6 PM', at: hm(-45), channel: 'whatsapp' },
    { id: 'tl-5d', kind: 'order', text: 'Order ORD-1042 confirmed — Lumière + gift wrap + gold-script card', at: hm(-12), channel: 'whatsapp' },
  ] },
  { id: 'cu-6', name: 'Mariam Khalil', phone: '+971 52 664 9012', avatarColor: '#2563EB', socials: [{ platform: 'messenger', handle: 'Mariam Khalil' }], productsDiscussed: ['p-aurora'], productsViewed: [], leadScore: 38, stage: 'new', intent: 'low', purchaseHistory: [], tags: ['Just browsing'], notes: 'Saw Aurora TikTok, asked general questions. Nudge with style content, not hard sell.', location: 'Sharjah', lastActive: hm(-900), source: 'messenger', timeline: [
    { id: 'tl-6a', kind: 'commented', text: 'Commented on the Aurora TikTok unboxing', at: d(-1), channel: 'instagram' },
    { id: 'tl-6b', kind: 'messaged', text: 'Asked if you ship to Sharjah (Messenger)', at: hm(-900), channel: 'messenger' },
  ] },
  { id: 'cu-7', name: 'Hessa Al Blooshi', phone: '+971 54 330 7789', avatarColor: '#9333EA', socials: [{ platform: 'whatsapp', handle: '+971 54 330 7789' }], productsDiscussed: ['p-velvet', 'p-mira'], productsViewed: ['p-mira'], leadScore: 84, stage: 'interested', intent: 'high', purchaseHistory: [{ productId: 'p-velvet', date: d(-75), amount: 240 }], tags: ['Repeat buyer', 'Fragrance club'], notes: 'Repeat Velvet Nuit customer — eligible for refill discount. Also eyeing Mira dress for Eid event.', location: 'Dubai Hills', lastActive: hm(-60), source: 'whatsapp', assigneeId: 'u-ahmed', timeline: [
    { id: 'tl-7a', kind: 'order', text: 'Order delivered — Velvet Nuit 50ml', at: d(-75), channel: 'whatsapp' },
    { id: 'tl-7b', kind: 'review', text: 'Reviewed Velvet Nuit 5★ — "my signature now"', at: d(-70), channel: 'direct' },
    { id: 'tl-7c', kind: 'inquiry', text: 'Refill request + Mira dress question for Eid', at: hm(-65), channel: 'whatsapp' },
    { id: 'tl-7d', kind: 'follow_up', text: 'Refill discount quote AED 168 sent', at: hm(-62), channel: 'whatsapp' },
  ] },
  { id: 'cu-8', name: 'Zainab Rahimi', phone: '+971 58 145 2201', avatarColor: '#0D9488', socials: [{ platform: 'instagram', handle: '@zainab.ra' }], productsDiscussed: ['p-mira', 'p-aurora'], productsViewed: ['p-mira'], leadScore: 71, stage: 'negotiating', intent: 'high', purchaseHistory: [], tags: ['Carousel engager', 'Saves-heavy'], notes: 'Saved the Mira carousel 3 times, asked about size exchange. High intent — offer free size exchange + express delivery.', location: 'Business Bay', lastActive: hm(-150), source: 'instagram', timeline: [
    { id: 'tl-8a', kind: 'commented', text: 'Saved the Mira carousel 3× and commented 😍', at: d(-2), channel: 'instagram' },
    { id: 'tl-8b', kind: 'messaged', text: 'Asked about size exchange policy', at: hm(-400), channel: 'instagram' },
    { id: 'tl-8c', kind: 'follow_up', text: 'Sent exchange policy + S sizing note', at: hm(-150), channel: 'instagram' },
  ] },
]

// ─── Conversations ───────────────────────────────────────────────────────────

export const conversations: Conversation[] = [
  { id: 'cnv-1', customerId: 'cu-1', channel: 'whatsapp', accountId: 'int-wa', status: 'open', unread: 2, lastTime: hm(-25), aiHandled: true, messages: [
    { id: 'm1', from: 'customer', text: 'Hi! Is the Aurora handbag still available in ivory? 😍', time: hm(-190) },
    { id: 'm2', from: 'ai', text: 'Hi Sarah! Yes — Aurora in Ivory is in stock ✨ It\'s full-grain Italian leather with a detachable gold chain (2 bags in 1, day → evening). Free engraving is on this week. Would you like me to reserve one for you?', time: hm(-188) },
    { id: 'm3', from: 'customer', text: 'Yes please! And how much is it again?', time: hm(-30) },
    { id: 'm4', from: 'ai', text: 'Aurora is AED 890 (down from AED 1,150 this week) and engraving is free with your first name or initials. Ivory has 42 pieces left — I\'ve noted your reservation. Shall I send the checkout link?', time: hm(-28) },
    { id: 'm5', from: 'customer', text: 'Send it please 🙏', time: hm(-25) },
  ] },
  { id: 'cnv-2', customerId: 'cu-2', channel: 'instagram', accountId: 'int-ig', status: 'open', unread: 0, lastTime: hm(-95), aiHandled: true, messages: [
    { id: 'm6', from: 'customer', text: 'How much is the Velvet Nuit perfume? 🌸', time: hm(-300) },
    { id: 'm7', from: 'ai', text: 'Velvet Nuit is AED 240 for 50ml, Layla! Since you loved the discovery set — the AED 30 you paid is credited, so it\'s AED 210 for you. Plus it\'s refillable, so refills are 30% less. Want the checkout link?', time: hm(-296) },
    { id: 'm8', from: 'customer', text: 'Oh that\'s great! Yes link please', time: hm(-120) },
    { id: 'm9', from: 'ai', text: 'Here you go: lunaandbloom.ae/cart/velvet-nuit (your AED 30 credit is applied automatically at checkout 💜) It arrives before your trip if ordered by tomorrow.', time: hm(-118) },
    { id: 'm10', from: 'customer', text: 'Perfect, ordering tonight! Thank you', time: hm(-95) },
  ] },
  { id: 'cnv-3', customerId: 'cu-3', channel: 'whatsapp', accountId: 'int-wa', status: 'waiting', unread: 1, lastTime: hm(-240), aiHandled: true, assigneeId: 'u-ahmed', messages: [
    { id: 'm11', from: 'customer', text: 'Hi, I saw the Mira silk dress. Is silk hard to take care of?', time: hm(-600) },
    { id: 'm12', from: 'ai', text: 'Great question, Noura! Mira is 22-momme mulberry silk and it\'s actually machine-washable on cold with the mesh bag included — no dry cleaning needed. It\'s a champagne bias-cut midi, beautiful for weddings. Would you like size advice?', time: hm(-595) },
    { id: 'm13', from: 'customer', text: 'Maybe, I\'m usually M. Still thinking about it', time: hm(-500) },
    { id: 'm14', from: 'ai', text: 'Of course — no rush at all! M is a great fit for the bias cut. I\'ll check in closer to your event; we also do free size exchange if needed. 💛', time: hm(-495) },
    { id: 'm15', from: 'ai', text: 'Hi Noura! Quick follow-up on the Mira dress — your event is in ~2 weeks and we have 23 pieces left in champagne. Free size exchange + express delivery to Abu Dhabi if you\'d like to try it 🌟', time: hm(-240) },
  ] },
  { id: 'cnv-4', customerId: 'cu-4', channel: 'webchat', status: 'open', unread: 0, lastTime: hm(-400), aiHandled: true, messages: [
    { id: 'm16', from: 'customer', text: 'Hello! I\'m visiting Dubai from London. Do you offer tax-free shopping?', time: hm(-420) },
    { id: 'm17', from: 'ai', text: 'Welcome to Dubai, Emily! 🌟 Yes — as a tourist you can claim the 5% VAT back at the airport on purchases over AED 250. Both the Aurora (AED 890) and Lumière (AED 420) qualify. Would you like me to hold either at the boutique for pick-up?', time: hm(-418) },
    { id: 'm18', from: 'customer', text: 'That\'s useful! I\'ll compare first, thanks.', time: hm(-400) },
  ] },
  { id: 'cnv-5', customerId: 'cu-5', channel: 'whatsapp', accountId: 'int-wa', status: 'won', unread: 0, lastTime: hm(-10), aiHandled: true, assigneeId: 'u-ahmed', messages: [
    { id: 'm19', from: 'customer', text: 'The earrings arrived and I LOVE them 😍 Now I need the Lumière bag for my sister\'s birthday — can you gift wrap?', time: hm(-120) },
    { id: 'm20', from: 'ai', text: 'So happy you love Solstice, Fatima! 🥰 And absolutely — Lumière comes gift-ready, and I can add a handwritten card. What message would you like?', time: hm(-118) },
    { id: 'm21', from: 'customer', text: '"Happy birthday little sis, shine bright" — in gold script if possible', time: hm(-30) },
    { id: 'm22', from: 'ai', text: 'Done — gold script, noted ✨ Your order is confirmed: Lumière Mini Bag AED 420, gift wrap + card included, same-day delivery to Al Barsha. Sending payment link now.', time: hm(-12) },
  ] },
  { id: 'cnv-6', customerId: 'cu-6', channel: 'messenger', accountId: 'int-fb', status: 'new', unread: 1, lastTime: hm(-900), aiHandled: true, messages: [
    { id: 'm23', from: 'customer', text: 'Cool bag! Do you ship to Sharjah?', time: hm(-900) },
    { id: 'm24', from: 'ai', text: 'Thank you! 🙌 Yes — we deliver to Sharjah in 1–2 days, free over AED 200. The Aurora bag is our bestseller if you want to take a look!', time: hm(-897) },
  ] },
  { id: 'cnv-7', customerId: 'cu-7', channel: 'whatsapp', accountId: 'int-wa-support', status: 'qualified', unread: 1, lastTime: hm(-60), aiHandled: true, assigneeId: 'u-ahmed', messages: [
    { id: 'm25', from: 'customer', text: 'Hi! I finished my Velvet Nuit 😭 Can I get the refill? And I saw the Mira dress for Eid…', time: hm(-65) },
    { id: 'm26', from: 'ai', text: 'Hi Hessa! Great timing — your refill discount is ready: Velvet Nuit refill at AED 168 (30% off) 💜 And the Mira silk midi in champagne is stunning for Eid. Want me to send both links so you can browse?', time: hm(-62) },
    { id: 'm27', from: 'customer', text: 'Yes send both!', time: hm(-60) },
  ] },
  { id: 'cnv-8', customerId: 'cu-8', channel: 'instagram', accountId: 'int-ig', status: 'waiting', unread: 0, lastTime: hm(-150), aiHandled: true, messages: [
    { id: 'm28', from: 'customer', text: 'The Mira dress 😍 If I order and the size is wrong, is exchange easy?', time: hm(-400) },
    { id: 'm29', from: 'ai', text: 'Super easy, Zainab — free size exchange within 14 days, and we send the replacement before you return the first one, so there\'s zero gap. Want me to note your usual size?', time: hm(-396) },
    { id: 'm30', from: 'customer', text: 'S usually. Still deciding 🤍', time: hm(-150) },
  ] },
  { id: 'cnv-9', customerId: 'cu-6', channel: 'instagram', accountId: 'int-ig-uae', status: 'escalated', unread: 3, lastTime: hm(-35), aiHandled: false, messages: [
    { id: 'm31', from: 'customer', text: 'Hi, I ordered from the @brand_uae store 6 days ago and the tracking hasn\'t updated. Can someone check?', time: hm(-95) },
    { id: 'm32', from: 'customer', text: 'This is the second time I\'m messaging. Really frustrated.', time: hm(-50) },
    { id: 'm33', from: 'customer', text: 'I need an update today or I want a refund.', time: hm(-35) },
  ] },
]

// ─── Comments ────────────────────────────────────────────────────────────────

export const comments: CommentItem[] = [
  { id: 'cm-1', customerName: '@aisha.lux', platform: 'instagram', postId: 'c-1', text: 'Obsessed 😍 how much is this bag??', time: hm(-18), sentiment: 'positive', intent: 'price inquiry', intentScore: 82, suggestedReply: 'Hi Aisha! Aurora is AED 890 (launch week price, down from AED 1,150) — full-grain Italian leather with a detachable gold chain ✨ Free engraving this week. I\'ll DM you the details!', status: 'pending', avatarColor: '#7C3AED' },
  { id: 'cm-2', customerName: '@dubai.deals.rana', platform: 'instagram', postId: 'c-1', text: 'Do you ship to Saudi Arabia?', time: hm(-45), sentiment: 'neutral', intent: 'product question', intentScore: 55, suggestedReply: 'Yes Rana! We ship across the GCC — KSA delivery is 3–5 days with tracking ✨ Which piece caught your eye?', status: 'pending', avatarColor: '#DB2777' },
  { id: 'cm-3', customerName: '@mirna.k', platform: 'instagram', postId: 'c-1', text: 'Is it real leather or vegan? Asking before I get attached', time: hm(-70), sentiment: 'neutral', intent: 'product question', intentScore: 48, suggestedReply: 'Full-grain Italian leather, Gold-Rated tannery 🇮🇹 If you prefer vegan, our Lumière line has a plant-based option — happy to DM details!', status: 'pending', avatarColor: '#059669' },
  { id: 'cm-4', customerName: '@khalid.dxb', platform: 'facebook', postId: 'c-5', text: 'Ordered the birthday trio for my wife — she loved it. Great service 👏', time: hm(-120), sentiment: 'positive', intent: 'praise', intentScore: 20, suggestedReply: 'This made our day, Khalid! 🥰 Thank you for trusting us with her birthday — enjoy the trio!', status: 'replied', avatarColor: '#D97706' },
  { id: 'cm-5', customerName: '@reem.88', platform: 'tiktok', postId: 'c-3', text: 'These earrings broke my ears out do NOT buy', time: hm(-150), sentiment: 'negative', intent: 'complaint', intentScore: 15, suggestedReply: 'So sorry to hear this, Reem 💛 Our earrings are hypoallergenic, but sensitivities vary. Please DM us your order number — we\'ll refund you fully and cover return shipping.', status: 'escalated', avatarColor: '#DC2626' },
  { id: 'cm-6', customerName: '@salma.styles', platform: 'instagram', postId: 'c-4', text: 'Need this dress for a wedding next month!! Do you have size S in champagne?', time: hm(-200), sentiment: 'positive', intent: 'purchase intent', intentScore: 91, suggestedReply: 'Hi Salma! Yes — S in champagne is in stock 🥂 We also do free size exchange in case you\'re between sizes. I\'m DMing you the link + a wedding-season styling tip!', status: 'pending', avatarColor: '#9333EA' },
  { id: 'cm-7', customerName: '@huda.beauty.fan', platform: 'instagram', postId: 'c-2', text: 'Too expensive for a perfume honestly', time: hm(-260), sentiment: 'negative', intent: 'objection', intentScore: 30, suggestedReply: 'Fair point, Huda! What makes it different: 22% concentration (most are 8–12%), 12-hour wear, and a refill program that cuts repurchases by 30%. Cost-per-wear beats most designer scents 🌙', status: 'pending', avatarColor: '#2563EB' },
  { id: 'cm-8', customerName: '@noora.q', platform: 'instagram', postId: 'c-1', text: 'Just ordered the ivory one 🤍 can\'t wait!!', time: hm(-300), sentiment: 'positive', intent: 'purchase intent', intentScore: 95, suggestedReply: 'Yay Noora! 🤍 Your Aurora is being prepared with free engraving — DM us the name/initials you\'d like engraved!', status: 'replied', avatarColor: '#0D9488' },
  { id: 'cm-9', customerName: '@lina.fashion', platform: 'tiktok', postId: 'c-3', text: 'Where do I get these?? Link not in bio', time: hm(-420), sentiment: 'neutral', intent: 'product question', intentScore: 66, suggestedReply: 'Here you go, Lina! 🌟 lunaandbloom.ae/products/solstice-earrings — 30-day returns, so zero risk 😊', status: 'replied', avatarColor: '#F59E0B' },
  { id: 'cm-10', customerName: '@amani.official', platform: 'instagram', postId: 'c-2', text: 'Does it last in Dubai summer heat? That\'s the real test 😅', time: hm(-500), sentiment: 'neutral', intent: 'objection', intentScore: 58, suggestedReply: 'The real test indeed 😄 Velvet Nuit is 22% concentration — it holds 12+ hours even in July. Our Gulf customers say evening application lasts until the next morning.', status: 'approved', avatarColor: '#DB2777' },
]

// ─── Orders ──────────────────────────────────────────────────────────────────

export const orders: Order[] = [
  { id: 'ORD-1042', customerId: 'cu-5', items: [{ productId: 'p-lumiere', variantId: 'v-lum-1', qty: 1, price: 420 }], subtotal: 420, discount: 0, shipping: 0, total: 420, status: 'paid', paymentMethod: 'Card · Visa •• 4218', shippingAddress: 'Al Barsha 1, Dubai', channel: 'whatsapp', date: d(0, 10, 42) },
  { id: 'ORD-1041', customerId: 'cu-5', items: [{ productId: 'p-solstice', variantId: 'v-sol-1', qty: 1, price: 320 }], subtotal: 320, discount: 0, shipping: 0, total: 320, status: 'delivered', paymentMethod: 'Apple Pay', shippingAddress: 'Al Barsha 1, Dubai', channel: 'whatsapp', date: d(-2, 16, 20) },
  { id: 'ORD-1040', customerId: 'cu-1', items: [{ productId: 'p-lumiere', variantId: 'v-lum-1', qty: 1, price: 420 }], subtotal: 420, discount: 0, shipping: 0, total: 420, status: 'delivered', paymentMethod: 'Card · Mastercard •• 8834', shippingAddress: 'Dubai Marina, Dubai', channel: 'whatsapp', date: d(-40, 14, 5) },
  { id: 'ORD-1039', customerId: 'cu-8', items: [{ productId: 'p-mira', variantId: 'v-mir-2', qty: 1, price: 540 }, { productId: 'p-solstice', variantId: 'v-sol-1', qty: 1, price: 320 }], subtotal: 860, discount: 0, shipping: 0, total: 860, status: 'processing', paymentMethod: 'Tabby — 4 payments', shippingAddress: 'Business Bay, Dubai', channel: 'instagram', date: d(-1, 11, 30) },
  { id: 'ORD-1038', customerId: 'cu-2', items: [{ productId: 'p-velvet', variantId: 'v-vel-1', qty: 1, price: 210 }], subtotal: 240, discount: 30, shipping: 0, total: 210, status: 'pending', paymentMethod: 'Pending checkout link', shippingAddress: 'Jumeirah, Dubai', channel: 'instagram', date: d(0, 9, 15) },
  { id: 'ORD-1037', customerId: 'cu-7', items: [{ productId: 'p-velvet', variantId: 'v-vel-1', qty: 1, price: 240 }], subtotal: 240, discount: 0, shipping: 0, total: 240, status: 'delivered', paymentMethod: 'Card · Visa •• 7789', shippingAddress: 'Dubai Hills, Dubai', channel: 'whatsapp', date: d(-75, 13, 45) },
  { id: 'ORD-1036', customerId: 'cu-3', items: [{ productId: 'p-mira', variantId: 'v-mir-2', qty: 1, price: 540 }], subtotal: 540, discount: 54, shipping: 0, total: 486, status: 'draft', shippingAddress: 'Abu Dhabi', channel: 'whatsapp', date: d(0, 8, 5) },
  { id: 'ORD-1035', customerId: 'cu-1', items: [{ productId: 'p-aurora', variantId: 'v-aur-1', qty: 1, price: 890 }], subtotal: 890, discount: 89, shipping: 0, total: 801, status: 'confirmed', paymentMethod: 'Card · Visa •• 4452', shippingAddress: 'Dubai Marina, Dubai', channel: 'whatsapp', date: d(0, 11, 20) },
  { id: 'ORD-1034', customerId: 'cu-7', items: [{ productId: 'p-mira', variantId: 'v-mir-4', qty: 1, price: 540 }], subtotal: 540, discount: 0, shipping: 25, total: 565, status: 'shipped', paymentMethod: 'COD', shippingAddress: 'Dubai Hills, Dubai', channel: 'whatsapp', date: d(-4, 15, 10) },
  { id: 'ORD-1033', customerId: 'cu-4', items: [{ productId: 'p-lumiere', variantId: 'v-lum-2', qty: 1, price: 420 }], subtotal: 420, discount: 0, shipping: 0, total: 420, status: 'cancelled', shippingAddress: 'Downtown Dubai', channel: 'webchat', date: d(-3, 17, 40) },
  { id: 'ORD-1032', customerId: 'cu-2', items: [{ productId: 'p-velvet', variantId: 'v-vel-2', qty: 1, price: 400 }], subtotal: 400, discount: 0, shipping: 0, total: 400, status: 'refunded', paymentMethod: 'Card · Visa •• 2108', shippingAddress: 'Jumeirah, Dubai', channel: 'instagram', date: d(-8, 12, 0) },
]

// ─── Media library ──────────────────────────────────────────────────────────────────────

export const mediaFolders: MediaFolder[] = [
  { id: 'mf-product', name: 'Product shots', color: '#7C3AED' },
  { id: 'mf-gen', name: 'AI generated', color: '#DB2777' },
  { id: 'mf-brand', name: 'Brand assets', color: '#F59E0B' },
  { id: 'mf-ugc', name: 'Customer UGC', color: '#0D9488' },
]

export const media: MediaAsset[] = [
  { id: 'md-1', name: 'Aurora golden hour hero.jpg', kind: 'generated', folderId: 'mf-gen', tags: ['aurora', 'hero', 'golden hour'], palette: ['#F59E0B', '#1C0A33'], motif: '👜', aspect: '4:5', sizeKb: 1840, productId: 'p-aurora', createdAt: d(-4), usedIn: ['c-1', 'ad-1'] },
  { id: 'md-2', name: 'Velvet Nuit moonlight still.jpg', kind: 'generated', folderId: 'mf-gen', tags: ['velvet nuit', 'moody'], palette: ['#E879F9', '#170024'], motif: '🌸', aspect: '4:5', sizeKb: 2110, productId: 'p-velvet', createdAt: d(-1), usedIn: ['c-2', 'ad-2'] },
  { id: 'md-3', name: 'Solstice champagne flatlay.jpg', kind: 'generated', folderId: 'mf-gen', tags: ['solstice', 'flatlay'], palette: ['#FBBF24', '#3B2200'], motif: '✨', aspect: '1:1', sizeKb: 1620, productId: 'p-solstice', createdAt: d(-2) },
  { id: 'md-4', name: 'Aurora Ivory studio.jpg', kind: 'product', folderId: 'mf-product', tags: ['aurora', 'ivory', 'studio'], palette: ['#F5F5F4', '#D6D3D1'], motif: '👜', aspect: '1:1', sizeKb: 980, productId: 'p-aurora', createdAt: d(-30) },
  { id: 'md-5', name: 'Aurora Noir studio.jpg', kind: 'product', folderId: 'mf-product', tags: ['aurora', 'noir', 'studio'], palette: ['#111827', '#374151'], motif: '👜', aspect: '1:1', sizeKb: 1020, productId: 'p-aurora', createdAt: d(-30) },
  { id: 'md-6', name: 'Mira dress motion clip.mp4', kind: 'video', folderId: 'mf-product', tags: ['mira', 'video', 'reel'], palette: ['#FBBF24', '#7C2D12'], motif: '🎬', aspect: '9:16', sizeKb: 8420, productId: 'p-mira', createdAt: d(-7) },
  { id: 'md-7', name: 'Luna & Bloom logo gold.png', kind: 'logo', folderId: 'mf-brand', tags: ['logo', 'gold'], palette: ['#7C3AED', '#E879F9'], motif: '✦', aspect: '1:1', sizeKb: 86, createdAt: d(-120) },
  { id: 'md-8', name: 'Brand pattern — signature.jpg', kind: 'brand', folderId: 'mf-brand', tags: ['pattern', 'background'], palette: ['#4A044E', '#170024'], motif: '❖', aspect: '16:9', sizeKb: 640, createdAt: d(-110) },
  { id: 'md-9', name: 'Sarah UGC brunch (repost).jpg', kind: 'image', folderId: 'mf-ugc', tags: ['ugc', 'sarah', 'solstice'], palette: ['#F472B6', '#831843'], motif: '☕', aspect: '4:5', sizeKb: 1330, createdAt: d(-6), usedIn: ['c-8'] },
  { id: 'md-10', name: 'Velvet Nuit refill story frame.jpg', kind: 'generated', folderId: 'mf-gen', tags: ['velvet nuit', 'refill', 'story'], palette: ['#9333EA', '#3B0764'], motif: '♻️', aspect: '9:16', sizeKb: 1490, productId: 'p-velvet', createdAt: d(-3) },
  { id: 'md-11', name: 'Lumière gift wrap macro.jpg', kind: 'product', folderId: 'mf-product', tags: ['lumiere', 'gifting'], palette: ['#F9A8D4', '#FBCFE8'], motif: '👛', aspect: '4:5', sizeKb: 1210, productId: 'p-lumiere', createdAt: d(-12) },
  { id: 'md-12', name: 'Aurora Caramel teaser.mp4', kind: 'video', folderId: 'mf-gen', tags: ['aurora', 'caramel', 'teaser'], palette: ['#D97706', '#92400E'], motif: '🎬', aspect: '9:16', sizeKb: 7640, productId: 'p-aurora', createdAt: d(-1) },
]

// ─── Notifications center ────────────────────────────────────────────────────

export const notifications: AppNotification[] = [
  { id: 'ntf-1', kind: 'ai_approval', title: 'AI approval required — budget increase', body: 'Aurora campaign ROAS is 7.2× — the AI requested a 25% budget increase (AED 350 → 440/day).', at: hm(-14), read: false, view: 'approvals' },
  { id: 'ntf-2', kind: 'new_order', title: 'New order ORD-1042 — AED 420', body: 'Fatima A. ordered Lumière Mini Bag with gift wrap via WhatsApp Sales.', at: hm(-12), read: false, view: 'orders' },
  { id: 'ntf-3', kind: 'escalation', title: 'Customer escalation — @brand_uae DM', body: 'Mariam K. escalated a shipping delay for the third time. The assigned conversation needs a human reply.', at: hm(-35), read: false, view: 'inbox' },
  { id: 'ntf-4', kind: 'out_of_stock', title: 'Out of stock — Mira Noir (M)', body: 'LB-MIR-M-NO in Abu Dhabi Boutique hit 0 units. 4 customers asked this week.', at: hm(-58), read: false, view: 'inventory' },
  { id: 'ntf-5', kind: 'high_value_lead', title: 'High-value lead — Fatima A. (score 97)', body: 'Viewed checkout twice today. AI recommends sending the payment link now.', at: hm(-70), read: false, view: 'leads' },
  { id: 'ntf-6', kind: 'campaign_issue', title: 'Campaign issue — Solstice TikTok Spark', body: 'CTR dropped 38% in 48h on the "Waterproof Test" creative. AI paused it and kept the winner.', at: hm(-300), read: true, view: 'ads' },
  { id: 'ntf-7', kind: 'low_stock', title: 'Low stock — Aurora Caramel (4 left)', body: 'LB-AUR-CAR at Al Quoz is below threshold (8). 3 VIPs asked about it.', at: hm(-460), read: true, view: 'inventory' },
  { id: 'ntf-8', kind: 'integration_issue', title: 'TikTok token expires in 6 days', body: 'The @brand TikTok token expires soon — reconnect to keep publishing.', at: hm(-180), read: true, view: 'integrations' },
  { id: 'ntf-9', kind: 'new_lead', title: 'New lead from Instagram — @zainab.ra', body: 'Saved the Mira carousel 3× — captured as a lead (score 71).', at: d(-1), read: true, view: 'leads' },
]

// ─── Follow-up engine ────────────────────────────────────────────────────────

export const sequences: FollowUpSequence[] = [
  { id: 'seq-1', name: 'Post-enquiry nudge', trigger: 'Customer asks about a product but doesn\'t purchase', delayHours: 24, message: 'Hi {name}! Quick follow-up on {product} — it\'s still in stock and {offer} is still on this week. Want me to reserve one for you? ✨', conditions: ['No purchase after enquiry', 'Lead score ≥ 50'], maxFollowUps: 2, stopConditions: ['Customer purchases', 'Customer opts out', 'No response after 2 follow-ups'], active: true, channel: 'whatsapp' },
  { id: 'seq-2', name: 'Cart recovery', trigger: 'Checkout link sent but not completed', delayHours: 6, message: 'Hi {name}! Your {product} is still reserved 🛍️ Need any help checking out — size, delivery, or payment?', conditions: ['Link sent, not paid', 'Within stock limit'], maxFollowUps: 3, stopConditions: ['Order confirmed', 'Opt out'], active: true, channel: 'whatsapp' },
  { id: 'seq-3', name: 'Post-purchase care', trigger: 'Order delivered', delayHours: 72, message: 'Hi {name}! How are you loving your {product}? 🥰 If anything\'s not perfect I\'ll sort it — and here\'s AED 50 off your next piece.', conditions: ['Delivered 3 days'], maxFollowUps: 1, stopConditions: ['Customer replies', 'Refund requested'], active: true, channel: 'whatsapp' },
  { id: 'seq-4', name: 'VIP early access', trigger: 'New collection drops', delayHours: 0, message: 'Hi {name}! As one of our VIPs you get first access to {collection} before anyone else 👑 Want me to hold your size?', conditions: ['Tag: VIP'], maxFollowUps: 1, stopConditions: ['Customer replies'], active: false, channel: 'instagram' },
]

export const enrollments: FollowUpEnrollment[] = [
  { id: 'enr-1', sequenceId: 'seq-1', customerId: 'cu-3', step: 1, nextActionAt: d(0, 18, 0), status: 'messaged' },
  { id: 'enr-2', sequenceId: 'seq-1', customerId: 'cu-8', step: 1, nextActionAt: d(1, 12, 0), status: 'waiting' },
  { id: 'enr-3', sequenceId: 'seq-2', customerId: 'cu-1', step: 2, nextActionAt: d(0, 20, 30), status: 'messaged' },
  { id: 'enr-4', sequenceId: 'seq-3', customerId: 'cu-5', step: 1, nextActionAt: d(1, 16, 0), status: 'waiting' },
]

// ─── Ads ─────────────────────────────────────────────────────────────────────

export const campaigns: AdCampaign[] = [
  { id: 'ad-1', name: 'Aurora Launch — UAE Women', platform: 'meta_ads', objective: 'Conversions (Purchases)', status: 'active', audience: { gender: 'Women', ageMin: 22, ageMax: 38, location: 'Dubai, Abu Dhabi, Sharjah', interests: ['Luxury fashion', 'Handbags', 'Online shopping'] }, dailyBudget: 350, spend: 7350, impressions: 412000, reach: 148000, clicks: 9100, leads: 412, purchases: 74, revenue: 52800, startDate: d(-21), structure: { adSets: 3, adsPerSet: 3 }, createdBy: 'ai', creatives: [
    { id: 'acr-1', name: 'Golden Hour Static', variant: 'A', palette: ['#F59E0B', '#1C0A33'], motif: '👜', headline: 'The Bag Dubai Has Been Waiting For', primaryText: 'Full-grain Italian leather. Detachable chain. Free engraving this week.', cta: 'Shop Now', audience: 'Women 22–38 · Luxury shoppers', imageId: 'img-1', metrics: { impressions: 198000, clicks: 5200, conversions: 44 } },
    { id: 'acr-2', name: 'Chain Detail Video', variant: 'B', palette: ['#7C3AED', '#170024'], motif: '🎬', headline: '2 Bags in 1 — Day to Night', primaryText: 'Watch the gold chain transform Aurora from office to evening.', cta: 'Learn More', audience: 'Women 22–38 · Video viewers', metrics: { impressions: 151000, clicks: 3100, conversions: 22 } },
    { id: 'acr-3', name: 'UGC Testimonial', variant: 'C', palette: ['#DB2777', '#3B0764'], motif: '💬', headline: '"I get asked about this bag everywhere"', primaryText: '4.9★ from 380+ reviews. See why Dubai chose Aurora.', cta: 'Shop Now', audience: 'Lookalike 2% purchasers', metrics: { impressions: 63000, clicks: 800, conversions: 8 } },
  ] },
  { id: 'ad-2', name: 'Ramadan Glow — Fragrance', platform: 'instagram_ads', objective: 'Catalog Sales', status: 'active', audience: { gender: 'Women', ageMin: 20, ageMax: 35, location: 'UAE', interests: ['Perfume', 'Beauty', 'Ramadan gifting'] }, dailyBudget: 200, spend: 4200, impressions: 260000, reach: 96000, clicks: 6800, leads: 260, purchases: 48, revenue: 31200, startDate: d(-14), structure: { adSets: 2, adsPerSet: 2 }, createdBy: 'owner', creatives: [
    { id: 'acr-4', name: 'Velvet Nuit Still', variant: 'A', palette: ['#E879F9', '#170024'], motif: '🌸', headline: 'Your Evening Signature', primaryText: 'Burnt rose · black plum · vanilla absolu. 12-hour wear, refillable.', cta: 'Shop Now', audience: 'Women 20–35 · Beauty buyers', imageId: 'img-2', metrics: { impressions: 172000, clicks: 4900, conversions: 36 } },
    { id: 'acr-5', name: 'Refill Story', variant: 'B', palette: ['#9333EA', '#3B0764'], motif: '♻️', headline: 'Refill. Save 30%. Smell the Same.', primaryText: 'The sustainable luxury scent ritual.', cta: 'Order Refill', audience: 'Existing customers', metrics: { impressions: 88000, clicks: 1900, conversions: 12 } },
  ] },
  { id: 'ad-3', name: 'Solstice TikTok Spark', platform: 'tiktok_ads', objective: 'Traffic', status: 'active', audience: { gender: 'Women', ageMin: 18, ageMax: 30, location: 'UAE & KSA', interests: ['Jewellery', 'TikTok trends', 'Accessories'] }, dailyBudget: 120, spend: 1560, impressions: 520000, reach: 210000, clicks: 12400, leads: 130, purchases: 19, revenue: 6080, startDate: d(-7), structure: { adSets: 2, adsPerSet: 2 }, createdBy: 'ai', creatives: [
    { id: 'acr-6', name: 'POV Never Off', variant: 'A', palette: ['#FBBF24', '#3B2200'], motif: '✨', headline: 'Jewellery That Survives Your Whole Day', primaryText: 'Gym. Shower. Brunch. Never off. ✨', cta: 'Shop Link', audience: 'Women 18–30 · Trend followers', metrics: { impressions: 420000, clicks: 10800, conversions: 15 } },
    { id: 'acr-7', name: 'Waterproof Test', variant: 'B', palette: ['#0D9488', '#134E4A'], motif: '💦', headline: 'We Poured Water On It. It Didn\'t Care.', primaryText: '18k gold, sealed. Zero tarnish or refund.', cta: 'Shop Link', audience: 'Women 18–30 · Skeptics', metrics: { impressions: 100000, clicks: 1600, conversions: 4 } },
  ] },
  { id: 'ad-4', name: 'Brand Search — Google', platform: 'google_ads', objective: 'Search conversions', status: 'paused', audience: { location: 'UAE', ageMin: 18, ageMax: 54, interests: ['Search: luna bloom, luxury bags dubai'] }, dailyBudget: 80, spend: 980, impressions: 41000, reach: 0, clicks: 2100, leads: 95, purchases: 12, revenue: 8280, startDate: d(-30), structure: { adSets: 1, adsPerSet: 2 }, createdBy: 'owner', creatives: [
    { id: 'acr-8', name: 'Brand Search Ad', variant: 'A', palette: ['#111827', '#374151'], motif: '🔎', headline: 'Luna & Bloom — Luxury Handbags Dubai', primaryText: 'Free express UAE delivery · 14-day returns · 4.9★ rated', cta: 'Shop Now', audience: 'Brand searchers', metrics: { impressions: 41000, clicks: 2100, conversions: 12 } },
  ] },
  { id: 'ad-5', name: 'Mira Wedding Season — Draft', platform: 'meta_ads', objective: 'Conversions (Purchases)', status: 'draft', audience: { gender: 'Women', ageMin: 22, ageMax: 40, location: 'Dubai, Abu Dhabi', interests: ['Weddings', 'Occasion wear', 'Fashion'] }, dailyBudget: 150, spend: 0, impressions: 0, reach: 0, clicks: 0, leads: 0, purchases: 0, revenue: 0, startDate: d(3), structure: { adSets: 2, adsPerSet: 2 }, createdBy: 'ai', creatives: [] },
]

// ─── Analytics (14 days) ─────────────────────────────────────────────────────

export const metrics: DayMetric[] = Array.from({ length: 14 }, (_, i) => {
  const day = 13 - i
  const base = 1 - day * 0.012
  const wave = Math.sin(i * 0.9) * 0.08
  const rev = Math.round((2900 + i * 145 + Math.sin(i * 1.3) * 420) * base)
  return {
    date: d(-day).slice(0, 10),
    followers: Math.round(66500 + i * 118 + wave * 300),
    reach: Math.round((18400 + i * 620 + wave * 2400)),
    engagement: Math.round((1250 + i * 44 + wave * 180)),
    comments: Math.round((86 + i * 3.2 + wave * 14)),
    messages: Math.round((54 + i * 2.4 + wave * 10)),
    leads: Math.round((18 + i * 1.1 + wave * 4)),
    qualifiedLeads: Math.round((7 + i * 0.6 + wave * 2)),
    orders: Math.max(2, Math.round((5.4 + i * 0.28 + wave * 1.2))),
    revenue: rev,
    adSpend: Math.round((610 + i * 9 + wave * 90)),
  }
})

export const insights: Insight[] = [
  { id: 'ins-1', type: 'recommendation', title: 'Aurora drives interest, Lumière drives purchases', detail: 'Aurora received 41% of all product engagement this week but converts 2.1× lower than Lumière (1.8% vs 3.8%). Viewers love the Aurora aesthetic but hesitate at AED 890.', action: 'Create a promotional campaign focused on Aurora with an entry-angle offer (engraving + split payment), and keep Lumière as the impulse buy.', createdAt: d(0, 8, 30) },
  { id: 'ins-2', type: 'win', title: 'UGC-style ads outperform studio ads', detail: 'UGC Testimonial creative has a 2.4× higher CTR (1.27% vs 0.52%) and 3× lower CPA than studio statics in the Aurora campaign.', action: 'Ask 3 recent customers for UGC clips and shift 20% of budget to UGC creatives.', createdAt: d(-1, 19, 0) },
  { id: 'ins-3', type: 'opportunity', title: 'Instagram comments peak 19:00–21:00 GST', detail: '64% of daily comments and DMs arrive between 19:00–21:00. Current posting time (12:00) misses the window entirely.', action: 'Move the publishing slot for Instagram content to 19:30 GST and let AI auto-reply during that window.', createdAt: d(-1, 10, 15) },
  { id: 'ins-4', type: 'risk', title: 'TikTok traffic converts poorly', detail: 'TikTok Spark campaign brings 41% of clicks but only 6% of purchases — landing page load on mobile is 4.8s, and the audience skews younger than buyers.', action: 'Pause the "Waterproof Test" variant, keep "POV Never Off", and route TikTok traffic to a faster, simpler product page.', createdAt: d(-2, 17, 45) },
  { id: 'ins-5', type: 'recommendation', title: '8 customers are ready to buy now', detail: '8 leads show high purchase intent (score ≥ 75): Fatima (97), Sarah (92), Hessa (84), Layla (78), Zainab (71) and 3 more. Two already viewed checkout.', action: 'Run the WhatsApp "Cart recovery" sequence on Sarah and send personalised offers to the top 5.', createdAt: d(0, 9, 0) },
  { id: 'ins-6', type: 'win', title: 'WhatsApp is your best revenue channel', detail: 'WhatsApp conversations close at 31% vs 14% on Instagram DMs, with a 1.6× higher average order value (AED 490 vs AED 305).', action: 'Add WhatsApp CTA stickers to all Instagram Stories and pin the wa.me link in bio.', createdAt: d(-3, 12, 0) },
]

// ─── Approvals ───────────────────────────────────────────────────────────────

export const approvals: Approval[] = [
  { id: 'apr-1', type: 'publish_content', action: 'Publish Instagram carousel', reasoning: 'Velvet Nuit carousel is ready; recommended slot 21:00 GST hits the 19:00–21:00 engagement window', target: 'Instagram · @lunaandbloom', preview: 'Some evenings deserve a signature. 🌙 Velvet Nuit — burnt rose, black plum, vanilla absolu…', expectedResult: 'Estimated reach 18–24k, 120+ profile visits, 15–25 DM enquiries', status: 'pending', createdAt: d(0, 9, 40) },
  { id: 'apr-2', type: 'launch_ads', action: 'Launch ad campaign "Mira Wedding Season"', reasoning: 'Wedding-season search interest up 34% WoW; Mira has 23 units and the highest margin per unit', target: 'Meta Ads · Women 22–40 · Dubai & Abu Dhabi', preview: '2 ad sets · 4 creatives · AED 150/day · "RSVP: Yes." concept', expectedResult: 'Projected ROAS 3.8–4.6 based on Aurora campaign baseline', status: 'pending', createdAt: d(0, 11, 10) },
  { id: 'apr-3', type: 'discount', action: 'Create 10% "Golden Week" discount on Aurora', reasoning: 'Aurora engagement is high but conversion lags Lumière; a 10% incentive historically lifts conversion 1.4×', target: 'Aurora Leather Handbag · AED 890 → AED 801', preview: 'Code GOLDEN10 · valid 7 days · capped at first 30 uses', expectedResult: 'Estimated +12–18 Aurora orders over 7 days', status: 'pending', createdAt: d(0, 11, 25) },
  { id: 'apr-4', type: 'budget_increase', action: 'Increase Aurora campaign budget by 25%', reasoning: 'Campaign ROAS is 7.2 — well above the 4.0 target; budget is capped and reach is throttling at peak hours', target: 'Aurora Launch — UAE Women · AED 350 → AED 440/day', preview: 'Gradual increase over 3 days, monitored daily', expectedResult: 'Estimated +9–14 purchases/week at current CPA', status: 'pending', createdAt: d(0, 12, 5) },
  { id: 'apr-5', type: 'bulk_message', action: 'Send WhatsApp broadcast to 214 VIP customers', reasoning: 'New Aurora Caramel colorway just landed; VIP list has 214 opt-in customers with 31% historical response rate', target: 'WhatsApp · 214 VIP contacts', preview: 'Hi {name}! Aurora just landed in Caramel 🍯 As a VIP you get 48h early access before we announce it publicly ✨', expectedResult: 'Est. 60–70 replies, 18–25 orders at current rates', status: 'pending', createdAt: d(0, 13, 0) },
]

// ─── AI tasks & activity ─────────────────────────────────────────────────────

export const tasks: AiTask[] = [
  { id: 'task-1', command: 'Create posts for this week', status: 'completed', progress: 100, createdAt: d(-1, 9, 0), result: '3 posts created & scheduled (Instagram carousel, TikTok concept, LinkedIn story). All pending your review in Content Studio.', steps: [
    { step: 'Analyze brand voice & product catalog', status: 'done' },
    { step: 'Generate 3 content pieces across platforms', status: 'done' },
    { step: 'Attach AI visuals & hashtags', status: 'done' },
    { step: 'Schedule at optimal time slots', status: 'done' },
  ] },
  { id: 'task-2', command: 'Reply to everyone asking about the price', status: 'completed', progress: 100, createdAt: d(0, 8, 45), result: 'AI drafted 4 price replies. 3 sent, 1 awaiting approval (contains offer wording).', steps: [
    { step: 'Scan comments for price intent', status: 'done' },
    { step: 'Match each product knowledge base', status: 'done' },
    { step: 'Draft personalised replies', status: 'done' },
    { step: 'Send replies (1 pending approval)', status: 'done' },
  ] },
  { id: 'task-3', command: 'Follow up with customers who didn\'t purchase', status: 'running', progress: 60, createdAt: d(0, 10, 0), steps: [
    { step: 'Identify no-purchase enquiries (last 7 days)', status: 'done' },
    { step: 'Match follow-up sequence & delay rules', status: 'done' },
    { step: 'Send follow-up #1 to Noura A.', status: 'done' },
    { step: 'Queue follow-up for Zainab R. (tomorrow 12:00)', status: 'running' },
    { step: 'Report results', status: 'pending' },
  ] },
  { id: 'task-4', command: 'Create an Instagram campaign for Velvet Nuit', status: 'awaiting_approval', progress: 50, createdAt: d(0, 11, 10), approvalId: 'apr-2', steps: [
    { step: 'Analyze Velvet Nuit audience & past performance', status: 'done' },
    { step: 'Generate campaign plan (audience, budget, creatives)', status: 'done' },
    { step: 'Generate ad creatives (3 variants)', status: 'done' },
    { step: 'Launch campaign', status: 'blocked', detail: 'Waiting for owner approval in Approval Center' },
  ] },
]

export const activities: AiActivity[] = [
  { id: 'act-1', time: hm(-8), kind: 'sales', text: 'Confirmed order ORD-1042 (Lumière gift set) for Fatima A. and added gift-wrap note', account: '+971 50 123 4567', resource: 'Order ORD-1042', result: 'success', view: 'orders' },
  { id: 'act-2', time: hm(-14), kind: 'inbox', text: 'Answered 12 WhatsApp messages — 2 price questions, 4 product questions, 3 delivery, 3 reservations', account: '+971 50 123 4567', result: 'success', view: 'inbox' },
  { id: 'act-3', time: hm(-22), kind: 'ads', text: 'Detected Aurora campaign ROAS at 7.2 and requested a 25% budget increase (approval #4)', account: 'Meta Ads', resource: 'Aurora Launch — UAE Women', result: 'pending approval', view: 'approvals' },
  { id: 'act-4', time: hm(-35), kind: 'comment', text: 'Replied to 3 price-inquiry comments on Instagram with current launch pricing', account: '@brand_main', result: 'success', view: 'comments' },
  { id: 'act-5', time: hm(-50), kind: 'content', text: 'Created & scheduled TikTok concept "POV: you never take your earrings off" for Friday 13:00', account: '@brand', resource: 'Content c-3', result: 'success', view: 'social' },
  { id: 'act-6', time: hm(-75), kind: 'followup', text: 'Sent follow-up #1 to Noura A. about the Mira dress (24h rule)', view: 'followups' },
  { id: 'act-7', time: hm(-120), kind: 'content', text: 'Generated promotional visual for Aurora (golden hour concept) and attached it to 2 posts', account: '@brand_main', resource: 'Image img-1', result: 'success', view: 'studio' },
  { id: 'act-8', time: hm(-180), kind: 'sales', text: 'Flagged 8 high-intent leads and recommended WhatsApp recovery sequence for Sarah A.', view: 'leads' },
  { id: 'act-9', time: hm(-240), kind: 'system', text: 'Synced Instagram, Facebook, WhatsApp & TikTok accounts — TikTok token expires in 6 days', account: 'all platforms', result: 'warning', view: 'integrations' },
  { id: 'act-10', time: hm(-300), kind: 'ads', text: 'Paused "Waterproof Test" TikTok creative (CTR 1.6%, CPA 3.4× above target)', account: 'TikTok Ads', resource: 'acr-7 Waterproof Test', result: 'success', view: 'ads' },
]
