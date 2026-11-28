// ─── AI Marketing Employee · Core domain types ───────────────────────────────

export type Platform =
  | 'instagram'
  | 'facebook'
  | 'whatsapp'
  | 'tiktok'
  | 'snapchat'
  | 'x'
  | 'youtube'
  | 'linkedin'

/** The six mandatory core platforms (product requirement) in UI order. */
export const CORE_PLATFORMS: Platform[] = ['facebook', 'instagram', 'tiktok', 'snapchat', 'x', 'whatsapp']

export type AdPlatform = 'meta_ads' | 'instagram_ads' | 'tiktok_ads' | 'google_ads'

export type Channel = 'instagram' | 'messenger' | 'whatsapp' | 'webchat'

export type PipelineStage = 'new' | 'contacted' | 'qualified' | 'interested' | 'negotiating' | 'won' | 'lost'

export const PIPELINE_STAGES: { id: PipelineStage; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'qualified', label: 'Qualified' },
  { id: 'interested', label: 'Interested' },
  { id: 'negotiating', label: 'Negotiating' },
  { id: 'won', label: 'Won' },
  { id: 'lost', label: 'Lost' },
]

// ─── Integrations ────────────────────────────────────────────────────────────

export type IntegrationStatus = 'connected' | 'disconnected' | 'expiring' | 'error'

export interface SocialIntegration {
  id: string
  platform: Platform
  accountName: string
  handle: string
  status: IntegrationStatus
  permissions: string[]
  lastSync: string
  followers: number
  connectedAt?: string
  /** adapter id — 'sandbox-adapter' in sandbox mode, '<platform>-official' when live OAuth completed */
  adapter: string
  /** multi-account support: profile image tint, grouping, defaults & per-account metrics */
  avatarColor?: string
  groupId?: string
  isDefault?: boolean
  disabled?: boolean
  // per-account performance (derived from the workspace's own mock data)
  contentPublished?: number
  messagesCount?: number
  leadsCount?: number
  revenue?: number
  // ─── real connection facts (server-side; tokens NEVER reach the client) ───
  externalId?: string
  connectionMode: 'live' | 'sandbox'
  /** true when encrypted access/refresh tokens are stored server-side */
  hasStoredTokens?: boolean
  tokenExpiresAt?: string
  scopes?: string[]
  healthStatus?: 'unknown' | 'healthy' | 'degraded' | 'invalid'
  healthDetail?: string
  lastHealthCheck?: string
}

// ─── Cross-platform publishing destinations ──────────────────────────────────

export type DestinationStatus = 'pending' | 'publishing' | 'published' | 'failed' | 'unsupported' | 'skipped'

export interface DestinationError {
  code: string
  message: string
  retryable: boolean
  rateLimited?: boolean
}

/** One row per content × destination account — independent publishing results. */
export interface ContentDestination {
  id: string
  contentId: string
  accountId: string
  platform: Platform
  status: DestinationStatus
  payload?: Record<string, unknown>
  providerPostId?: string
  permalink?: string
  error?: DestinationError
  /** honest provenance: 'sandbox' results are simulations, never live posts */
  mode: 'live' | 'sandbox'
  attempts: number
  scheduledAt?: string
  publishedAt?: string
  lastAttemptAt?: string
  createdAt: string
}

export interface AccountGroup {
  id: string
  name: string
  color: string
}

// ─── Media Library ───────────────────────────────────────────────────────────

export type MediaKind = 'image' | 'video' | 'generated' | 'product' | 'logo' | 'brand'

export interface MediaAsset {
  id: string
  name: string
  kind: MediaKind
  folderId: string | null
  tags: string[]
  palette: [string, string]
  motif: string
  aspect: Aspect
  sizeKb: number
  productId?: string
  createdAt: string
  usedIn?: string[]
}

export interface MediaFolder {
  id: string
  name: string
  color: string
}

// ─── Content ─────────────────────────────────────────────────────────────────

export type ContentStatus = 'draft' | 'scheduled' | 'published' | 'partial' | 'failed' | 'archived'

export type ContentFormat =
  | 'instagram_post'
  | 'instagram_carousel'
  | 'instagram_story'
  | 'instagram_reel'
  | 'facebook_post'
  | 'facebook_video'
  | 'tiktok_concept'
  | 'tiktok_script'
  | 'tiktok_photo_post'
  | 'x_post'
  | 'x_image_post'
  | 'x_video_post'
  | 'youtube_title'
  | 'youtube_description'
  | 'linkedin_post'
  | 'ad_creative'
  | 'educational_post'
  | 'engagement_post'
  | 'promo_campaign'

export const CONTENT_FORMATS: { id: ContentFormat; label: string; platform: Platform }[] = [
  { id: 'instagram_post', label: 'Social post', platform: 'instagram' },
  { id: 'instagram_carousel', label: 'Carousel', platform: 'instagram' },
  { id: 'instagram_story', label: 'Story', platform: 'instagram' },
  { id: 'instagram_reel', label: 'Reels concept', platform: 'instagram' },
  { id: 'facebook_post', label: 'Facebook post', platform: 'facebook' },
  { id: 'facebook_video', label: 'Facebook video', platform: 'facebook' },
  { id: 'tiktok_concept', label: 'TikTok concept', platform: 'tiktok' },
  { id: 'tiktok_script', label: 'Short video script', platform: 'tiktok' },
  { id: 'tiktok_photo_post', label: 'TikTok photo carousel', platform: 'tiktok' },
  { id: 'x_post', label: 'X post', platform: 'x' },
  { id: 'x_image_post', label: 'X image post', platform: 'x' },
  { id: 'x_video_post', label: 'X video post', platform: 'x' },
  { id: 'youtube_title', label: 'YouTube title', platform: 'youtube' },
  { id: 'youtube_description', label: 'YouTube description', platform: 'youtube' },
  { id: 'linkedin_post', label: 'LinkedIn post', platform: 'linkedin' },
  { id: 'ad_creative', label: 'Ad creative', platform: 'facebook' },
  { id: 'educational_post', label: 'Educational post', platform: 'instagram' },
  { id: 'engagement_post', label: 'Engagement post', platform: 'instagram' },
  { id: 'promo_campaign', label: 'Promotional campaign', platform: 'instagram' },
]

export interface ContentItem {
  id: string
  title: string
  productId?: string
  objective: string
  platform: Platform
  /** which connected account this content belongs to (multi-account) */
  accountId?: string
  format: ContentFormat
  audience: string
  tone: string
  offer?: string
  idea: string
  caption: string
  headline: string
  cta: string
  hashtags: string[]
  recommendedTime: string
  status: ContentStatus
  scheduledAt?: string
  publishedAt?: string
  imageId?: string
  createdAt: string
  engagement?: { likes: number; comments: number; shares: number; saves: number; reach: number }
  /** destination-agnostic extras (carouselImages ids, per-platform notes) */
  payload?: Record<string, unknown>
  createdBy: 'ai' | 'owner'
  // team assignment (SaaS layer)
  assigneeId?: string
  assignedBy?: string
  assignedAt?: string
  /** cross-platform publishing results — one independent entry per destination */
  destinations?: ContentDestination[]
}

// ─── AI Images ───────────────────────────────────────────────────────────────

export type Aspect = '1:1' | '4:5' | '9:16' | '16:9'

export interface GeneratedImage {
  id: string
  prompt: string
  productId?: string
  style: string
  palette: [string, string]
  motif: string
  aspect: Aspect
  withLogo: boolean
  overlayText?: string
  createdAt: string
  usedIn?: string
  /** reserved for a real image-generation API response later */
  externalUrl?: string
}

// ─── People ──────────────────────────────────────────────────────────────────

export type CustomerTimelineKind =
  | 'followed' | 'commented' | 'messaged' | 'inquiry' | 'lead_added'
  | 'follow_up' | 'order' | 'payment' | 'delivery' | 'review'

export interface CustomerTimelineEvent {
  id: string
  kind: CustomerTimelineKind
  text: string
  at: string
  channel?: Channel | 'direct'
}

export interface Customer {
  id: string
  name: string
  phone?: string
  email?: string
  avatarColor: string
  socials: { platform: Platform | 'messenger' | 'webchat'; handle: string }[]
  productsDiscussed: string[]
  productsViewed?: string[]
  leadScore: number
  stage: PipelineStage
  intent: 'high' | 'medium' | 'low'
  purchaseHistory: { productId: string; date: string; amount: number }[]
  tags: string[]
  notes: string
  company?: string
  location?: string
  lastActive: string
  source: Channel | 'direct' | 'linkedin'
  timeline?: CustomerTimelineEvent[]
  // team assignment (SaaS layer)
  assigneeId?: string
  assignedBy?: string
  assignedAt?: string
}

export interface Message {
  id: string
  from: 'customer' | 'ai' | 'owner'
  text: string
  time: string
}

export type ConversationStatus = 'new' | 'open' | 'waiting' | 'qualified' | 'won' | 'lost' | 'escalated'

export interface Conversation {
  id: string
  customerId: string
  channel: Channel
  /** which connected social account this conversation arrived on */
  accountId?: string
  status: ConversationStatus
  unread: number
  messages: Message[]
  lastTime: string
  aiHandled: boolean
  // team assignment (SaaS layer)
  assigneeId?: string
  assignedBy?: string
  assignedAt?: string
}

// ─── Comments ────────────────────────────────────────────────────────────────

export type CommentStatus = 'pending' | 'replied' | 'approved' | 'escalated' | 'ignored'
export type Sentiment = 'positive' | 'neutral' | 'negative'

export interface CommentItem {
  id: string
  customerName: string
  platform: Platform
  postId: string
  text: string
  time: string
  sentiment: Sentiment
  intent: 'price inquiry' | 'product question' | 'purchase intent' | 'complaint' | 'praise' | 'objection'
  intentScore: number
  suggestedReply: string
  status: CommentStatus
  avatarColor: string
}

// ─── Products ────────────────────────────────────────────────────────────────

export interface Product {
  id: string
  name: string
  category: string
  description: string
  price: number
  compareAtPrice?: number
  palette: [string, string]
  motif: string
  features: string[]
  benefits: string[]
  inventory: number
  productUrl: string
  purchaseUrl: string
  shipping: string
  returns: string
  faqs: { q: string; a: string }[]
  objections: { objection: string; response: string }[]
  salesArguments: string[]
  sku?: string
  options?: { name: string; values: string[] }[] // e.g. size / colour axes
}

// ─── Warehouses, variants & stock ───────────────────────────────────────────

export interface Warehouse {
  id: string
  name: string
  city: string
}

export type StockStatus = 'available' | 'low' | 'out'

export interface ProductVariant {
  id: string
  productId: string
  name: string            // "Large · Black"
  sku: string
  options: { name: string; value: string }[]
  priceDelta: number
  palette: [string, string]
}

export interface InventoryRecord {
  id: string
  productId: string
  variantId: string | null
  sku: string
  warehouseId: string
  available: number
  reserved: number
  lowStockThreshold: number
  updatedAt: string
}

// ─── Orders ──────────────────────────────────────────────────────────────────

export type OrderStatus =
  | 'draft' | 'pending' | 'confirmed' | 'paid' | 'processing'
  | 'shipped' | 'delivered' | 'cancelled' | 'refunded'

export interface Order {
  id: string
  customerId: string
  items: { productId: string; variantId?: string; qty: number; price: number }[]
  subtotal: number
  discount: number
  shipping: number
  total: number
  status: OrderStatus
  paymentMethod?: string
  shippingAddress?: string
  channel: Channel | 'direct'
  date: string
}

// ─── Follow-up engine ────────────────────────────────────────────────────────

export interface FollowUpSequence {
  id: string
  name: string
  trigger: string
  delayHours: number
  message: string
  conditions: string[]
  maxFollowUps: number
  stopConditions: string[]
  active: boolean
  channel: Channel
}

export interface FollowUpEnrollment {
  id: string
  sequenceId: string
  customerId: string
  step: number
  nextActionAt: string
  status: 'waiting' | 'messaged' | 'responded' | 'purchased' | 'stopped'
}

// ─── Ads ─────────────────────────────────────────────────────────────────────

export interface AdCreative {
  id: string
  name: string
  imageId?: string
  palette: [string, string]
  motif: string
  headline: string
  primaryText: string
  cta: string
  audience: string
  variant: 'A' | 'B' | 'C'
  metrics: { impressions: number; clicks: number; conversions: number }
}

export interface AdSet {
  id: string
  name: string
  audience: string
  dailyBudget: number
  ads: number
}

export interface AdCampaign {
  id: string
  name: string
  platform: AdPlatform
  objective: string
  status: 'draft' | 'pending_approval' | 'active' | 'paused' | 'completed'
  audience: { gender?: string; ageMin: number; ageMax: number; location: string; interests: string[] }
  dailyBudget: number
  spend: number
  impressions: number
  reach: number
  clicks: number
  leads: number
  purchases: number
  revenue: number
  startDate: string
  structure: { adSets: number; adsPerSet: number }
  adSetsDetail?: AdSet[]
  creatives: AdCreative[]
  createdBy: 'ai' | 'owner'
  // team assignment (SaaS layer)
  assigneeId?: string
  assignedBy?: string
  assignedAt?: string
}

// ─── Analytics & insights ────────────────────────────────────────────────────

export interface DayMetric {
  date: string
  followers: number
  reach: number
  engagement: number
  comments: number
  messages: number
  leads: number
  qualifiedLeads: number
  orders: number
  revenue: number
  adSpend: number
  /** live API-pulled per-platform insights ({ [platform]: {...} }) — only written in live mode, never fabricated */
  platformMetrics?: Record<string, Record<string, unknown>>
}

export interface Insight {
  id: string
  type: 'win' | 'risk' | 'opportunity' | 'recommendation'
  title: string
  detail: string
  action: string
  createdAt: string
}

// ─── Approvals ───────────────────────────────────────────────────────────────

export type ApprovalType =
  | 'publish_content'
  | 'bulk_message'
  | 'launch_ads'
  | 'budget_increase'
  | 'discount'
  | 'sensitive_message'

export interface Approval {
  id: string
  type: ApprovalType
  action: string
  reasoning: string
  target: string
  preview: string
  expectedResult: string
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
}

// ─── AI tasks & activity ─────────────────────────────────────────────────────

export type TaskStepStatus = 'pending' | 'running' | 'done' | 'blocked'
export interface TaskStep {
  step: string
  status: TaskStepStatus
  detail?: string
}

export interface AiTask {
  id: string
  command: string
  steps: TaskStep[]
  status: 'planning' | 'awaiting_approval' | 'running' | 'completed' | 'failed'
  progress: number
  createdAt: string
  result?: string
  error?: string
  approvalId?: string
}

export interface AiActivity {
  id: string
  time: string
  kind: 'content' | 'inbox' | 'sales' | 'ads' | 'system' | 'comment' | 'followup' | 'inventory'
  text: string
  /** account handle the action happened on (multi-account feed) */
  account?: string
  workspace?: string
  resource?: string
  result?: string
  view?: string
}

// ─── AI content planner (weekly themes) ──────────────────────────────────────

export type PlannerDayTheme =
  | 'product_education' | 'product_showcase' | 'problem_solution' | 'carousel'
  | 'promotion' | 'engagement' | 'brand_story'

export interface PlannerDay {
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday'
  theme: PlannerDayTheme
  productId?: string
  note: string
  format: ContentFormat
  time: string
  approved: boolean
}

export interface WeeklyPlan {
  id: string
  title: string
  days: PlannerDay[]
  createdAt: string
  status: 'draft' | 'approved' | 'scheduled'
}

// ─── Notifications center ────────────────────────────────────────────────────

export type NotificationKind =
  | 'new_lead' | 'high_value_lead' | 'new_order' | 'low_stock' | 'out_of_stock'
  | 'ai_approval' | 'campaign_issue' | 'escalation' | 'integration_issue'
  | 'new_message' | 'new_comment' | 'content_published' | 'followup_sent'

export interface AppNotification {
  id: string
  kind: NotificationKind
  title: string
  body: string
  at: string
  read: boolean
  view?: ViewLink
}

export type ViewLink =
  | 'dashboard' | 'agent' | 'social' | 'studio' | 'calendar' | 'media' | 'accounts'
  | 'ads' | 'inbox' | 'whatsapp' | 'comments' | 'leads' | 'customers' | 'products'
  | 'inventory' | 'orders' | 'followups' | 'analytics' | 'approvals' | 'integrations'
  | 'settings' | 'team' | 'roles' | 'audit' | 'account' | 'workspace' | 'workspaces'

// ─── Business profile & AI config ────────────────────────────────────────────

export interface BusinessProfile {
  name: string
  description: string
  industry: string
  targetAudience: string
  location: string
  brandVoice: string
  brandColors: string[]
  website: string
  email: string
  phone: string
  goals: string[]
}

export interface AiConfig {
  autonomy: 'suggest' | 'approve_first' | 'auto_pilot'
  creativity: number
  approvalPublish: boolean
  approvalBulkMessages: boolean
  approvalAds: boolean
  approvalDiscounts: boolean
  approvalSensitive: boolean
  workingHours: string
}
