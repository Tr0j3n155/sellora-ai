'use client'

// ─── Analytics Center · 8 sections, filters, AI insights ─────────────────────

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { campaignKpis, fmtAed, fmtNum, stockCheckFor } from '@/lib/aim/engine'
import { AiBanner, StatCard, StatusBadge } from '../platform'
import { AccountSelector } from './accounts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis,
} from 'recharts'
import { cn } from '@/lib/utils'

const INSIGHT_TINT: Record<string, { badge: string; icon: string }> = {
  win: { badge: 'bg-emerald-100 text-emerald-700 border-emerald-200', icon: '↑' },
  risk: { badge: 'bg-rose-100 text-rose-700 border-rose-200', icon: '!' },
  opportunity: { badge: 'bg-amber-100 text-amber-700 border-amber-200', icon: '✦' },
  recommendation: { badge: 'bg-violet-100 text-violet-700 border-violet-200', icon: '✦' },
}

export function AnalyticsView() {
  const store = useAim()
  const { metrics, insights, customers, comments, conversations, campaigns, content, products, inventory, integrations, runCommand } = store
  const [range, setRange] = useState('7')
  const [section, setSection] = useState('overview')
  const [accountFilter, setAccountFilter] = useState<string[]>([])
  const [platformFilter, setPlatformFilter] = useState('all')
  const [productFilter, setProductFilter] = useState('all')
  const [campaignFilter, setCampaignFilter] = useState('all')

  const data = metrics.slice(-parseInt(range))
  const last = metrics[metrics.length - 1]
  const followersTotal = integrations
    .filter(i => (!accountFilter.length || accountFilter.includes(i.id)) && (platformFilter === 'all' || i.platform === platformFilter))
    .reduce((n, i) => n + i.followers, 0)
  const filteredCampaigns = campaigns.filter(c => campaignFilter === 'all' || c.id === campaignFilter)
  const activeCampaigns = filteredCampaigns.filter(c => c.status === 'active')
  const totalSpend = activeCampaigns.reduce((s, c) => s + c.spend, 0)
  const totalRevenue = activeCampaigns.reduce((s, c) => s + c.revenue, 0)
  const roas = totalSpend ? totalRevenue / totalSpend : 0
  const conversion = last.leads ? (last.orders / last.leads) * 100 : 0

  const chartData = data.map(m => ({ ...m, day: new Date(m.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }))

  const channelMix = [
    { name: 'WhatsApp', value: 42 },
    { name: 'Instagram', value: 31 },
    { name: 'Messenger', value: 15 },
    { name: 'Web chat', value: 12 },
  ]

  const publishedContent = content.filter(c => c.status === 'published')
  const topPosts = [...publishedContent].sort((a, b) => (b.engagement?.reach ?? 0) - (a.engagement?.reach ?? 0)).slice(0, 5)
  const lowStock = inventory.filter(r => r.available <= r.lowStockThreshold)

  const productRanking = useMemo(() => products.map(p => ({
    p,
    inquiries: comments.filter(c => c.text.toLowerCase().includes(p.name.split(' ')[0].toLowerCase())).length
      + customers.filter(c => c.productsDiscussed.includes(p.id)).length * 2,
    interested: customers.filter(c => c.productsDiscussed.includes(p.id) && (c.intent === 'high')).length,
    stock: stockCheckFor(p.id, null, inventory),
  })).sort((a, b) => b.inquiries - a.inquiries), [products, comments, customers, inventory])

  return (
    <div className="space-y-6">
      <AiBanner icon="▲" message={`Your AI analysed the last 14 days: Aurora attracts attention but Lumière converts 2.1× better — it recommends a promotional campaign on Aurora with an entry-angle offer. ${customers.filter(c => c.leadScore >= 75).length} leads are ready to buy now.`} action="Ask the AI to act" onAction={() => useAim.getState().setView('agent')} />

      <Tabs value={section} onValueChange={setSection}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="social">Social</TabsTrigger>
          <TabsTrigger value="content">Content</TabsTrigger>
          <TabsTrigger value="ads">Ads</TabsTrigger>
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="products">Products</TabsTrigger>
          <TabsTrigger value="inventory">Inventory</TabsTrigger>
        </TabsList>

        {/* global filters */}
        <CardContent className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Filters</span>
          <Select value={range} onValueChange={setRange}>
            <SelectTrigger className="h-8 w-[110px] bg-card" aria-label="Date range"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="7">Last 7 days</SelectItem><SelectItem value="14">Last 14 days</SelectItem></SelectContent>
          </Select>
          <Select value={platformFilter} onValueChange={setPlatformFilter}>
            <SelectTrigger className="h-8 w-[120px] bg-card" aria-label="Platform"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All platforms</SelectItem>{['instagram', 'facebook', 'whatsapp', 'tiktok', 'youtube', 'linkedin'].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={productFilter} onValueChange={setProductFilter}>
            <SelectTrigger className="h-8 w-[140px] bg-card" aria-label="Product"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All products</SelectItem>{products.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={campaignFilter} onValueChange={setCampaignFilter}>
            <SelectTrigger className="h-8 w-[150px] bg-card" aria-label="Campaign"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All campaigns</SelectItem>{campaigns.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Accounts</span>
          <AccountSelector selected={accountFilter} onChange={setAccountFilter} />
        </CardContent>

        {/* ── Overview ── */}
        <TabsContent value="overview" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <StatCard label="Followers" value={fmtNum(followersTotal)} delta="+2.1%" sub="all platforms" />
            <StatCard label="Reach" value={fmtNum(data.reduce((s, m) => s + m.reach, 0))} delta="+18%" />
            <StatCard label="Engagement" value={fmtNum(data.reduce((s, m) => s + m.engagement, 0))} delta="+11%" />
            <StatCard label="Leads" value={fmtNum(data.reduce((s, m) => s + m.leads, 0))} sub={`${customers.filter(c => c.leadScore >= 75).length} qualified now`} />
            <StatCard label="Revenue" value={fmtAed(data.reduce((s, m) => s + m.revenue, 0))} delta="+19%" />
            <StatCard label="ROAS" value={`${roas.toFixed(1)}×`} delta={roas >= 4 ? '+0.3' : '-0.1'} sub="blended" />
          </div>
          <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Revenue &amp; ad spend (AED)</CardTitle></CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7C3AED" stopOpacity={0.35} /><stop offset="100%" stopColor="#7C3AED" stopOpacity={0.02} /></linearGradient>
                      <linearGradient id="spend" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#F59E0B" stopOpacity={0.3} /><stop offset="100%" stopColor="#F59E0B" stopOpacity={0.02} /></linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                    <XAxis dataKey="day" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10 }} width={44} />
                    <RTooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#7C3AED" fill="url(#rev)" strokeWidth={2} />
                    <Area type="monotone" dataKey="adSpend" name="Ad spend" stroke="#F59E0B" fill="url(#spend)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Reach, engagement &amp; messages</CardTitle></CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                    <XAxis dataKey="day" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10 }} width={44} />
                    <RTooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="reach" name="Reach" stroke="#DB2777" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="engagement" name="Engagement" stroke="#7C3AED" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="messages" name="Messages" stroke="#0D9488" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ── Social ── */}
        <TabsContent value="social" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Followers" value={fmtNum(followersTotal)} delta="+2.1%" />
            <StatCard label="Comments" value={fmtNum(data.reduce((s, m) => s + m.comments, 0))} sub={`${comments.filter(c => c.status === 'pending').length} pending`} />
            <StatCard label="Messages" value={fmtNum(data.reduce((s, m) => s + m.messages, 0))} sub={`${conversations.reduce((n, c) => n + c.unread, 0)} unread`} />
            <StatCard label="Connected accounts" value={String(integrations.filter(i => i.status === 'connected' || i.status === 'expiring').length)} sub="multi-account" />
          </div>
          {/* Live platform insights — only present when a live OAuth account was actually pulled.
              Never fabricated in sandbox: if this block is empty, no platform has delivered real metrics yet. */}
          {(() => {
            const latestWithPlatform = [...data].reverse().find(m => m.platformMetrics && Object.keys(m.platformMetrics).length > 0)
            if (!latestWithPlatform?.platformMetrics) return null
            return (
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm">Live platform insights</CardTitle>
                    <span className="text-[10px] text-muted-foreground">pulled from official APIs · {latestWithPlatform.date}</span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  {Object.entries(latestWithPlatform.platformMetrics).map(([platform, m]) => (
                    <div key={platform} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-xs">
                      <span className="font-semibold capitalize">{platform}</span>
                      <span className="text-muted-foreground">
                        {typeof m.followers === 'number' ? `followers ${fmtNum(m.followers)} · ` : ''}
                        {typeof m.reach === 'number' ? `reach ${fmtNum(m.reach)} · ` : ''}
                        {typeof m.engagement === 'number' ? `engagement ${fmtNum(m.engagement)}` : ''}
                        <span className="ml-1 text-[10px]">{String((m as { pulledAt?: string }).pulledAt ? `· ${new Date(String((m as { pulledAt?: string }).pulledAt)).toLocaleTimeString()}` : '')}</span>
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )
          })()}
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Per-account performance</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {integrations.filter(i => i.status === 'connected' || i.status === 'expiring').filter(i => !accountFilter.length || accountFilter.includes(i.id)).map(i => (
                <div key={i.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-2.5 text-xs">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.avatarColor ?? '#7C3AED' }} />
                  <span className="font-bold">{i.handle}</span>
                  <span className="text-muted-foreground">{i.platform}</span>
                  <span className="ml-auto flex gap-4">
                    <span><b>{fmtNum(i.followers)}</b> followers</span>
                    <span><b>{i.contentPublished ?? 0}</b> posts</span>
                    <span><b>{i.leadsCount ?? 0}</b> leads</span>
                    <span><b className="text-emerald-700">{fmtAed(i.revenue ?? 0)}</b></span>
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Content ── */}
        <TabsContent value="content" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Published" value={String(publishedContent.length)} sub="all platforms" />
            <StatCard label="Scheduled" value={String(content.filter(c => c.status === 'scheduled').length)} />
            <StatCard label="Total reach" value={fmtNum(publishedContent.reduce((s, c) => s + (c.engagement?.reach ?? 0), 0))} />
            <StatCard label="Engagements" value={fmtNum(publishedContent.reduce((s, c) => s + (c.engagement?.likes ?? 0) + (c.engagement?.comments ?? 0) + (c.engagement?.shares ?? 0) + (c.engagement?.saves ?? 0), 0))} />
          </div>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Top posts by reach</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {topPosts.map(c => (
                <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-2.5 text-xs">
                  <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{c.title}</span>
                  <StatusBadge status={c.status} />
                  <span className="flex gap-3 text-muted-foreground">
                    <span>♥ {fmtNum(c.engagement?.likes ?? 0)}</span><span>💬 {fmtNum(c.engagement?.comments ?? 0)}</span><span>◎ {fmtNum(c.engagement?.reach ?? 0)}</span>
                  </span>
                </div>
              ))}
              {topPosts.length === 0 && <p className="text-sm text-muted-foreground">Nothing published in this workspace yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Ads ── */}
        <TabsContent value="ads" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
            <StatCard label="Spend" value={fmtAed(totalSpend)} />
            <StatCard label="Revenue" value={fmtAed(totalRevenue)} sub="attributed" />
            <StatCard label="ROAS" value={`${roas.toFixed(1)}×`} sub="target ≥ 4.0×" />
            <StatCard label="Purchases" value={fmtNum(activeCampaigns.reduce((s, c) => s + c.purchases, 0))} />
            <StatCard label="Leads" value={fmtNum(activeCampaigns.reduce((s, c) => s + c.leads, 0))} />
            <StatCard label="CTR" value={`${activeCampaigns.length ? (activeCampaigns.reduce((s, c) => s + campaignKpis(c).ctr, 0) / activeCampaigns.length).toFixed(2) : '0.00'}%`} />
          </div>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Campaign performance</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {filteredCampaigns.map(c => {
                const k = campaignKpis(c)
                return (
                  <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-2.5 text-xs">
                    <span className="min-w-0 flex-1 truncate font-bold">{c.name}</span>
                    <StatusBadge status={c.status} />
                    <span className="flex gap-3 text-muted-foreground">
                      <span>spend <b className="text-zinc-700">{fmtAed(c.spend)}</b></span>
                      <span>ROAS <b className="text-violet-700">{k.roas.toFixed(1)}×</b></span>
                      <span>CPA <b className="text-zinc-700">{fmtAed(k.cpa)}</b></span>
                    </span>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Sales ── */}
        <TabsContent value="sales" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Leads" value={fmtNum(data.reduce((s, m) => s + m.leads, 0))} delta="+14%" />
            <StatCard label="Qualified" value={fmtNum(data.reduce((s, m) => s + m.qualifiedLeads, 0))} />
            <StatCard label="Conversion rate" value={`${conversion.toFixed(1)}%`} delta="+0.4pt" />
            <StatCard label="Revenue" value={fmtAed(data.reduce((s, m) => s + m.revenue, 0))} delta="+19%" />
          </div>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Leads vs qualified leads</CardTitle></CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                  <XAxis dataKey="day" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 10 }} width={30} />
                  <RTooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="leads" name="Leads" fill="#C4B5FD" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="qualifiedLeads" name="Qualified" fill="#7C3AED" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Customers ── */}
        <TabsContent value="customers" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Total customers" value={String(customers.length)} />
            <StatCard label="High intent" value={String(customers.filter(c => c.intent === 'high').length)} />
            <StatCard label="Won" value={String(customers.filter(c => c.stage === 'won').length)} sub="pipeline" />
            <StatCard label="Avg lead score" value={String(Math.round(customers.reduce((s, c) => s + c.leadScore, 0) / Math.max(1, customers.length)))} />
          </div>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Where revenue conversations happen</CardTitle></CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={channelMix} layout="vertical" margin={{ top: 4, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 10 }} unit="%" domain={[0, 50]} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={80} />
                  <RTooltip contentStyle={{ fontSize: 12, borderRadius: 8 }} />
                  <Bar dataKey="value" name="Share of closed deals" fill="#7C3AED" radius={[0, 6, 6, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Products ── */}
        <TabsContent value="products" className="mt-4 space-y-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Product interest ranking (inquiries + high-intent leads)</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {productRanking.map(({ p, inquiries, interested, stock }) => (
                <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-2.5 text-xs">
                  <span className="text-base">{p.motif}</span>
                  <span className="min-w-0 flex-1 truncate font-bold">{p.name}</span>
                  <span className="flex gap-3 text-muted-foreground">
                    <span><b className="text-zinc-700">{inquiries}</b> inquiries</span>
                    <span><b className="text-violet-700">{interested}</b> high-intent</span>
                    <span><b className={stock.status === 'out' ? 'text-rose-600' : 'text-zinc-700'}>{stock.total}</b> in stock</span>
                  </span>
                </div>
              ))}
              {productRanking.length === 0 && <p className="text-sm text-muted-foreground">No products yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Inventory ── */}
        <TabsContent value="inventory" className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="SKUs tracked" value={String(inventory.length)} />
            <StatCard label="Units available" value={fmtNum(inventory.reduce((s, r) => s + r.available, 0))} />
            <StatCard label="Reserved" value={fmtNum(inventory.reduce((s, r) => s + r.reserved, 0))} />
            <StatCard label="Alerts" value={String(lowStock.length)} sub="low or out" />
          </div>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Stock alerts</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {lowStock.map(r => {
                const p = products.find(x => x.id === r.productId)
                return (
                  <div key={r.id} className="flex items-center gap-3 rounded-lg border p-2.5 text-xs">
                    <StatusBadge status={r.available === 0 ? 'out' : 'low'} />
                    <span className="font-mono">{r.sku}</span>
                    <span className="min-w-0 flex-1 truncate">{p?.name}</span>
                    <span><b>{r.available}</b> left · threshold {r.lowStockThreshold}</span>
                  </div>
                )
              })}
              {lowStock.length === 0 && <p className="text-sm text-emerald-700">All stock above thresholds — nothing at risk.</p>}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* AI insights (all sections) */}
      <div>
        <div className="mb-1 flex items-center gap-2">
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-500 text-sm font-bold text-white">✦</span>
          <h2 className="text-base font-bold">AI insights — observation · metric · recommended action</h2>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">Your AI employee reads the data, explains it in plain language, and proposes the next action. One tap turns an insight into a task.</p>
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          {insights.map(ins => {
            const tint = INSIGHT_TINT[ins.type]
            return (
              <Card key={ins.id} className={cn('border-l-4', ins.type === 'win' ? 'border-l-emerald-400' : ins.type === 'risk' ? 'border-l-rose-400' : 'border-l-violet-400')}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={tint.badge}>{tint.icon} {ins.type}</Badge>
                    <h3 className="text-sm font-bold">{ins.title}</h3>
                  </div>
                  <p className="text-sm leading-relaxed text-zinc-600">{ins.detail}</p>
                  <div className="rounded-lg border border-violet-200 bg-violet-50 p-2.5">
                    <p className="text-xs font-bold uppercase tracking-wide text-violet-700">Recommended action</p>
                    <p className="mt-0.5 text-sm text-violet-950">{ins.action}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => {
                    runCommand(ins.action)
                    store.setView('agent')
                  }}>✦ Turn into action</Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </div>
  )
}
