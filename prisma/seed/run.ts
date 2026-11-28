/**
 * Sellora AI — production seed.
 * Ports the interconnected demo datasets (Luna & Bloom, Velour Abbaya,
 * Northlight Media) plus the SaaS org (users, workspaces, members,
 * invitations, subscriptions, API keys, audit history) into SQLite.
 *
 * Run: bun prisma/seed/run.ts
 */
import { PrismaClient } from '@prisma/client'
import { hashPassword, hashApiKey } from '../../src/server/auth'
import * as storeData from '../../src/lib/aim/data'
import { fashionWorkspaceData, agencyWorkspaceData, type WorkspaceData } from '../../src/lib/aim/workspace-data'
import {
  SEED_USERS, SEED_WORKSPACES, SEED_MEMBERS, SEED_INVITATIONS,
  SEED_LOGIN_HISTORY, SEED_AUDIT, SEED_SUBSCRIPTIONS, SEED_API_KEYS,
} from '../../src/lib/aim/saas-data'

const db = new PrismaClient()
const dt = (iso: string | undefined | null) => (iso ? new Date(iso) : undefined)
/** parse a possibly-phony date string ('—' for never-synced) */
const sdt = (iso: string | undefined | null): Date | null => {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

async function seedWorkspaceData(workspaceId: string, data: WorkspaceData) {
  // catalog
  for (const p of data.products) {
    await db.product.create({ data: {
      id: p.id, workspaceId, name: p.name, category: p.category, description: p.description,
      price: p.price, compareAtPrice: p.compareAtPrice ?? null,
      palette: p.palette, motif: p.motif, features: p.features, benefits: p.benefits,
      inventory: p.inventory, productUrl: p.productUrl, purchaseUrl: p.purchaseUrl,
      shipping: p.shipping, returns: p.returns, faqs: p.faqs, objections: p.objections,
      salesArguments: p.salesArguments, sku: p.sku ?? null, options: p.options ?? undefined,
      createdAt: new Date(),
    } })
  }
  for (const w of data.warehouses) await db.warehouse.create({ data: { id: w.id, workspaceId, name: w.name, city: w.city } })
  for (const v of data.variants) await db.productVariant.create({ data: {
    id: v.id, workspaceId, productId: v.productId, name: v.name, sku: v.sku,
    options: v.options, priceDelta: v.priceDelta, palette: v.palette,
  } })
  for (const i of data.inventory) await db.inventoryRecord.create({ data: {
    id: i.id, workspaceId, productId: i.productId, variantId: i.variantId, sku: i.sku,
    warehouseId: i.warehouseId, available: i.available, reserved: i.reserved,
    lowStockThreshold: i.lowStockThreshold, updatedAt: new Date(i.updatedAt),
  } })

  // social
  for (const g of data.accountGroups) await db.accountGroup.create({ data: { id: g.id, workspaceId, name: g.name, color: g.color } })
  for (const a of data.integrations) await db.socialAccount.create({ data: {
    id: a.id, workspaceId, platform: a.platform, accountName: a.accountName, handle: a.handle,
    externalId: a.status === 'connected' ? `sbx-${a.id}` : null,
    status: a.status, permissions: a.permissions, lastSync: sdt(a.lastSync),
    followers: a.followers, connectedAt: dt(a.connectedAt), adapter: a.adapter,
    avatarColor: a.avatarColor ?? null, groupId: a.groupId ?? null,
    isDefault: a.isDefault ?? false, disabled: a.disabled ?? false,
    contentPublished: a.contentPublished ?? 0, messagesCount: a.messagesCount ?? 0,
    leadsCount: a.leadsCount ?? 0, revenue: a.revenue ?? 0,
  } })

  // people
  for (const c of data.customers) {
    await db.customer.create({ data: {
      id: c.id, workspaceId, name: c.name, phone: c.phone ?? null, email: c.email ?? null,
      avatarColor: c.avatarColor, socials: c.socials, productsDiscussed: c.productsDiscussed,
      productsViewed: c.productsViewed ?? [], leadScore: c.leadScore, stage: c.stage,
      intent: c.intent, purchaseHistory: c.purchaseHistory, tags: c.tags, notes: c.notes,
      company: c.company ?? null, location: c.location ?? null,
      lastActive: new Date(c.lastActive), source: c.source,
      assigneeId: c.assigneeId ?? null, assignedBy: c.assignedBy ?? null, assignedAt: dt(c.assignedAt),
    } })
    for (const e of c.timeline ?? []) {
      await db.timelineEvent.create({ data: {
        id: e.id, workspaceId, customerId: c.id, kind: e.kind, text: e.text,
        at: new Date(e.at), channel: e.channel ?? null,
      } })
    }
  }
  for (const cv of data.conversations) {
    await db.conversation.create({ data: {
      id: cv.id, workspaceId, customerId: cv.customerId, channel: cv.channel,
      accountId: cv.accountId ?? null, status: cv.status, unread: cv.unread,
      aiHandled: cv.aiHandled, lastTime: new Date(cv.lastTime),
      assigneeId: cv.assigneeId ?? null, assignedBy: cv.assignedBy ?? null, assignedAt: dt(cv.assignedAt),
    } })
    for (const m of cv.messages) {
      await db.message.create({ data: { id: m.id, conversationId: cv.id, sender: m.from, text: m.text, time: new Date(m.time) } })
    }
  }
  for (const cm of data.comments) await db.commentItem.create({ data: {
    id: cm.id, workspaceId, customerName: cm.customerName, platform: cm.platform, postId: cm.postId,
    text: cm.text, time: new Date(cm.time), sentiment: cm.sentiment, intent: cm.intent,
    intentScore: cm.intentScore, suggestedReply: cm.suggestedReply, status: cm.status,
    avatarColor: cm.avatarColor,
  } })

  // orders
  for (const o of data.orders) {
    await db.order.create({ data: {
      id: o.id, workspaceId, customerId: o.customerId, subtotal: o.subtotal,
      discount: o.discount, shipping: o.shipping, total: o.total, status: o.status,
      paymentMethod: o.paymentMethod ?? null, shippingAddress: o.shippingAddress ?? null,
      channel: o.channel, date: new Date(o.date),
    } })
    for (const it of o.items) {
      await db.orderItem.create({ data: {
        id: `${o.id}-${it.productId}-${it.qty}-${Math.round(it.price)}`, orderId: o.id,
        productId: it.productId, variantId: it.variantId ?? null, qty: it.qty, price: it.price,
      } })
    }
  }

  // content & media
  for (const c of data.content) await db.contentItem.create({ data: {
    id: c.id, workspaceId, title: c.title, productId: c.productId ?? null,
    objective: c.objective, platform: c.platform, accountId: c.accountId ?? null,
    format: c.format, audience: c.audience, tone: c.tone, offer: c.offer ?? null,
    idea: c.idea, caption: c.caption, headline: c.headline, cta: c.cta,
    hashtags: c.hashtags, recommendedTime: c.recommendedTime, status: c.status,
    scheduledAt: dt(c.scheduledAt), publishedAt: dt(c.publishedAt), imageId: c.imageId ?? null,
    createdAt: new Date(c.createdAt), engagement: c.engagement ?? undefined, createdBy: c.createdBy,
    assigneeId: c.assigneeId ?? null, assignedBy: c.assignedBy ?? null, assignedAt: dt(c.assignedAt),
  } })
  for (const img of data.images) await db.generatedImage.create({ data: {
    id: img.id, workspaceId, prompt: img.prompt, productId: img.productId ?? null,
    style: img.style, palette: img.palette, motif: img.motif, aspect: img.aspect,
    withLogo: img.withLogo, overlayText: img.overlayText ?? null, createdAt: new Date(img.createdAt),
    usedIn: img.usedIn ?? null, externalUrl: img.externalUrl ?? null,
  } })
  for (const f of data.mediaFolders) await db.mediaFolder.create({ data: { id: f.id, workspaceId, name: f.name, color: f.color } })
  for (const m of data.media) await db.mediaAsset.create({ data: {
    id: m.id, workspaceId, name: m.name, kind: m.kind, folderId: m.folderId, tags: m.tags,
    palette: m.palette, motif: m.motif, aspect: m.aspect, sizeKb: m.sizeKb,
    productId: m.productId ?? null, createdAt: new Date(m.createdAt), usedIn: m.usedIn ?? undefined,
  } })

  // automations & ads
  for (const s of data.sequences) await db.followUpSequence.create({ data: {
    id: s.id, workspaceId, name: s.name, trigger: s.trigger, delayHours: s.delayHours,
    message: s.message, conditions: s.conditions, maxFollowUps: s.maxFollowUps,
    stopConditions: s.stopConditions, active: s.active, channel: s.channel,
  } })
  for (const e of data.enrollments) await db.followUpEnrollment.create({ data: {
    id: e.id, workspaceId, sequenceId: e.sequenceId, customerId: e.customerId,
    step: e.step, nextActionAt: new Date(e.nextActionAt), status: e.status,
  } })
  for (const c of data.campaigns) {
    await db.adCampaign.create({ data: {
      id: c.id, workspaceId, name: c.name, platform: c.platform, objective: c.objective,
      status: c.status, audience: c.audience, dailyBudget: c.dailyBudget, spend: c.spend,
      impressions: c.impressions, reach: c.reach, clicks: c.clicks, leads: c.leads,
      purchases: c.purchases, revenue: c.revenue, startDate: dt(c.startDate),
      structure: c.structure, createdBy: c.createdBy, createdAt: new Date(),
      assigneeId: c.assigneeId ?? null, assignedBy: c.assignedBy ?? null, assignedAt: dt(c.assignedAt),
    } })
    for (const as of c.adSetsDetail ?? []) {
      await db.adSet.create({ data: { id: as.id, workspaceId, campaignId: c.id, name: as.name, audience: as.audience, dailyBudget: as.dailyBudget, ads: as.ads } })
    }
    for (const cr of c.creatives) {
      await db.adCreative.create({ data: {
        id: cr.id, workspaceId, campaignId: c.id, name: cr.name, imageId: cr.imageId ?? null,
        palette: cr.palette, motif: cr.motif, headline: cr.headline, primaryText: cr.primaryText,
        cta: cr.cta, audience: cr.audience, variant: cr.variant, metrics: cr.metrics,
      } })
    }
  }

  // AI layer
  for (const a of data.approvals) await db.approval.create({ data: {
    id: a.id, workspaceId, type: a.type, action: a.action, reasoning: a.reasoning,
    target: a.target, preview: a.preview, expectedResult: a.expectedResult,
    status: a.status, createdAt: new Date(a.createdAt),
  } })
  for (const t of data.tasks) await db.aiTask.create({ data: {
    id: t.id, workspaceId, command: t.command, steps: t.steps as never, status: t.status,
    progress: t.progress, createdAt: new Date(t.createdAt), result: t.result ?? null,
    error: t.error ?? null, approvalId: t.approvalId ?? null,
  } })
  for (const a of data.activities) await db.aiActivity.create({ data: {
    id: a.id, workspaceId, time: new Date(a.time), kind: a.kind, text: a.text,
    account: a.account ?? null, resource: a.resource ?? null, result: a.result ?? null, view: a.view ?? null,
  } })
  for (const i of data.insights) await db.insight.create({ data: {
    id: i.id, workspaceId, type: i.type, title: i.title, detail: i.detail, action: i.action,
    createdAt: new Date(i.createdAt),
  } })
  for (const m of data.metrics) {
    await db.metricDay.create({ data: {
      id: `${workspaceId}-${m.date}`, workspaceId, date: m.date,
      followers: m.followers, reach: m.reach, engagement: m.engagement, comments: m.comments,
      messages: m.messages, leads: m.leads, qualifiedLeads: m.qualifiedLeads,
      orders: m.orders, revenue: m.revenue, adSpend: m.adSpend,
    } }).catch(() => {}) // unique(ws,date) — skip duplicates
  }
  for (const n of data.notifications) await db.notification.create({ data: {
    id: n.id, workspaceId, kind: n.kind, title: n.title, body: n.body,
    at: new Date(n.at), read: n.read, view: n.view ?? null,
  } })

  // settings
  await db.businessProfile.create({ data: {
    workspaceId, name: data.profile.name, description: data.profile.description,
    industry: data.profile.industry, targetAudience: data.profile.targetAudience,
    location: data.profile.location, brandVoice: data.profile.brandVoice,
    brandColors: data.profile.brandColors, website: data.profile.website,
    email: data.profile.email, phone: data.profile.phone, goals: data.profile.goals,
  } })
  await db.aiWorkspaceConfig.create({ data: {
    workspaceId, autonomy: data.aiConfig.autonomy, creativity: data.aiConfig.creativity,
    approvalPublish: data.aiConfig.approvalPublish, approvalBulkMessages: data.aiConfig.approvalBulkMessages,
    approvalAds: data.aiConfig.approvalAds, approvalDiscounts: data.aiConfig.approvalDiscounts,
    approvalSensitive: data.aiConfig.approvalSensitive, workingHours: data.aiConfig.workingHours,
  } })
}

async function main() {
  console.log('· clearing existing data…')
  await db.$transaction([
    db.message.deleteMany(), db.conversation.deleteMany(), db.timelineEvent.deleteMany(),
    db.customer.deleteMany(), db.orderItem.deleteMany(), db.order.deleteMany(),
    db.commentItem.deleteMany(), db.contentItem.deleteMany(), db.generatedImage.deleteMany(),
    db.mediaAsset.deleteMany(), db.mediaFolder.deleteMany(), db.inventoryRecord.deleteMany(),
    db.productVariant.deleteMany(), db.warehouse.deleteMany(), db.product.deleteMany(),
    db.socialAccount.deleteMany(), db.accountGroup.deleteMany(), db.adCreative.deleteMany(),
    db.adSet.deleteMany(), db.adCampaign.deleteMany(), db.followUpEnrollment.deleteMany(),
    db.followUpSequence.deleteMany(), db.approval.deleteMany(), db.aiTask.deleteMany(),
    db.aiActivity.deleteMany(), db.insight.deleteMany(), db.metricDay.deleteMany(),
    db.notification.deleteMany(), db.weeklyPlan.deleteMany(), db.businessProfile.deleteMany(),
    db.aiWorkspaceConfig.deleteMany(), db.auditEvent.deleteMany(), db.apiKey.deleteMany(),
    db.subscription.deleteMany(), db.invitation.deleteMany(), db.role.deleteMany(),
    db.membership.deleteMany(), db.session.deleteMany(), db.loginEvent.deleteMany(),
    db.workspace.deleteMany(), db.user.deleteMany(),
  ])

  console.log('· users…')
  const pwHash = hashPassword('demo1234')
  for (const u of SEED_USERS) {
    await db.user.create({ data: {
      id: u.id, email: u.email.toLowerCase(), name: u.name, passwordHash: pwHash,
      avatarColor: u.avatarColor, jobTitle: u.jobTitle ?? null, emailVerified: u.emailVerified,
      timezone: u.timezone, language: u.language, notifyPrefs: u.notifications,
      twoFactorEnabled: u.twoFactor.enabled, twoFactorSecret: u.twoFactor.secret ?? null,
      recoveryCodes: u.twoFactor.recoveryCodes, createdAt: new Date(u.createdAt),
    } })
  }

  console.log('· workspaces & memberships…')
  for (const w of SEED_WORKSPACES) {
    await db.workspace.create({ data: {
      id: w.id, name: w.name, businessName: w.businessName, industry: w.industry,
      country: w.country, currency: w.currency, timezone: w.timezone, website: w.website,
      description: w.description, brandColor: w.brandColor, ownerId: w.ownerId,
      createdAt: new Date(w.createdAt),
    } })
    for (const r of w.customRoles) {
      await db.role.create({ data: { id: r.id, workspaceId: w.id, name: r.name, description: r.description, permissions: r.permissions, preset: false, system: false } })
    }
  }
  for (const m of SEED_MEMBERS) {
    await db.membership.create({ data: {
      id: m.id, userId: m.userId, workspaceId: m.workspaceId, roleId: m.roleId,
      status: m.status, assignedOnly: m.assignedOnly, invitedBy: m.invitedBy ?? null,
      joinedAt: new Date(m.joinedAt), lastActiveAt: new Date(m.lastActiveAt),
    } })
  }
  for (const i of SEED_INVITATIONS) {
    await db.invitation.create({ data: {
      id: i.id, workspaceId: i.workspaceId, email: i.email, name: i.name, roleId: i.roleId,
      status: i.status, invitedById: i.invitedBy, invitedAt: new Date(i.invitedAt),
      expiresAt: new Date(i.expiresAt), token: i.token,
    } })
  }
  for (const s of SEED_SUBSCRIPTIONS) {
    await db.subscription.create({ data: {
      workspaceId: s.workspaceId, plan: s.plan, status: s.status, currency: s.currency,
      renewalDate: new Date(s.renewalDate), paymentMethod: s.paymentMethod ?? undefined,
      usage: s.usage as never, invoices: s.invoices as never,
    } })
  }
  for (const k of SEED_API_KEYS) {
    const secret = k.secret ?? `sk_live_seed${k.id}fallback`
    await db.apiKey.create({ data: {
      id: k.id, workspaceId: k.workspaceId, name: k.name, prefix: k.prefix,
      keyHash: hashApiKey(secret), scopes: k.scopes, createdById: k.createdBy,
      createdAt: new Date(k.createdAt), revoked: k.revoked ?? false,
    } })
  }
  for (const l of SEED_LOGIN_HISTORY) {
    await db.loginEvent.create({ data: {
      id: l.id, userId: l.userId, time: new Date(l.time), device: l.device, ip: l.ip,
      location: l.location, result: l.result,
    } })
  }
  for (const a of SEED_AUDIT) {
    await db.auditEvent.create({ data: {
      id: a.id, workspaceId: a.workspaceId, actorId: a.actorId, actorName: a.actorName,
      actorType: a.actorType, aiAgent: a.aiAgent ?? null, category: a.category,
      action: a.action, resource: a.resource, detail: a.detail ?? null, ip: a.ip ?? null,
      device: a.device ?? null, timestamp: new Date(a.timestamp), result: a.result,
    } })
  }

  console.log('· workspace datasets…')
  const storeWs: WorkspaceData = {    integrations: storeData.integrations, accountGroups: storeData.accountGroups,
    products: storeData.products, content: storeData.content, images: storeData.images,
    customers: storeData.customers, conversations: storeData.conversations,
    comments: storeData.comments, orders: storeData.orders, sequences: storeData.sequences,
    enrollments: storeData.enrollments, campaigns: storeData.campaigns, metrics: storeData.metrics,
    insights: storeData.insights, approvals: storeData.approvals, tasks: storeData.tasks,
    activities: storeData.activities, profile: storeData.businessProfile, aiConfig: storeData.aiConfig,
    warehouses: storeData.warehouses, variants: storeData.variants, inventory: storeData.inventory,
    media: storeData.media, mediaFolders: storeData.mediaFolders, notifications: storeData.notifications,
  }
  await seedWorkspaceData('ws-store', storeWs)
  await seedWorkspaceData('ws-fashion', fashionWorkspaceData())
  await seedWorkspaceData('ws-agency', agencyWorkspaceData())

  const counts = {
    users: await db.user.count(), workspaces: await db.workspace.count(),
    products: await db.product.count(), customers: await db.customer.count(),
    conversations: await db.conversation.count(), messages: await db.message.count(),
    orders: await db.order.count(), content: await db.contentItem.count(),
    campaigns: await db.adCampaign.count(), accounts: await db.socialAccount.count(),
    approvals: await db.approval.count(), activities: await db.aiActivity.count(),
  }
  console.log('✓ seed complete', counts)
}

main().catch(e => {
  console.error('SEED FAILED:', e?.message?.slice(0, 2000) ?? e)
  process.exit(1)
}).finally(() => db.$disconnect())
