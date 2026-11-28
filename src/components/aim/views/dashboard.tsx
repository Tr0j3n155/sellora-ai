'use client'

import React from 'react'
import { useAim } from '@/lib/aim/store'
import { campaignKpis, fmtAed, fmtNum, timeAgo } from '@/lib/aim/engine'
import { AiBanner, AvatarDot, PlatformIcon, SectionTitle, StatCard, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { PIPELINE_STAGES } from '@/lib/aim/types'

const QUICK_COMMANDS = [
  'Create 5 posts for next week',
  'Promote the Aurora handbag',
  'Reply to everyone asking about the price',
  'Follow up with customers who didn\'t purchase',
  'Create an ad campaign',
  'Show me today\'s sales',
  'Which customers are ready to buy?',
  'Create a WhatsApp follow-up campaign',
]

const KIND_META: Record<string, { icon: string; label: string; tint: string }> = {
  content: { icon: '◐', label: 'Content', tint: 'bg-violet-100 text-violet-700' },
  inbox: { icon: '✉', label: 'Inbox', tint: 'bg-emerald-100 text-emerald-700' },
  sales: { icon: '⬡', label: 'Sales', tint: 'bg-amber-100 text-amber-700' },
  ads: { icon: '◎', label: 'Ads', tint: 'bg-rose-100 text-rose-700' },
  system: { icon: '⚙', label: 'System', tint: 'bg-zinc-100 text-zinc-600' },
  comment: { icon: '❝', label: 'Comments', tint: 'bg-fuchsia-100 text-fuchsia-700' },
  followup: { icon: '↻', label: 'Follow-up', tint: 'bg-sky-100 text-sky-700' },
}

export function DashboardView() {
  const store = useAim()
  const { setView, runCommand, products, conversations, customers, comments, content, campaigns, approvals, activities, tasks, orders, metrics, inventory, insights } = store

  const pendingApprovals = approvals.filter(a => a.status === 'pending')
  const unread = conversations.reduce((n, c) => n + c.unread, 0)
  const activeCampaigns = campaigns.filter(c => c.status === 'active')
  const totalSpend = activeCampaigns.reduce((s, c) => s + c.spend, 0)
  const totalRevenue = activeCampaigns.reduce((s, c) => s + c.revenue, 0)
  const roas = totalSpend ? totalRevenue / totalSpend : 0
  const paidOrders = orders.filter(o => !['cancelled', 'refunded', 'draft'].includes(o.status))
  const revenue7d = metrics.slice(-7).reduce((s, m) => s + m.revenue, 0)
  const answeredToday = conversations.filter(c => c.aiHandled).length
  const scheduledPosts = content.filter(c => c.status === 'scheduled').length
  const highIntent = customers.filter(c => c.leadScore >= 75).length
  const stockAlerts = inventory.filter(r => r.available <= r.lowStockThreshold)
  const conversions = metrics.slice(-7).reduce((s, m) => s + m.orders, 0)
  const wonCount = customers.filter(c => c.stage === 'won').length

  const handleCommand = (cmd: string) => {
    const parsed = runCommand(cmd)
    // the AI refused (missing permission) — never fabricate a completed task
    if (parsed.refused) {
      store.addActivity({ kind: 'system', text: `AI refused command "${cmd}" — ${parsed.refused}`, view: 'agent' })
      return
    }
    store.addActivity({ kind: 'system', text: `Command executed from dashboard: "${cmd}"`, view: 'agent' })
    if (!parsed.requiresApproval) {
      store.completeTask(useAim.getState().tasks[0]?.id ?? '', parsed.result)
    }
  }

  return (
    <div className="space-y-6">
      {/* AI greeting */}
      <div className="rounded-2xl border bg-gradient-to-r from-violet-600 via-fuchsia-600 to-violet-600 p-5 text-white shadow-lg shadow-violet-200 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-2xl backdrop-blur">✦</span>
            <div className="min-w-0">
              <h1 className="text-xl font-bold sm:text-2xl">Here&rsquo;s what your AI employee did today.</h1>
              <p className="mt-1 text-sm leading-relaxed text-violet-100">
                Scheduled {scheduledPosts} posts · answered {answeredToday} conversations · confirmed 1 order · flagged {highIntent} ready-to-buy leads · monitored {activeCampaigns.length} campaigns
              </p>
            </div>
          </div>
          <Button onClick={() => setView('agent')} className="shrink-0 self-start bg-white text-violet-700 hover:bg-violet-50 sm:self-center">Command Center →</Button>
        </div>
      </div>

      {/* Quick commands */}
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Tell your AI employee what to do</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {QUICK_COMMANDS.map(cmd => (
            <button
              key={cmd}
              onClick={() => handleCommand(cmd)}
              className="rounded-full border bg-muted/60 px-3.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700"
            >
              ✦ {cmd}
            </button>
          ))}
        </CardContent>
      </Card>

      {/* KPIs — full business summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Revenue (7d)" value={fmtAed(revenue7d)} delta="+22%" sub="vs previous week" onClick={() => setView('orders')} />
        <StatCard label="Orders" value={String(paidOrders.length)} delta="+18%" sub={`${orders.filter(o => o.status === 'pending').length} pending`} onClick={() => setView('orders')} />
        <StatCard label="Leads" value={fmtNum(metrics.slice(-7).reduce((s, m) => s + m.leads, 0))} delta="+14%" sub={`${highIntent} ready to buy`} onClick={() => setView('leads')} />
        <StatCard label="Conversions" value={fmtNum(conversions)} delta="+0.4pt" sub={`${wonCount} won all-time`} onClick={() => setView('analytics')} />
        <StatCard label="Messages" value={fmtNum(answeredToday)} delta="+9%" sub={`${unread} unread now`} onClick={() => setView('inbox')} />
        <StatCard label="Ad spend" value={fmtAed(totalSpend)} sub="active campaigns" onClick={() => setView('ads')} />
        <StatCard label="ROAS" value={`${roas.toFixed(1)}×`} delta={roas >= 4 ? '+0.4' : '-0.2'} sub="target ≥ 4.0×" onClick={() => setView('ads')} />
        <StatCard label="Inventory alerts" value={String(stockAlerts.length)} sub={stockAlerts.length ? 'low or out of stock' : 'all healthy'} onClick={() => setView('inventory')} />
      </div>

      <div className="grid gap-6 grid-cols-1 lg:grid-cols-3">
        {/* Activity feed */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">AI activity — today</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setView('agent')}>Full history →</Button>
            </div>
          </CardHeader>
          <CardContent className="max-h-96 space-y-3 overflow-y-auto pr-2">
            {activities.slice(0, 8).map(a => {
              const meta = KIND_META[a.kind] ?? KIND_META.system
              return (
                <button key={a.id} onClick={() => a.view && setView(a.view as never)} className="flex w-full items-start gap-3 rounded-lg p-2 text-left transition hover:bg-muted/60">
                  <span aria-hidden className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold', meta.tint)}>{meta.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm leading-snug">{a.text}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{meta.label} · {timeAgo(a.time)}</span>
                  </span>
                </button>
              )
            })}
          </CardContent>
        </Card>

        {/* Pending approvals */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Waiting for your approval</CardTitle>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700">{pendingApprovals.length}</span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingApprovals.slice(0, 4).map(a => (
              <div key={a.id} className="rounded-lg border p-3">
                <div className="flex items-center gap-2">
                  <StatusBadge status={a.type === 'launch_ads' ? 'pending' : a.type} label={a.type.replace(/_/g, ' ')} />
                  <span className="ml-auto text-[11px] text-muted-foreground">{timeAgo(a.createdAt)}</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold leading-snug">{a.action}</p>
                <Button size="sm" variant="outline" className="mt-2 w-full" onClick={() => setView('approvals')}>Review decision →</Button>
              </div>
            ))}
            {pendingApprovals.length === 0 && <p className="text-sm text-muted-foreground">Nothing pending — the AI is executing approved work.</p>}
          </CardContent>
        </Card>
      </div>

      {/* Pipeline · Content engine · AI insights */}
      <div className="grid gap-6 grid-cols-1 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Sales pipeline</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {PIPELINE_STAGES.map(stage => {
              const n = customers.filter(c => c.stage === stage.id).length
              const pct = Math.round((n / Math.max(1, customers.length)) * 100)
              return (
                <button key={stage.id} onClick={() => setView('leads')} className="w-full text-left">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>{stage.label}</span>
                    <span className="text-muted-foreground">{n}</span>
                  </div>
                  <Progress value={pct} className="mt-1 h-1.5" />
                </button>
              )
            })}
            <AiBanner icon="⬡" message={`Your AI identified ${highIntent} high-intent leads and queued WhatsApp follow-ups.`} action="View leads" onAction={() => setView('leads')} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Content engine</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {content.filter(c => c.status !== 'published').slice(0, 3).map(c => (
              <button key={c.id} onClick={() => setView('calendar')} className="flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition hover:bg-muted/60">
                <PlatformIcon platform={c.platform} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{c.title}</span>
                  <span className="block text-xs text-muted-foreground">{c.recommendedTime}</span>
                </span>
                <StatusBadge status={c.status} />
              </button>
            ))}
            <AiBanner icon="◈" message={`Your AI created and scheduled ${scheduledPosts} posts for this week — review them on the content calendar.`} action="Open calendar" onAction={() => setView('calendar')} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">AI insights — recommended actions</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {insights.slice(0, 3).map(ins => (
              <button key={ins.id} onClick={() => setView('analytics')} className="w-full rounded-lg border p-2.5 text-left transition hover:bg-muted/60">
                <p className="flex items-center gap-1.5 text-sm font-semibold"><span aria-hidden className="text-violet-600">✦</span> {ins.title}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{ins.action}</p>
              </button>
            ))}
            <AiBanner icon="✦" message="One tap on any insight turns it into an AI task with a plan and checkpoints." action="Open analytics" onAction={() => setView('analytics')} />
          </CardContent>
        </Card>
      </div>

      {/* Stock + campaign strip */}
      <div className="grid gap-6 grid-cols-1 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Stock alerts</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setView('inventory')}>Inventory Center →</Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {stockAlerts.slice(0, 4).map(r => (
              <div key={r.id} className="flex items-center gap-3 rounded-lg border p-2.5 text-xs">
                <StatusBadge status={r.available === 0 ? 'out' : 'low'} />
                <span className="font-mono font-bold">{r.sku}</span>
                <span className="ml-auto"><b>{r.available}</b> left · threshold {r.lowStockThreshold}</span>
              </div>
            ))}
            {stockAlerts.length === 0 && <p className="text-sm text-emerald-700">Every SKU is above its low-stock threshold 🎉</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Campaign performance</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setView('ads')}>Ads Manager →</Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {activeCampaigns.slice(0, 3).map(c => {
              const k = campaignKpis(c)
              return (
                <div key={c.id} className="rounded-lg border p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-semibold">{c.name}</p>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">Spend {fmtAed(c.spend)} · ROAS {k.roas.toFixed(1)}× · CPA {fmtAed(k.cpa)} · {fmtNum(c.purchases)} purchases</p>
                </div>
              )
            })}
            {activeCampaigns.length === 0 && <p className="text-sm text-muted-foreground">No active campaigns — ask the AI to draft one.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
