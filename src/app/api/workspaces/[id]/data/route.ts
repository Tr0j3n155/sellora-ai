import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, customRolesOf, fail } from '@/server/guard'
import {
  mapAccount, mapAccountGroup, mapProduct, mapWarehouse, mapVariant, mapInventory,
  mapContent, mapImage, mapCustomer, mapConversation, mapComment, mapOrder, mapSequence,
  mapEnrollment, mapCampaign, mapApproval, mapTask, mapActivity, mapInsight, mapMetricDay,
  mapNotification, mapMediaAsset, mapMediaFolder, mapProfile, mapAiConfig, mapWorkspace, mapMember,
  mapSubscription,
} from '@/server/serialize'

/**
 * GET /api/workspaces/[id]/data — the complete domain snapshot of one workspace.
 * Server-enforced: session → membership → workspace.view → assigned-only scoping.
 * This is what the client store hydrates from on boot and on workspace switch.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const g = await guard(req, 'workspace.view', id)
  if ('response' in g) return g.response
  const ctx = g.ctx
  const scoped = ctx.member.assignedOnly

  const [ws, accounts, accountGroups, products, warehouses, variants, inventory, content, images,
    customersRaw, conversationsRaw, comments, ordersRaw, sequences, enrollments, campaignsRaw,
    approvals, tasks, activities, insights, metricDays, notifications, media, mediaFolders,
    profile, aiConfig, members, roles, subscription] = await Promise.all([
    db.workspace.findUnique({ where: { id } }),
    db.socialAccount.findMany({ where: { workspaceId: id } }),
    db.accountGroup.findMany({ where: { workspaceId: id } }),
    db.product.findMany({ where: { workspaceId: id } }),
    db.warehouse.findMany({ where: { workspaceId: id } }),
    db.productVariant.findMany({ where: { workspaceId: id } }),
    db.inventoryRecord.findMany({ where: { workspaceId: id } }),
    db.contentItem.findMany({ where: { workspaceId: id, ...(scoped ? { assigneeId: ctx.user.id } : {}) }, orderBy: { createdAt: 'desc' }, include: { destinations: { include: { account: { select: { id: true, handle: true, accountName: true } } } } } }),
    db.generatedImage.findMany({ where: { workspaceId: id }, orderBy: { createdAt: 'desc' } }),
    db.customer.findMany({ where: { workspaceId: id, ...(scoped ? { assigneeId: ctx.user.id } : {}) }, include: { timeline: { orderBy: { at: 'asc' } } } }),
    db.conversation.findMany({ where: { workspaceId: id, ...(scoped ? { assigneeId: ctx.user.id } : {}) }, include: { messages: { orderBy: { time: 'asc' } } } }),
    db.commentItem.findMany({ where: { workspaceId: id } }),
    db.order.findMany({ where: { workspaceId: id }, include: { items: true }, orderBy: { date: 'desc' } }),
    db.followUpSequence.findMany({ where: { workspaceId: id } }),
    db.followUpEnrollment.findMany({ where: { workspaceId: id } }),
    db.adCampaign.findMany({ where: { workspaceId: id, ...(scoped ? { assigneeId: ctx.user.id } : {}) }, include: { adSets: true, creatives: true }, orderBy: { createdAt: 'desc' } }),
    db.approval.findMany({ where: { workspaceId: id }, orderBy: { createdAt: 'desc' }, take: 100 }),
    db.aiTask.findMany({ where: { workspaceId: id }, orderBy: { createdAt: 'desc' }, take: 50 }),
    db.aiActivity.findMany({ where: { workspaceId: id }, orderBy: { time: 'desc' }, take: 150 }),
    db.insight.findMany({ where: { workspaceId: id }, orderBy: { createdAt: 'desc' }, take: 30 }),
    db.metricDay.findMany({ where: { workspaceId: id }, orderBy: { date: 'asc' } }),
    db.notification.findMany({ where: { workspaceId: id }, orderBy: { at: 'desc' }, take: 60 }),
    db.mediaAsset.findMany({ where: { workspaceId: id }, orderBy: { createdAt: 'desc' } }),
    db.mediaFolder.findMany({ where: { workspaceId: id } }),
    db.businessProfile.findUnique({ where: { workspaceId: id } }),
    db.aiWorkspaceConfig.findUnique({ where: { workspaceId: id } }),
    db.membership.findMany({ where: { workspaceId: id } }),
    customRolesOf([id]),
    db.subscription.findUnique({ where: { workspaceId: id } }),
  ])

  if (!ws) return fail(404, 'not_found')

  // remember this workspace on the session so refreshes land back here
  await db.session.update({ where: { id: ctx.user.sessionId }, data: { activeWorkspaceId: id } }).catch(() => {})

  return NextResponse.json({
    workspace: mapWorkspace(ws, roles),
    member: members.find(m => m.userId === ctx.user.id) ? mapMember(members.find(m => m.userId === ctx.user.id)!) : null,
    subscription: subscription ? mapSubscription(subscription) : null,
    integrations: accounts.map(mapAccount),
    accountGroups: accountGroups.map(mapAccountGroup),
    products: products.map(mapProduct),
    warehouses: warehouses.map(mapWarehouse),
    variants: variants.map(mapVariant),
    inventory: inventory.map(mapInventory),
    content: content.map(mapContent),
    images: images.map(mapImage),
    customers: customersRaw.map(c => mapCustomer(c)),
    conversations: conversationsRaw.map(c => mapConversation(c)),
    comments: comments.map(mapComment),
    orders: ordersRaw.map(o => mapOrder(o)),
    sequences: sequences.map(mapSequence),
    enrollments: enrollments.map(mapEnrollment),
    campaigns: campaignsRaw.map(c => mapCampaign(c)),
    approvals: approvals.map(mapApproval),
    tasks: tasks.map(mapTask),
    activities: activities.map(mapActivity),
    insights: insights.map(mapInsight),
    metrics: metricDays.map(mapMetricDay),
    notifications: notifications.map(mapNotification),
    media: media.map(mapMediaAsset),
    mediaFolders: mediaFolders.map(mapMediaFolder),
    profile: profile ? mapProfile(profile) : null,
    aiConfig: aiConfig ? mapAiConfig(aiConfig) : null,
  })
}
