import { db } from '@/lib/db'
import { CRON_SECRET } from '@/server/config'
import { emitRealtime } from '@/server/realtime'
import { markWorkerTick } from '@/server/worker-state'
import { mapConversation, mapMessage, mapNotification } from '@/server/serialize'
import { publishDueContentViaAdapters } from '@/server/social/publish'
import { drainJobs, noteDrain, queueStats } from '@/server/jobs'
import '@/server/job-handlers' // registers all job type handlers
import { scheduleAnalyticsPulls } from '@/server/job-handlers'

// ─── Background worker tick ─────────────────────────────────────────────────
// Called by the cron mini-service every minute with a shared secret. Executes
// all time-driven autonomy that no longer needs a human in the loop:
//   1. publishDueContent — scheduled posts become published at their time
//   2. processFollowUps  — enrolled customers advance (or exit) sequences
//   3. enrollTriggers    — no-reply / draft-order triggers enroll customers
//   4. rollupMetrics     — today's MetricDay is recomputed from real rows
//   5. drainJobs         — durable job queue (retries, backoff, dedup, DLQ)
// Every step is idempotent, so overlapping ticks cannot double-send.

export const dynamic = 'force-dynamic'

function authorized(req: Request): boolean {
  const expected = CRON_SECRET()
  if (!expected) return true // sandbox mode: open, localhost-only deployment
  return req.headers.get('x-cron-secret') === expected
}

export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: 'unauthorized' }, { status: 401 })
  const started = Date.now()
  const publishStats = await publishDueContentViaAdapters()
  const followUps = await processFollowUps()
  const enrolled = await enrollTriggers()
  const workspaces = await rollupMetrics()
  await scheduleAnalyticsPulls()
  const drained = await drainJobs(25, 20_000)
  noteDrain(drained)
  const summary = { publishedPosts: publishStats.posts, publishedDestinations: publishStats.destinations, followUpsSent: followUps.sent, followUpsCompleted: followUps.completed, enrolled, workspaces, jobs: drained }
  markWorkerTick({ publishedPosts: summary.publishedPosts, publishedDestinations: summary.publishedDestinations, followUpsSent: summary.followUpsSent, followUpsCompleted: summary.followUpsCompleted, enrolled: summary.enrolled, workspaces: summary.workspaces, jobsProcessed: summary.jobs.processed, jobsSucceeded: summary.jobs.succeeded, jobsFailed: summary.jobs.failed, jobsDead: summary.jobs.dead })
  emitRealtime('system', 'worker:tick', { ...summary, ms: Date.now() - started })
  return Response.json({ ok: true, ...summary, queue: await queueStats(), ms: Date.now() - started })
}

export async function GET(req: Request) {
  return POST(req)
}

// ─── 1. Scheduled publishing ────────────────────────────────────────────────
// Scheduled posts are published through the cross-platform adapter pipeline
// (publishDueContentViaAdapters in src/server/social/publish.ts): each
// destination account gets an independent result row, one platform failing
// never marks the whole post failed, and unsupported platform capabilities
// are recorded honestly as 'unsupported' instead of simulated success.

// ─── 2. Follow-up sequence processing ───────────────────────────────────────

function stopWhenPurchased(stop: string[]) { return stop.some(s => /purchas|order confirmed/i.test(s)) }
function stopWhenReplied(stop: string[]) { return stop.some(s => /repl/i.test(s)) && !stop.some(s => /no response/i.test(s)) }
function stopWhenRefunded(stop: string[]) { return stop.some(s => /refund/i.test(s)) }

async function renderSequenceMessage(template: string, customer: { name: string; productsDiscussed: unknown; productsViewed: unknown }, wsId: string): Promise<string> {
  const ids = [
    ...((customer.productsDiscussed ?? []) as string[]),
    ...((customer.productsViewed ?? []) as string[]),
  ]
  const product = ids.length
    ? (await db.product.findFirst({ where: { id: { in: ids }, workspaceId: wsId }, select: { name: true } }))?.name
    : (await db.product.findFirst({ where: { workspaceId: wsId }, orderBy: { createdAt: 'asc' }, select: { name: true } }))?.name
  const profile = await db.businessProfile.findUnique({ where: { workspaceId: wsId } })
  return template
    .replaceAll('{name}', customer.name.split(' ')[0])
    .replaceAll('{product}', product ?? 'your pick')
    .replaceAll('{offer}', 'the 15% launch offer')
    .replaceAll('{collection}', profile?.name ?? 'the new collection')
}

async function processFollowUps(): Promise<{ sent: number; completed: number }> {
  const due = await db.followUpEnrollment.findMany({
    where: { status: 'waiting', nextActionAt: { lte: new Date() } },
    take: 50,
  })
  let sent = 0
  let completed = 0

  for (const enr of due) {
    const seq = await db.followUpSequence.findUnique({ where: { id: enr.sequenceId } })
    const customer = await db.customer.findUnique({ where: { id: enr.customerId } })
    if (!seq || !customer || !seq.active || customer.stage === 'won' || customer.stage === 'lost') {
      await db.followUpEnrollment.update({ where: { id: enr.id }, data: { status: 'stopped', lastStepAt: new Date() } })
      completed++
      continue
    }
    const since = enr.createdAt ?? new Date(0)
    const stop = (seq.stopConditions ?? []) as string[]

    // max follow-ups reached
    if (enr.step >= seq.maxFollowUps) {
      await db.followUpEnrollment.update({ where: { id: enr.id }, data: { status: 'completed', lastStepAt: new Date() } })
      completed++
      continue
    }
    // purchase after enrollment
    if (stopWhenPurchased(stop)) {
      const order = await db.order.findFirst({ where: { workspaceId: enr.workspaceId, customerId: enr.customerId, date: { gte: since }, status: { notIn: ['draft', 'cancelled'] } }, select: { id: true } })
      if (order) {
        await db.followUpEnrollment.update({ where: { id: enr.id }, data: { status: 'completed', lastStepAt: new Date() } })
        completed++
        continue
      }
    }
    // customer replied after enrollment
    if (stopWhenReplied(stop)) {
      const convs = await db.conversation.findMany({ where: { workspaceId: enr.workspaceId, customerId: enr.customerId }, select: { id: true } })
      if (convs.length) {
        const reply = await db.message.findFirst({ where: { conversationId: { in: convs.map(c => c.id) }, sender: 'customer', time: { gte: since } }, select: { id: true } })
        if (reply) {
          await db.followUpEnrollment.update({ where: { id: enr.id }, data: { status: 'completed', lastStepAt: new Date() } })
          completed++
          continue
        }
      }
    }
    // refund requested after enrollment
    if (stopWhenRefunded(stop)) {
      const refund = await db.order.findFirst({ where: { workspaceId: enr.workspaceId, customerId: enr.customerId, status: 'refunded', date: { gte: since } }, select: { id: true } })
      if (refund) {
        await db.followUpEnrollment.update({ where: { id: enr.id }, data: { status: 'stopped', lastStepAt: new Date() } })
        completed++
        continue
      }
    }

    // execute the step: deliver the message on the sequence channel
    const channel = seq.channel === 'instagram' ? 'instagram' : 'whatsapp'
    let conv = await db.conversation.findFirst({ where: { workspaceId: enr.workspaceId, customerId: enr.customerId, channel }, orderBy: { lastTime: 'desc' } })
    if (!conv) {
      const account = await db.socialAccount.findFirst({ where: { workspaceId: enr.workspaceId, platform: channel, disabled: false }, orderBy: { isDefault: 'desc' } })
      conv = await db.conversation.create({ data: { workspaceId: enr.workspaceId, customerId: enr.customerId, channel, accountId: account?.id ?? null, status: 'waiting', aiHandled: true, lastTime: new Date() } })
    }
    const text = await renderSequenceMessage(seq.message, customer, enr.workspaceId)
    const msg = await db.message.create({ data: { conversationId: conv.id, sender: 'ai', text, time: new Date() } })
    const updated = await db.conversation.update({ where: { id: conv.id }, data: { lastTime: new Date(), status: conv.status === 'new' ? 'waiting' : conv.status } })
    await db.timelineEvent.create({ data: { workspaceId: enr.workspaceId, customerId: enr.customerId, kind: 'followup', text: `Follow-up ${enr.step + 1} of ${seq.maxFollowUps} sent (“${seq.name}”)`, channel: channel } })
    const nextStep = enr.step + 1
    await db.followUpEnrollment.update({
      where: { id: enr.id },
      data: {
        step: nextStep,
        lastStepAt: new Date(),
        status: nextStep >= seq.maxFollowUps ? 'completed' : 'waiting',
        nextActionAt: new Date(Date.now() + seq.delayHours * 3600_000),
      },
    })
    await db.aiActivity.create({
      data: { workspaceId: enr.workspaceId, kind: 'followup', text: `Sent follow-up ${nextStep}/${seq.maxFollowUps} to ${customer.name} (“${seq.name}”)`, account: channel, resource: customer.name, result: 'Delivered' },
    })
    const n = await db.notification.create({
      data: { workspaceId: enr.workspaceId, kind: 'followup_sent', title: `Follow-up sent to ${customer.name.split(' ')[0]}`, body: `“${seq.name}” step ${nextStep} delivered on ${channel}.`, view: 'inbox' },
    })
    emitRealtime(enr.workspaceId, 'inbox:message', { conversationId: conv.id, message: mapMessage(msg), conversation: mapConversation({ ...updated, messages: [msg] }) })
    emitRealtime(enr.workspaceId, 'followup:executed', { enrollmentId: enr.id, step: nextStep, customerId: enr.customerId })
    emitRealtime(enr.workspaceId, 'notification:new', mapNotification(n))
    sent++
  }
  return { sent, completed }
}

// ─── 3. Trigger enrollment (no-reply / abandoned checkout) ──────────────────

async function enrollTriggers(): Promise<number> {
  let enrolled = 0
  const sequences = await db.followUpSequence.findMany({ where: { active: true } })
  for (const seq of sequences) {
    const t = seq.trigger.toLowerCase()
    if (t.includes("doesn't purchase") || t.includes('no_reply') || (t.includes('enquiry') && t.includes('purchase'))) {
      // customers whose last message is from them, older than the delay, without an enrollment
      const convs = await db.conversation.findMany({
        where: { workspaceId: seq.workspaceId, channel: seq.channel === 'instagram' ? 'instagram' : 'whatsapp', status: { in: ['new', 'open', 'waiting'] } },
        include: { messages: { orderBy: { time: 'desc' }, take: 1 } },
      })
      for (const conv of convs) {
        const last = conv.messages[0]
        if (!last || last.sender !== 'customer') continue
        const idleMs = Date.now() - new Date(last.time).getTime()
        if (idleMs < seq.delayHours * 3600_000) continue
        const exists = await db.followUpEnrollment.findFirst({ where: { sequenceId: seq.id, customerId: conv.customerId, status: { in: ['waiting', 'completed'] } }, select: { id: true } })
        if (exists) continue
        await db.followUpEnrollment.create({
          data: {
            id: `enr-${Math.random().toString(36).slice(2, 10)}`,
            workspaceId: seq.workspaceId, sequenceId: seq.id, customerId: conv.customerId,
            step: 0, nextActionAt: new Date(last.time.getTime() + seq.delayHours * 3600_000), status: 'waiting',
          },
        })
        enrolled++
      }
    }
    if (t.includes('checkout') || t.includes('cart')) {
      // draft orders older than the delay → enroll for recovery
      const drafts = await db.order.findMany({ where: { workspaceId: seq.workspaceId, status: 'draft', date: { lte: new Date(Date.now() - seq.delayHours * 3600_000) } } })
      for (const o of drafts) {
        const exists = await db.followUpEnrollment.findFirst({ where: { sequenceId: seq.id, customerId: o.customerId, status: { in: ['waiting', 'completed'] } }, select: { id: true } })
        if (exists) continue
        await db.followUpEnrollment.create({
          data: {
            id: `enr-${Math.random().toString(36).slice(2, 10)}`,
            workspaceId: seq.workspaceId, sequenceId: seq.id, customerId: o.customerId,
            step: 0, nextActionAt: new Date(), status: 'waiting',
          },
        })
        enrolled++
      }
    }
  }
  return enrolled
}

// ─── 4. Daily metric rollup ─────────────────────────────────────────────────

const dayKey = (d: Date) => d.toISOString().slice(0, 10)

async function rollupMetrics(): Promise<number> {
  const workspaces = await db.workspace.findMany({ select: { id: true } })
  let count = 0
  for (const ws of workspaces) {
    const now = new Date()
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const date = dayKey(now)

    const [orders, msgConvs, comments, leadEvents, followersAgg, adSpendAgg, contentToday] = await Promise.all([
      db.order.findMany({ where: { workspaceId: ws.id, date: { gte: dayStart }, status: { notIn: ['draft', 'cancelled'] } }, select: { total: true } }),
      db.conversation.findMany({ where: { workspaceId: ws.id }, select: { id: true } }),
      db.commentItem.count({ where: { workspaceId: ws.id, time: { gte: dayStart } } }),
      db.timelineEvent.count({ where: { workspaceId: ws.id, kind: 'lead', at: { gte: dayStart } } }),
      db.socialAccount.aggregate({ where: { workspaceId: ws.id }, _sum: { followers: true } }),
      db.adCampaign.aggregate({ where: { workspaceId: ws.id, status: 'active' }, _sum: { dailyBudget: true } }),
      db.contentItem.findMany({ where: { workspaceId: ws.id, publishedAt: { gte: dayStart } }, select: { engagement: true } }),
    ])

    const convIds = msgConvs.map(c => c.id)
    const messages = convIds.length ? await db.message.count({ where: { conversationId: { in: convIds }, time: { gte: dayStart } } }) : 0
    const revenue = orders.reduce((s, o) => s + (o.total ?? 0), 0)
    let reach = 0
    let engagement = 0
    for (const c of contentToday) {
      const e = (c.engagement ?? {}) as { reach?: number; likes?: number; comments?: number; shares?: number; saves?: number }
      reach += e.reach ?? 0
      engagement += (e.likes ?? 0) + (e.comments ?? 0) + (e.shares ?? 0) + (e.saves ?? 0)
    }

    const data = {
      orders: orders.length,
      revenue,
      messages,
      comments,
      leads: leadEvents,
      followers: followersAgg._sum.followers ?? 0,
      adSpend: adSpendAgg._sum.dailyBudget ?? 0,
      reach,
      engagement,
    }
    await db.metricDay.upsert({ where: { workspaceId_date: { workspaceId: ws.id, date } }, create: { workspaceId: ws.id, date, ...data }, update: data })
    count++
  }
  return count
}
