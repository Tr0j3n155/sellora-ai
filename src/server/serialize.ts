import type { Prisma } from '@prisma/client'
import type {
  AccountGroup, AdCampaign, AdCreative, AdSet, AiActivity, AiConfig, AiTask, Approval, AppNotification,
  BusinessProfile, CommentItem, ContentItem, Conversation, Customer, CustomerTimelineEvent, DayMetric,
  FollowUpEnrollment, FollowUpSequence, GeneratedImage, Insight, InventoryRecord, MediaAsset, MediaFolder,
  Message, Order, Product, ProductVariant, SocialIntegration, Warehouse, WeeklyPlan, Platform, Channel,
  ContentFormat, ContentStatus, ConversationStatus, CustomerTimelineKind, OrderStatus, PipelineStage,
  MediaKind, Aspect, AdPlatform, ApprovalType, PlannerDay, ContentDestination,
} from '@/lib/aim/types'
import type {
  ApiKey, AuditEvent, Invitation, LoginEvent, Role, SaasUser, Subscription, UserSession, Workspace,
  WorkspaceMember,
} from '@/lib/aim/saas-types'

// ─── DB row → client domain type mappers (dates → ISO strings) ───────────────

type AnyRow = Record<string, unknown>
const iso = (d: unknown): string => (d instanceof Date ? d.toISOString() : ((d as string) ?? new Date().toISOString()))
const isoU = (d: unknown): string | undefined => (d instanceof Date ? d.toISOString() : undefined)
const j = <T>(v: unknown, fallback: T): T => ((v ?? fallback) as T)

export function mapUser(u: AnyRow): SaasUser {
  return {
    id: u.id as string, name: u.name as string, email: u.email as string,
    password: '', // never leaves the server
    avatarColor: (u.avatarColor as string) ?? '#8b5cf6', jobTitle: (u.jobTitle as string) ?? undefined,
    emailVerified: !!u.emailVerified, timezone: (u.timezone as string) ?? 'Asia/Dubai',
    language: (u.language as 'en') ?? 'en',
    notifications: j(u.notifyPrefs, { productUpdates: true, approvals: true, dailyDigest: false, mentions: true, channel: 'both' }),
    twoFactor: { enabled: !!u.twoFactorEnabled, method: 'authenticator_app', recoveryCodes: [] },
    createdAt: iso(u.createdAt),
  }
}

export function mapDirectoryUser(u: AnyRow) {
  return { id: u.id as string, name: u.name as string, email: u.email as string, avatarColor: (u.avatarColor as string) ?? '#8b5cf6', jobTitle: (u.jobTitle as string) ?? undefined }
}

export function mapSession(s: AnyRow, currentSessionId?: string): UserSession {
  return {
    id: s.id as string, userId: s.userId as string, device: s.device as string, browser: s.browser as string,
    ip: s.ip as string, location: s.location as string, current: s.id === currentSessionId,
    createdAt: iso(s.createdAt), lastActiveAt: iso(s.lastActiveAt), expiresAt: iso(s.expiresAt),
  }
}

export function mapLoginEvent(l: AnyRow): LoginEvent {
  return { id: l.id as string, userId: l.userId as string, time: iso(l.time), device: l.device as string, ip: l.ip as string, location: l.location as string, result: l.result as LoginEvent['result'] }
}

export function mapWorkspace(w: AnyRow, customRoles: Role[]): Workspace {
  return {
    id: w.id as string, name: w.name as string, businessName: w.businessName as string,
    industry: w.industry as string, country: w.country as string, currency: w.currency as string,
    timezone: w.timezone as string, website: w.website as string, description: w.description as string,
    brandColor: w.brandColor as string, ownerId: w.ownerId as string, createdAt: iso(w.createdAt),
    customRoles,
  }
}

export function mapMember(m: AnyRow): WorkspaceMember {
  return {
    id: m.id as string, userId: m.userId as string, workspaceId: m.workspaceId as string,
    roleId: m.roleId as string, status: m.status as WorkspaceMember['status'],
    assignedOnly: !!m.assignedOnly, invitedBy: (m.invitedBy as string) ?? undefined,
    joinedAt: iso(m.joinedAt), lastActiveAt: iso(m.lastActiveAt),
  }
}

export function mapInvitation(i: AnyRow): Invitation {
  return {
    id: i.id as string, workspaceId: i.workspaceId as string, email: i.email as string,
    name: i.name as string, roleId: i.roleId as string, status: i.status as Invitation['status'],
    invitedBy: i.invitedById as string, invitedAt: iso(i.invitedAt), expiresAt: iso(i.expiresAt), token: i.token as string,
  }
}

export function mapAudit(a: AnyRow): AuditEvent {
  return {
    id: a.id as string, workspaceId: a.workspaceId as string, actorId: a.actorId as string,
    actorName: a.actorName as string, actorType: a.actorType as 'user' | 'ai',
    aiAgent: (a.aiAgent as string) ?? undefined, category: a.category as AuditEvent['category'],
    action: a.action as string, resource: a.resource as string, detail: (a.detail as string) ?? undefined,
    ip: (a.ip as string) ?? undefined, device: (a.device as string) ?? undefined,
    timestamp: iso(a.timestamp), result: a.result as AuditEvent['result'],
  }
}

export function mapSubscription(s: AnyRow): Subscription {
  return {
    workspaceId: s.workspaceId as string, plan: s.plan as Subscription['plan'],
    status: s.status as Subscription['status'], currency: s.currency as string,
    renewalDate: iso(s.renewalDate), paymentMethod: j(s.paymentMethod, undefined),
    usage: j(s.usage, { aiActions: 0, messages: 0, posts: 0 }),
    invoices: j(s.invoices, []),
  }
}

export function mapApiKey(k: AnyRow): ApiKey {
  return {
    id: k.id as string, workspaceId: k.workspaceId as string, name: k.name as string,
    prefix: k.prefix as string, secret: undefined, // secrets are shown exactly once, at creation
    scopes: j(k.scopes, [] as string[]), createdBy: k.createdById as string,
    createdAt: iso(k.createdAt), lastUsed: isoU(k.lastUsedAt), revoked: !!k.revoked,
  }
}

// ─── Domain mappers ──────────────────────────────────────────────────────────

export function mapAccount(a: AnyRow): SocialIntegration {
  return {
    id: a.id as string, platform: a.platform as Platform, accountName: a.accountName as string,
    handle: a.handle as string, status: a.status as SocialIntegration['status'],
    permissions: j(a.permissions, [] as string[]),
    lastSync: a.lastSync ? iso(a.lastSync) : '—',
    followers: (a.followers as number) ?? 0, connectedAt: isoU(a.connectedAt), adapter: a.adapter as string,
    avatarColor: (a.avatarColor as string) ?? undefined, groupId: (a.groupId as string) ?? undefined,
    isDefault: !!a.isDefault, disabled: !!a.disabled,
    contentPublished: (a.contentPublished as number) ?? 0, messagesCount: (a.messagesCount as number) ?? 0,
    leadsCount: (a.leadsCount as number) ?? 0, revenue: (a.revenue as number) ?? 0,
    // real connection facts (tokens NEVER leave the server)
    externalId: (a.externalId as string) ?? undefined,
    connectionMode: (a.connectionMode as 'live' | 'sandbox') ?? 'sandbox',
    hasStoredTokens: !!(a.accessTokenEnc || a.refreshTokenEnc),
    tokenExpiresAt: isoU(a.tokenExpiresAt),
    scopes: j(a.scopes, [] as string[]),
    healthStatus: (a.healthStatus as 'unknown' | 'healthy' | 'degraded' | 'invalid') ?? 'unknown',
    healthDetail: (a.healthDetail as string) ?? undefined,
    lastHealthCheck: isoU(a.lastHealthCheck),
  }
}

export function mapDestination(d: AnyRow): ContentDestination {
  return {
    id: d.id as string,
    contentId: d.contentId as string,
    accountId: d.accountId as string,
    platform: d.platform as Platform,
    status: d.status as ContentDestination['status'],
    payload: j(d.payload, undefined),
    providerPostId: (d.providerPostId as string) ?? undefined,
    permalink: (d.permalink as string) ?? undefined,
    error: j(d.error, undefined),
    mode: (d.mode as 'live' | 'sandbox') ?? 'sandbox',
    attempts: (d.attempts as number) ?? 0,
    scheduledAt: isoU(d.scheduledAt),
    publishedAt: isoU(d.publishedAt),
    lastAttemptAt: isoU(d.lastAttemptAt),
    createdAt: iso(d.createdAt),
  }
}

export function mapAccountGroup(g: AnyRow): AccountGroup {
  return { id: g.id as string, name: g.name as string, color: g.color as string }
}

export function mapProduct(p: AnyRow): Product {
  return {
    id: p.id as string, name: p.name as string, category: p.category as string,
    description: p.description as string, price: p.price as number, compareAtPrice: (p.compareAtPrice as number) ?? undefined,
    palette: j(p.palette, ['#7C3AED', '#170024']), motif: (p.motif as string) ?? '✦',
    features: j(p.features, [] as string[]), benefits: j(p.benefits, [] as string[]),
    inventory: (p.inventory as number) ?? 0, productUrl: p.productUrl as string, purchaseUrl: p.purchaseUrl as string,
    shipping: p.shipping as string, returns: p.returns as string,
    faqs: j(p.faqs, [] as { q: string; a: string }[]), objections: j(p.objections, [] as { objection: string; response: string }[]),
    salesArguments: j(p.salesArguments, [] as string[]), sku: (p.sku as string) ?? undefined,
    options: j(p.options, undefined),
  }
}

export function mapWarehouse(w: AnyRow): Warehouse { return { id: w.id as string, name: w.name as string, city: w.city as string } }

export function mapVariant(v: AnyRow): ProductVariant {
  return {
    id: v.id as string, productId: v.productId as string, name: v.name as string, sku: v.sku as string,
    options: j(v.options, [] as { name: string; value: string }[]), priceDelta: (v.priceDelta as number) ?? 0,
    palette: j(v.palette, ['#7C3AED', '#170024']),
  }
}

export function mapInventory(i: AnyRow): InventoryRecord {
  return {
    id: i.id as string, productId: i.productId as string, variantId: (i.variantId as string) ?? null,
    sku: i.sku as string, warehouseId: i.warehouseId as string, available: i.available as number,
    reserved: i.reserved as number, lowStockThreshold: i.lowStockThreshold as number, updatedAt: iso(i.updatedAt),
  }
}

export function mapContent(c: AnyRow & { destinations?: AnyRow[] }): ContentItem {
  return {
    id: c.id as string, title: c.title as string, productId: (c.productId as string) ?? undefined,
    objective: c.objective as string, platform: c.platform as Platform, accountId: (c.accountId as string) ?? undefined,
    format: c.format as ContentFormat, audience: c.audience as string, tone: c.tone as string,
    offer: (c.offer as string) ?? undefined, idea: c.idea as string, caption: c.caption as string,
    headline: c.headline as string, cta: c.cta as string, hashtags: j(c.hashtags, [] as string[]),
    recommendedTime: c.recommendedTime as string, status: c.status as ContentStatus,
    scheduledAt: isoU(c.scheduledAt), publishedAt: isoU(c.publishedAt), imageId: (c.imageId as string) ?? undefined,
    createdAt: iso(c.createdAt), engagement: j(c.engagement, undefined), payload: j(c.payload, undefined), createdBy: c.createdBy as 'ai' | 'owner',
    assigneeId: (c.assigneeId as string) ?? undefined, assignedBy: (c.assignedBy as string) ?? undefined,
    assignedAt: isoU(c.assignedAt),
    destinations: c.destinations?.map(mapDestination),
  }
}

export function mapImage(g: AnyRow): GeneratedImage {
  return {
    id: g.id as string, prompt: g.prompt as string, productId: (g.productId as string) ?? undefined,
    style: g.style as string, palette: j(g.palette, ['#7C3AED', '#170024']), motif: (g.motif as string) ?? '✦',
    aspect: g.aspect as Aspect, withLogo: !!g.withLogo, overlayText: (g.overlayText as string) ?? undefined,
    createdAt: iso(g.createdAt), usedIn: (g.usedIn as string) ?? undefined,
    externalUrl: (g.dataUrl as string) ?? (g.externalUrl as string) ?? undefined,
  }
}

export function mapMediaAsset(m: AnyRow): MediaAsset {
  return {
    id: m.id as string, name: m.name as string, kind: m.kind as MediaKind, folderId: (m.folderId as string) ?? null,
    tags: j(m.tags, [] as string[]), palette: j(m.palette, ['#7C3AED', '#170024']), motif: (m.motif as string) ?? '✦',
    aspect: m.aspect as Aspect, sizeKb: m.sizeKb as number, productId: (m.productId as string) ?? undefined,
    createdAt: iso(m.createdAt), usedIn: j(m.usedIn, undefined),
  }
}

export function mapMediaFolder(f: AnyRow): MediaFolder { return { id: f.id as string, name: f.name as string, color: f.color as string } }

export function mapTimeline(e: AnyRow): CustomerTimelineEvent {
  return { id: e.id as string, kind: e.kind as CustomerTimelineKind, text: e.text as string, at: iso(e.at), channel: (e.channel as CustomerTimelineEvent['channel']) ?? undefined }
}

export function mapCustomer(c: AnyRow & { timeline?: AnyRow[] }): Customer {
  return {
    id: c.id as string, name: c.name as string, phone: (c.phone as string) ?? undefined, email: (c.email as string) ?? undefined,
    avatarColor: c.avatarColor as string, socials: j(c.socials, [] as Customer['socials']),
    productsDiscussed: j(c.productsDiscussed, [] as string[]), productsViewed: j(c.productsViewed, [] as string[]),
    leadScore: c.leadScore as number, stage: c.stage as PipelineStage, intent: c.intent as Customer['intent'],
    purchaseHistory: j(c.purchaseHistory, [] as Customer['purchaseHistory']), tags: j(c.tags, [] as string[]),
    notes: c.notes as string, company: (c.company as string) ?? undefined, location: (c.location as string) ?? undefined,
    lastActive: iso(c.lastActive), source: c.source as Customer['source'],
    timeline: c.timeline?.map(mapTimeline),
    assigneeId: (c.assigneeId as string) ?? undefined, assignedBy: (c.assignedBy as string) ?? undefined,
    assignedAt: isoU(c.assignedAt),
  }
}

export function mapMessage(m: AnyRow): Message {
  return { id: m.id as string, from: m.sender as Message['from'], text: m.text as string, time: iso(m.time) }
}

export function mapConversation(c: AnyRow & { messages?: AnyRow[] }): Conversation {
  return {
    id: c.id as string, customerId: c.customerId as string, channel: c.channel as Channel,
    accountId: (c.accountId as string) ?? undefined, status: c.status as ConversationStatus,
    unread: c.unread as number, messages: (c.messages ?? []).map(mapMessage),
    lastTime: iso(c.lastTime), aiHandled: !!c.aiHandled,
    assigneeId: (c.assigneeId as string) ?? undefined, assignedBy: (c.assignedBy as string) ?? undefined,
    assignedAt: isoU(c.assignedAt),
  }
}

export function mapComment(c: AnyRow): CommentItem {
  return {
    id: c.id as string, customerName: c.customerName as string, platform: c.platform as Platform,
    postId: c.postId as string, text: c.text as string, time: iso(c.time),
    sentiment: c.sentiment as CommentItem['sentiment'], intent: c.intent as CommentItem['intent'],
    intentScore: c.intentScore as number, suggestedReply: c.suggestedReply as string,
    status: c.status as CommentItem['status'], avatarColor: c.avatarColor as string,
  }
}

export function mapOrder(o: AnyRow & { items?: AnyRow[] }): Order {
  return {
    id: o.id as string, customerId: o.customerId as string,
    items: (o.items ?? []).map(i => ({ productId: i.productId as string, variantId: (i.variantId as string) ?? undefined, qty: i.qty as number, price: i.price as number })),
    subtotal: o.subtotal as number, discount: o.discount as number, shipping: o.shipping as number,
    total: o.total as number, status: o.status as OrderStatus, paymentMethod: (o.paymentMethod as string) ?? undefined,
    shippingAddress: (o.shippingAddress as string) ?? undefined, channel: o.channel as Order['channel'], date: iso(o.date),
  }
}

export function mapSequence(s: AnyRow): FollowUpSequence {
  return {
    id: s.id as string, name: s.name as string, trigger: s.trigger as string, delayHours: s.delayHours as number,
    message: s.message as string, conditions: j(s.conditions, [] as string[]), maxFollowUps: s.maxFollowUps as number,
    stopConditions: j(s.stopConditions, [] as string[]), active: !!s.active, channel: s.channel as Channel,
  }
}

export function mapEnrollment(e: AnyRow): FollowUpEnrollment {
  return { id: e.id as string, sequenceId: e.sequenceId as string, customerId: e.customerId as string, step: e.step as number, nextActionAt: iso(e.nextActionAt), status: e.status as FollowUpEnrollment['status'] }
}

export function mapAdSet(a: AnyRow): AdSet { return { id: a.id as string, name: a.name as string, audience: a.audience as string, dailyBudget: a.dailyBudget as number, ads: a.ads as number } }

export function mapAdCreative(c: AnyRow): AdCreative {
  return {
    id: c.id as string, name: c.name as string, imageId: (c.imageId as string) ?? undefined,
    palette: j(c.palette, ['#7C3AED', '#170024']), motif: (c.motif as string) ?? '✦',
    headline: c.headline as string, primaryText: c.primaryText as string, cta: c.cta as string,
    audience: c.audience as string, variant: c.variant as 'A' | 'B' | 'C',
    metrics: j(c.metrics, { impressions: 0, clicks: 0, conversions: 0 }),
  }
}

export function mapCampaign(c: AnyRow & { adSets?: AnyRow[]; creatives?: AnyRow[] }): AdCampaign {
  return {
    id: c.id as string, name: c.name as string, platform: c.platform as AdPlatform, objective: c.objective as string,
    status: c.status as AdCampaign['status'], audience: j(c.audience, {} as AdCampaign['audience']),
    dailyBudget: c.dailyBudget as number, spend: c.spend as number, impressions: c.impressions as number,
    reach: c.reach as number, clicks: c.clicks as number, leads: c.leads as number,
    purchases: c.purchases as number, revenue: c.revenue as number, startDate: isoU(c.startDate) ?? '',
    structure: j(c.structure, { adSets: 0, adsPerSet: 0 }),
    adSetsDetail: c.adSets?.map(mapAdSet), creatives: (c.creatives ?? []).map(mapAdCreative),
    createdBy: c.createdBy as 'ai' | 'owner',
    assigneeId: (c.assigneeId as string) ?? undefined, assignedBy: (c.assignedBy as string) ?? undefined,
    assignedAt: isoU(c.assignedAt),
  }
}

export function mapApproval(a: AnyRow): Approval {
  return {
    id: a.id as string, type: a.type as ApprovalType, action: a.action as string,
    reasoning: a.reasoning as string, target: a.target as string, preview: a.preview as string,
    expectedResult: a.expectedResult as string, status: a.status as Approval['status'], createdAt: iso(a.createdAt),
  }
}

export function mapTask(t: AnyRow): AiTask {
  return {
    id: t.id as string, command: t.command as string, steps: j(t.steps, [] as AiTask['steps']),
    status: t.status as AiTask['status'], progress: t.progress as number, createdAt: iso(t.createdAt),
    result: (t.result as string) ?? undefined, error: (t.error as string) ?? undefined,
    approvalId: (t.approvalId as string) ?? undefined,
  }
}

export function mapActivity(a: AnyRow): AiActivity {
  return {
    id: a.id as string, time: iso(a.time), kind: a.kind as AiActivity['kind'], text: a.text as string,
    account: (a.account as string) ?? undefined, workspace: (a.workspace as string) ?? undefined,
    resource: (a.resource as string) ?? undefined, result: (a.result as string) ?? undefined,
    view: (a.view as string) ?? undefined,
  }
}

export function mapInsight(i: AnyRow): Insight {
  return { id: i.id as string, type: i.type as Insight['type'], title: i.title as string, detail: i.detail as string, action: i.action as string, createdAt: iso(i.createdAt) }
}

export function mapMetricDay(m: AnyRow): DayMetric {
  return {
    date: m.date as string, followers: m.followers as number, reach: m.reach as number,
    engagement: m.engagement as number, comments: m.comments as number, messages: m.messages as number,
    leads: m.leads as number, qualifiedLeads: m.qualifiedLeads as number, orders: m.orders as number,
    revenue: m.revenue as number, adSpend: m.adSpend as number,
    platformMetrics: j(m.platformMetrics, undefined),
  }
}

export function mapNotification(n: AnyRow): AppNotification {
  return {
    id: n.id as string, kind: n.kind as AppNotification['kind'], title: n.title as string,
    body: n.body as string, at: iso(n.at), read: !!n.read, view: (n.view as AppNotification['view']) ?? undefined,
  }
}

export function mapProfile(p: AnyRow): BusinessProfile {
  return {
    name: p.name as string, description: p.description as string, industry: p.industry as string,
    targetAudience: p.targetAudience as string, location: p.location as string, brandVoice: p.brandVoice as string,
    brandColors: j(p.brandColors, [] as string[]), website: p.website as string, email: p.email as string,
    phone: p.phone as string, goals: j(p.goals, [] as string[]),
  }
}

export function mapAiConfig(c: AnyRow): AiConfig {
  return {
    autonomy: c.autonomy as AiConfig['autonomy'], creativity: c.creativity as number,
    approvalPublish: !!c.approvalPublish, approvalBulkMessages: !!c.approvalBulkMessages,
    approvalAds: !!c.approvalAds, approvalDiscounts: !!c.approvalDiscounts,
    approvalSensitive: !!c.approvalSensitive, workingHours: c.workingHours as string,
  }
}

export function mapWeeklyPlan(w: AnyRow): WeeklyPlan {
  return { id: w.id as string, title: w.title as string, days: j(w.days, [] as PlannerDay[]), createdAt: iso(w.createdAt), status: w.status as WeeklyPlan['status'] }
}

// JSON-safe cast helper for Prisma.InputJsonValue
export function json(v: unknown): Prisma.InputJsonValue {
  return v as Prisma.InputJsonValue
}
