'use client'

// ─── Sales CRM · pipeline kanban, customer 360, orders ───────────────────────

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { useSaas, scopeForAssignee } from '@/lib/aim/saas'
import { dateOf, fmtAed, nextBestAction, timeAgo } from '@/lib/aim/engine'
import { AiBanner, AvatarDot, PlatformBadge, PlatformIcon, StatCard, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { PIPELINE_STAGES, type CustomerTimelineKind, type OrderStatus } from '@/lib/aim/types'
import type { Customer, Order } from '@/lib/aim/types'

const TIMELINE_ICON: Record<CustomerTimelineKind, { icon: string; tint: string }> = {
  followed: { icon: '＋', tint: 'bg-sky-100 text-sky-700' },
  commented: { icon: '❝', tint: 'bg-fuchsia-100 text-fuchsia-700' },
  messaged: { icon: '✉', tint: 'bg-violet-100 text-violet-700' },
  inquiry: { icon: '?', tint: 'bg-amber-100 text-amber-700' },
  lead_added: { icon: '⬡', tint: 'bg-violet-100 text-violet-700' },
  follow_up: { icon: '↻', tint: 'bg-sky-100 text-sky-700' },
  order: { icon: '▤', tint: 'bg-emerald-100 text-emerald-700' },
  payment: { icon: '✓', tint: 'bg-emerald-100 text-emerald-700' },
  delivery: { icon: '➤', tint: 'bg-amber-100 text-amber-700' },
  review: { icon: '★', tint: 'bg-yellow-100 text-yellow-700' },
}

// ─── Customer 360 (shared detail dialog) ─────────────────────────────────────

export function Customer360Dialog({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  const store = useAim()
  const conversations = useAim(s => s.conversations)
  const orders = useAim(s => s.orders)
  const assigneeName = useSaas(s => s.assigneeName)
  if (!customer) return null
  const convs = conversations.filter(c => c.customerId === customer.id)
  const custOrders = orders.filter(o => o.customerId === customer.id)
  const totalSpent = customer.purchaseHistory.reduce((s, h) => s + h.amount, 0)
  const timeline = [...(customer.timeline ?? [])].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

  return (
    <Dialog open={!!customer} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <AvatarDot name={customer.name} color={customer.avatarColor} />
            <span>
              {customer.name}
              {customer.company && <span className="ml-2 text-xs font-medium text-muted-foreground">{customer.company}</span>}
            </span>
            <StatusBadge status={customer.stage} />
          </DialogTitle>
          <DialogDescription>Customer 360 — every touchpoint across social, WhatsApp, orders and AI follow-ups</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {/* contact + socials */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border p-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold">{customer.phone ?? 'no phone'} · {customer.email ?? 'no email'}</p>
              <p className="text-xs text-muted-foreground">{customer.location ?? '—'} · last active {timeAgo(customer.lastActive)}</p>
            </div>
            <div className="flex gap-1">{customer.socials.map(s => <PlatformBadge key={s.handle} platform={s.platform} />)}</div>
            {customer.assigneeId && (
              <Badge variant="outline" className="text-[10px]">Assigned to {assigneeName(customer.assigneeId)?.split(' ')[0] ?? 'member'}</Badge>
            )}
          </div>

          {/* AI next best action */}
          <div className="rounded-xl border border-violet-200 bg-violet-50 p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-violet-700">✦ AI next best action</p>
            <p className="mt-1 text-sm text-violet-950">{nextBestAction(customer)}</p>
          </div>

          {/* scores */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border p-3">
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Lead score</p>
              <p className="mt-1 text-xl font-bold">{customer.leadScore}</p>
              <Progress value={customer.leadScore} className="mt-1 h-1" />
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Intent</p>
              <p className="mt-1 text-xl font-bold capitalize">{customer.intent}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Total spent</p>
              <p className="mt-1 text-xl font-bold">{fmtAed(totalSpent)}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Orders</p>
              <p className="mt-1 text-xl font-bold">{custOrders.length}</p>
            </div>
          </div>

          {/* products viewed / discussed */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border p-3">
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">PRODUCTS VIEWED</p>
              <div className="flex flex-wrap gap-1">
                {(customer.productsViewed ?? []).map(pid => {
                  const p = store.products.find(x => x.id === pid)
                  return p ? <Badge key={pid} variant="secondary" className="text-[10px]">{p.motif} {p.name}</Badge> : null
                })}
                {(customer.productsViewed ?? []).length === 0 && <p className="text-xs text-muted-foreground">No page views tracked yet</p>}
              </div>
            </div>
            <div className="rounded-lg border p-3">
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">PRODUCTS DISCUSSED</p>
              <div className="flex flex-wrap gap-1">
                {customer.productsDiscussed.map(pid => {
                  const p = store.products.find(x => x.id === pid)
                  return p ? <Badge key={pid} variant="secondary" className="text-[10px]">{p.motif} {p.name}</Badge> : null
                })}
              </div>
            </div>
          </div>

          {/* orders */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">ORDERS</p>
            {custOrders.length === 0 && <p className="text-xs text-muted-foreground">No orders yet</p>}
            <div className="space-y-1">
              {custOrders.map(o => (
                <button key={o.id} onClick={() => { store.setView('orders'); onClose() }} className="flex w-full items-center gap-2 rounded-lg border p-2 text-left text-xs transition hover:bg-muted/50">
                  <span className="font-mono font-bold">{o.id}</span>
                  <span className="flex-1 truncate">{o.items.map(it => `${store.products.find(p => p.id === it.productId)?.name ?? 'Item'} ×${it.qty}`).join(' · ')}</span>
                  <span className="font-bold">{fmtAed(o.total)}</span>
                  <StatusBadge status={o.status} />
                </button>
              ))}
            </div>
          </div>

          {/* conversations */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">CONVERSATIONS</p>
            {convs.length === 0 && <p className="text-xs text-muted-foreground">No conversations yet</p>}
            <div className="space-y-1">
              {convs.map(c => (
                <button key={c.id} onClick={() => { store.selectConversation(c.id); store.setView('inbox'); onClose() }} className="flex w-full items-center gap-2 rounded-lg border p-2 text-left text-xs transition hover:bg-muted/50">
                  <PlatformIcon platform={c.channel} size="sm" />
                  <span className="flex-1 truncate">{c.messages[c.messages.length - 1]?.text}</span>
                  <StatusBadge status={c.status} />
                </button>
              ))}
            </div>
          </div>

          {/* tags & notes */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">TAGS &amp; NOTES</p>
            <div className="mb-1.5 flex flex-wrap gap-1">{customer.tags.map(t => <Badge key={t} className="bg-violet-100 text-[10px] text-violet-700">{t}</Badge>)}</div>
            <p className="rounded-lg bg-muted/60 p-2.5 text-xs leading-relaxed">{customer.notes}</p>
          </div>

          {/* activity timeline */}
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">ACTIVITY TIMELINE</p>
            <div className="relative space-y-3 pl-1">
              {timeline.map(ev => {
                const meta = TIMELINE_ICON[ev.kind] ?? TIMELINE_ICON.messaged
                return (
                  <div key={ev.id} className="flex items-start gap-2.5">
                    <span aria-hidden className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold', meta.tint)}>{meta.icon}</span>
                    <div className="min-w-0 flex-1 border-b border-dashed pb-2.5 last:border-0">
                      <p className="text-xs leading-snug">{ev.text}</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {ev.channel ?? 'direct'} · {new Date(ev.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                )
              })}
              {timeline.length === 0 && <p className="text-xs text-muted-foreground">Timeline builds as the customer interacts.</p>}
            </div>
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => { store.setView('followups'); onClose() }}>Create follow-up</Button>
          <Button variant="outline" onClick={() => { store.setView('inbox'); store.selectConversation(convs[0]?.id ?? null); onClose() }}>Message</Button>
          <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => { store.advanceStage(customer.id); store.addActivity({ kind: 'sales', text: `Advanced ${customer.name} along the pipeline`, view: 'leads' }) }}>✦ Move stage forward</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── Sales pipeline (kanban) ─────────────────────────────────────────────────

function LeadCard({ customer, onOpen }: { customer: Customer; onOpen: () => void }) {
  const assigneeName = useSaas(s => s.assigneeName)
  const products = useAim(s => s.products)
  const drag = (e: React.DragEvent) => {
    e.dataTransfer.setData('text/aim-lead', customer.id)
    e.dataTransfer.effectAllowed = 'move'
  }
  return (
    <button
      draggable onDragStart={drag} onClick={onOpen}
      className="w-full cursor-grab rounded-lg border bg-card p-2.5 text-left shadow-sm transition hover:border-violet-300 hover:bg-violet-50/40 active:cursor-grabbing"
    >
      <div className="flex items-center gap-2">
        <AvatarDot name={customer.name} color={customer.avatarColor} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold">{customer.name}{customer.company ? ` · ${customer.company}` : ''}</span>
          <span className="block text-[10px] text-muted-foreground">
            {customer.assigneeId ? `→ ${assigneeName(customer.assigneeId)?.split(' ')[0]}` : 'unassigned'} · {timeAgo(customer.lastActive)}
          </span>
        </span>
        <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold',
          customer.leadScore >= 75 ? 'bg-emerald-100 text-emerald-700' : customer.leadScore >= 50 ? 'bg-amber-100 text-amber-700' : 'bg-muted text-muted-foreground')}>
          {customer.leadScore}
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {customer.tags.slice(0, 2).map(t => <Badge key={t} variant="secondary" className="px-1 text-[9px]">{t}</Badge>)}
        {customer.productsDiscussed.slice(0, 1).map(pid => {
          const p = products.find(x => x.id === pid)
          return p ? <Badge key={pid} variant="secondary" className="px-1 text-[9px]">{p.motif} {p.name.split(' ')[0]}</Badge> : null
        })}
      </div>
      <p className="mt-1.5 line-clamp-2 text-[10px] leading-snug text-muted-foreground">✦ {nextBestAction(customer)}</p>
    </button>
  )
}

export function LeadsView() {
  const allCustomers = useAim(s => s.customers)
  const customers = scopeForAssignee(allCustomers)
  const setLeadStage = useAim(s => s.setLeadStage)
  const addActivity = useAim(s => s.addActivity)
  const [open, setOpen] = useState<Customer | null>(null)
  const [dragOver, setDragOver] = useState<string | null>(null)

  const metrics = useMemo(() => {
    const total = customers.length
    const qualified = customers.filter(c => ['qualified', 'interested', 'negotiating'].includes(c.stage)).length
    const won = customers.filter(c => c.stage === 'won')
    const pipelineValue = customers.filter(c => !['won', 'lost'].includes(c.stage)).reduce((s, c) => {
      const product = useAim.getState().products.find(p => p.id === c.productsDiscussed[0])
      return s + (product?.price ?? 0)
    }, 0)
    const wonRevenue = won.reduce((s, c) => s + c.purchaseHistory.reduce((x, h) => x + h.amount, 0), 0)
    return {
      total, qualified,
      conversion: total ? Math.round((won.length / total) * 100) : 0,
      pipelineValue, wonRevenue,
      highIntent: customers.filter(c => c.leadScore >= 75 && !['won', 'lost'].includes(c.stage)).length,
    }
  }, [customers])

  const onDropStage = (stage: string) => (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(null)
    const id = e.dataTransfer.getData('text/aim-lead')
    if (!id) return
    const c = useAim.getState().customers.find(x => x.id === id)
    if (c && c.stage !== stage) {
      setLeadStage(id, stage as Customer['stage'])
      addActivity({ kind: 'sales', text: `Moved ${c.name} to ${PIPELINE_STAGES.find(s => s.id === stage)?.label ?? stage} (drag & drop)`, view: 'leads' })
    }
  }

  return (
    <div className="space-y-5">
      <AiBanner
        icon="⬡"
        message={`${metrics.highIntent} open leads are high-intent (score ≥ 75). Drag cards between columns to move deals — the AI logs every stage change and keeps follow-ups aligned.`}
        action="Run follow-ups"
        onAction={() => useAim.getState().setView('followups')}
      />

      {/* pipeline metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Total leads" value={String(metrics.total)} sub="in your scope" />
        <StatCard label="Qualified" value={String(metrics.qualified)} sub="qualified + interested + negotiating" />
        <StatCard label="Conversion" value={`${metrics.conversion}%`} sub="won / total" />
        <StatCard label="Pipeline value" value={fmtAed(metrics.pipelineValue)} sub="open deals, product price" />
        <StatCard label="Won revenue" value={fmtAed(metrics.wonRevenue)} sub="lifetime, won leads" />
      </div>

      {/* kanban */}
      <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-4 xl:grid-cols-7">
        {PIPELINE_STAGES.map(stage => {
          const leads = customers.filter(c => c.stage === stage.id)
          const stageValue = leads.reduce((s, c) => {
            const product = useAim.getState().products.find(p => p.id === c.productsDiscussed[0])
            return s + (product?.price ?? 0)
          }, 0)
          return (
            <div
              key={stage.id}
              onDragOver={e => { e.preventDefault(); setDragOver(stage.id) }}
              onDragLeave={() => setDragOver(null)}
              onDrop={onDropStage(stage.id)}
              className={cn(
                'flex min-h-56 flex-col rounded-xl border bg-muted/30 p-2 transition',
                dragOver === stage.id && 'border-violet-400 bg-violet-50/70 ring-2 ring-violet-200'
              )}
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <p className="text-xs font-bold">{stage.label}</p>
                <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold shadow-sm">{leads.length}</span>
              </div>
              <p className="mb-2 px-1 text-[10px] font-medium text-muted-foreground">{fmtAed(stageValue)}</p>
              <div className="flex-1 space-y-2">
                {leads.map(c => <LeadCard key={c.id} customer={c} onOpen={() => setOpen(c)} />)}
                {leads.length === 0 && (
                  <p className="rounded-lg border border-dashed py-4 text-center text-[10px] text-muted-foreground">Drop a lead here</p>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <Customer360Dialog customer={open} onClose={() => setOpen(null)} />
    </div>
  )
}

// ─── Customers ───────────────────────────────────────────────────────────────

export function CustomersView() {
  const allCustomers = useAim(s => s.customers)
  const customers = scopeForAssignee(allCustomers)
  const [open, setOpen] = useState<Customer | null>(null)
  const [q, setQ] = useState('')
  const filtered = customers.filter(c => c.name.toLowerCase().includes(q.toLowerCase()) || c.tags.some(t => t.toLowerCase().includes(q.toLowerCase())))
  const buyers = customers.filter(c => c.purchaseHistory.length > 0).length
  return (
    <div className="space-y-6">
      <AiBanner icon="☰" message={`Your AI knows ${customers.length} customers personally — ${buyers} have purchased, and it uses ${new Set(customers.flatMap(c => c.tags)).size} behavioural tags (VIP, gift buyer, fragrance club…) to personalise every reply.`} action="View segments" onAction={() => useAim.getState().setView('analytics')} />
      <input
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder="Search customers or tags…"
        aria-label="Search customers"
        className="h-10 w-full rounded-lg border bg-card px-3 text-sm outline-none focus:border-violet-400 sm:w-80"
      />
      <div className="space-y-2">
        {filtered.map(c => {
          return (
            <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3.5 shadow-sm transition hover:shadow-md">
              <AvatarDot name={c.name} color={c.avatarColor} />
              <button onClick={() => setOpen(c)} className="min-w-0 flex-1 text-left">
                <p className="truncate text-sm font-bold hover:text-violet-700">{c.name}{c.company ? <span className="ml-1.5 text-xs font-medium text-muted-foreground">{c.company}</span> : null}</p>
                <p className="truncate text-xs text-muted-foreground">{c.location ?? '—'} · {c.source === 'direct' ? 'walk-in' : c.source} · last active {timeAgo(c.lastActive)}</p>
              </button>
              <div className="hidden flex-wrap gap-1 sm:flex">
                {c.productsDiscussed.slice(0, 2).map(pid => {
                  const p = useAim.getState().products.find(x => x.id === pid)
                  return p ? <Badge key={pid} variant="secondary" className="text-[10px]">{p.motif} {p.name.split(' ')[0]}</Badge> : null
                })}
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-14 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: `${c.leadScore}%` }} /></span>
                  <span className="text-xs font-bold">{c.leadScore}</span>
                </span>
                <StatusBadge status={c.stage} />
              </div>
              <Button size="sm" variant="outline" onClick={() => setOpen(c)}>Open 360</Button>
            </div>
          )
        })}
      </div>
      <Customer360Dialog customer={open} onClose={() => setOpen(null)} />
    </div>
  )
}

// ─── Orders (9 statuses) ─────────────────────────────────────────────────────

const ORDER_FLOW: Record<OrderStatus, OrderStatus[]> = {
  draft: ['pending', 'confirmed', 'cancelled'],
  pending: ['confirmed', 'paid', 'cancelled'],
  confirmed: ['paid', 'processing', 'cancelled'],
  paid: ['processing', 'refunded'],
  processing: ['shipped', 'refunded'],
  shipped: ['delivered', 'refunded'],
  delivered: ['refunded'],
  cancelled: [],
  refunded: [],
}

const ORDER_STATUSES: OrderStatus[] = ['draft', 'pending', 'confirmed', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']

export function OrdersView() {
  const orders = useAim(s => s.orders)
  const customers = useAim(s => s.customers)
  const products = useAim(s => s.products)
  const variants = useAim(s => s.variants)
  const updateOrderStatus = useAim(s => s.updateOrderStatus)
  const setView = useAim(s => s.setView)
  const [filter, setFilter] = useState('all')
  const [detail, setDetail] = useState<Order | null>(null)

  const filtered = orders.filter(o => filter === 'all' || o.status === filter)
  const revenue = orders.filter(o => !['cancelled', 'refunded', 'draft'].includes(o.status)).reduce((s, o) => s + o.total, 0)
  const counts = ORDER_STATUSES.reduce<Record<string, number>>((acc, s) => { acc[s] = orders.filter(o => o.status === s).length; return acc }, {})

  const cust = (o: Order) => customers.find(c => c.id === o.customerId)

  return (
    <div className="space-y-6">
      <AiBanner
        icon="▤"
        message={`${orders.filter(o => o.status === 'pending').length} orders await confirmation and ${orders.filter(o => ['processing', 'shipped']).length} are on their way. The AI creates orders from WhatsApp chats — payment steps are always simulated, never real.`}
        action="WhatsApp Sales"
        onAction={() => setView('whatsapp')}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Orders" value={String(orders.length)} sub="all statuses" />
        <StatCard label="Revenue" value={fmtAed(revenue)} sub="excl. cancelled/refunded" />
        <StatCard label="From WhatsApp" value={`${Math.round((orders.filter(o => o.channel === 'whatsapp').length / Math.max(1, orders.length)) * 100)}%`} sub="AI-assisted selling" />
        <StatCard label="Avg order value" value={fmtAed(revenue / Math.max(1, orders.filter(o => !['cancelled', 'refunded', 'draft'].includes(o.status)).length))} sub="paid & fulfilment states" />
      </div>

      {/* status pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setFilter('all')}
          className={cn('rounded-full border px-3 py-1.5 text-xs font-semibold transition',
            filter === 'all' ? 'border-violet-300 bg-violet-50 text-violet-800' : 'bg-card text-muted-foreground hover:bg-muted/60')}
        >
          All ({orders.length})
        </button>
        {ORDER_STATUSES.map(s => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={cn('rounded-full border px-3 py-1.5 text-xs font-semibold capitalize transition',
              filter === s ? 'border-violet-300 bg-violet-50 text-violet-800' : 'bg-card text-muted-foreground hover:bg-muted/60')}
          >
            {s} ({counts[s] ?? 0})
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {filtered.map(o => (
          <div key={o.id} className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3.5 shadow-sm">
            <span className="rounded-lg bg-muted px-2.5 py-1 font-mono text-xs font-bold">{o.id}</span>
            <button onClick={() => setDetail(o)} className="min-w-0 flex-1 text-left">
              <p className="truncate text-sm font-semibold hover:text-violet-700">{cust(o)?.name ?? 'Customer'}</p>
              <p className="truncate text-xs text-muted-foreground">
                {o.items.map(it => `${products.find(p => p.id === it.productId)?.name ?? 'Item'} ×${it.qty}`).join(' · ')} — {dateOf(o.date)} via {o.channel}
              </p>
            </button>
            <p className="text-sm font-bold text-emerald-700">{fmtAed(o.total)}</p>
            <StatusBadge status={o.status} />
            <div className="flex items-center gap-1.5">
              {(ORDER_FLOW[o.status] ?? []).slice(0, 1).map(next => (
                <Button key={next} size="sm" variant="outline" onClick={() => updateOrderStatus(o.id, next)}>Mark {next}</Button>
              ))}
              <Button size="sm" variant="ghost" onClick={() => setDetail(o)}>Details</Button>
            </div>
          </div>
        ))}
      </div>

      {/* order detail */}
      <Dialog open={!!detail} onOpenChange={v => !v && setDetail(null)}>
        <DialogContent className="max-w-md">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">Order {detail.id} <StatusBadge status={detail.status} /></DialogTitle>
                <DialogDescription>
                  {cust(detail)?.name} · {dateOf(detail.date)} · {detail.channel}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="mb-1.5 text-xs font-semibold uppercase text-muted-foreground">Items</p>
                  {detail.items.map((it, i) => {
                    const p = products.find(x => x.id === it.productId)
                    const v = variants.find(x => x.id === it.variantId)
                    return (
                      <div key={i} className="flex items-center justify-between py-0.5 text-xs">
                        <span>{p?.motif} {p?.name}{v ? ` · ${v.name}` : ''} ×{it.qty}</span>
                        <span className="font-semibold">{fmtAed(it.price * it.qty)}</span>
                      </div>
                    )
                  })}
                </div>
                <div className="rounded-lg border p-3 text-xs">
                  <div className="flex justify-between py-0.5"><span className="text-muted-foreground">Subtotal</span><span>{fmtAed(detail.subtotal)}</span></div>
                  {detail.discount > 0 && <div className="flex justify-between py-0.5"><span className="text-muted-foreground">Discount</span><span className="text-emerald-600">−{fmtAed(detail.discount)}</span></div>}
                  {detail.shipping > 0 && <div className="flex justify-between py-0.5"><span className="text-muted-foreground">Shipping</span><span>{fmtAed(detail.shipping)}</span></div>}
                  <div className="mt-1 flex justify-between border-t pt-1.5 font-bold"><span>Total</span><span>{fmtAed(detail.total)}</span></div>
                </div>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border p-2.5"><p className="font-semibold text-muted-foreground">Payment</p><p className="mt-0.5">{detail.paymentMethod ?? 'Not paid yet'}</p></div>
                  <div className="rounded-lg border p-2.5"><p className="font-semibold text-muted-foreground">Ship to</p><p className="mt-0.5">{detail.shippingAddress ?? '—'}</p></div>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="mb-1.5 text-xs font-semibold uppercase text-muted-foreground">Move to status</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(ORDER_FLOW[detail.status] ?? []).map(next => (
                      <Button key={next} size="sm" variant="outline" className="capitalize" onClick={() => { updateOrderStatus(detail.id, next); setDetail({ ...detail, status: next }) }}>{next}</Button>
                    ))}
                    {(ORDER_FLOW[detail.status] ?? []).length === 0 && <p className="text-xs text-muted-foreground">Terminal status — no further transitions.</p>}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => { setView('customers'); setDetail(null) }}>View customer</Button>
                <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => setDetail(null)}>Done</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
