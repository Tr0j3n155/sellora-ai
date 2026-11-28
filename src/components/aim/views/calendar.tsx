'use client'

// ─── Content Calendar · month / week / day / list + drag-drop + AI planner ───

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { useSaas } from '@/lib/aim/saas'
import { fmtNum, PLANNER_THEME_LABEL, generateWeeklyPlan } from '@/lib/aim/engine'
import { AiBanner, PlatformIcon, StatusBadge } from '../platform'
import { AccountSelector } from './accounts'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { ContentItem, PlannerDay } from '@/lib/aim/types'

type CalView = 'month' | 'week' | 'day' | 'list'

const STATUS_DOT: Record<string, string> = {
  published: '#10b981', scheduled: '#7c3aed', draft: '#a1a1aa', failed: '#f43f5e', archived: '#d4d4d8',
}

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}
function dayKey(d: Date) { return d.toISOString().slice(0, 10) }

function ContentChip({ c, onOpen }: { c: ContentItem; onOpen: (c: ContentItem) => void }) {
  const product = useAim(s => s.products.find(p => p.id === c.productId))
  const draggable = (e: React.DragEvent) => {
    e.dataTransfer.setData('text/aim-content', c.id)
    e.dataTransfer.effectAllowed = 'move'
  }
  return (
    <button
      draggable
      onDragStart={draggable}
      onClick={() => onOpen(c)}
      className="w-full cursor-grab rounded-md bg-muted/85 px-1.5 py-1 text-left transition hover:bg-violet-100 active:cursor-grabbing"
      title={`${c.title} · ${c.status}`}
    >
      <span className="flex items-center gap-1">
        <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: STATUS_DOT[c.status] ?? '#a1a1aa' }} />
        <span className="truncate text-[9px] font-semibold leading-none">{timeLabel(c.scheduledAt ?? c.publishedAt!)}</span>
        <span className="truncate text-[9px] leading-none text-muted-foreground">{product?.motif}</span>
      </span>
      <span className="mt-0.5 block truncate text-[9px] font-medium leading-tight">{c.title}</span>
    </button>
  )
}

function DropCell({ children, onDropItem, className }: {
  children: React.ReactNode
  onDropItem: (contentId: string) => void
  className?: string
}) {
  const [over, setOver] = useState(false)
  return (
    <div
      onDragOver={e => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        e.preventDefault(); setOver(false)
        const id = e.dataTransfer.getData('text/aim-content')
        if (id) onDropItem(id)
      }}
      className={cn('transition', over && 'ring-2 ring-inset ring-violet-400 bg-violet-50/60', className)}
    >
      {children}
    </div>
  )
}

export function CalendarView() {
  const store = useAim()
  const { content, products, campaigns } = store
  const can = useSaas(s => s.can)

  const [calView, setCalView] = useState<CalView>('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [accountFilter, setAccountFilter] = useState<string[]>([])
  const [platformFilter, setPlatformFilter] = useState<string>('all')
  const [campaignFilter, setCampaignFilter] = useState<string>('all')
  const [productFilter, setProductFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [openItem, setOpenItem] = useState<ContentItem | null>(null)
  const [plannerOpen, setPlannerOpen] = useState(false)
  const [plan, setPlan] = useState<PlannerDay[] | null>(null)
  const [planStatus, setPlanStatus] = useState<'idle' | 'thinking' | 'ready'>('idle')

  const filtered = useMemo(() => content.filter(c => {
    if (accountFilter.length && (!c.accountId || !accountFilter.includes(c.accountId))) return false
    if (platformFilter !== 'all' && c.platform !== platformFilter) return false
    if (campaignFilter !== 'all' && !campaigns.find(x => x.name.toLowerCase().includes(c.objective.toLowerCase().split(' ')[0].toLowerCase()))) return false
    if (productFilter !== 'all' && c.productId !== productFilter) return false
    if (statusFilter !== 'all' && c.status !== statusFilter) return false
    return true
  }), [content, accountFilter, platformFilter, campaignFilter, productFilter, statusFilter, campaigns])

  const withDate = filtered.filter(c => (c.status === 'scheduled' && c.scheduledAt) || (c.status === 'published' && c.publishedAt))
  const byDay = useMemo(() => {
    const map = new Map<string, ContentItem[]>()
    withDate.forEach(c => {
      const k = dayKey(new Date(c.scheduledAt ?? c.publishedAt!))
      map.set(k, [...(map.get(k) ?? []), c])
    })
    return map
  }, [withDate])

  const reschedule = (contentId: string, day: Date, hour?: number) => {
    const existing = content.find(c => c.id === contentId)
    const at = new Date(day)
    if (hour !== undefined) at.setHours(hour, 0, 0, 0)
    else if (existing?.scheduledAt) {
      const prev = new Date(existing.scheduledAt)
      at.setHours(prev.getHours(), prev.getMinutes(), 0, 0)
    } else at.setHours(19, 30, 0, 0)
    store.scheduleContent(contentId, at.toISOString())
    store.addActivity({ kind: 'content', text: `Rescheduled "${existing?.title ?? contentId}" to ${at.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`, view: 'calendar' })
  }

  // month grid (Monday first)
  const year = cursor.getFullYear(), month = cursor.getMonth()
  const first = new Date(year, month, 1)
  const startDow = (first.getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const monthCells: (Date | null)[] = [
    ...Array.from({ length: startDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ]
  while (monthCells.length % 7 !== 0) monthCells.push(null)

  // week strip (Mon–Sun of current cursor week)
  const weekStart = new Date(cursor)
  weekStart.setDate(cursor.getDate() - ((cursor.getDay() + 6) % 7))
  const weekDays = Array.from({ length: 7 }, (_, i) => { const dd = new Date(weekStart); dd.setDate(weekStart.getDate() + i); return dd })

  const dayItems = (k: string) => byDay.get(k) ?? []
  const todayK = dayKey(new Date())

  // AI planner
  const runPlanner = () => {
    setPlannerOpen(true); setPlanStatus('thinking'); setPlan(null)
    // real AI: the server drafts the week with the LLM (deterministic planner as fallback)
    fetch('/api/ai/weekly-plan', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: '{}' })
      .then(r => r.json())
      .then(d => { setPlan(d.plan?.days?.length ? d.plan.days : generateWeeklyPlan(products)); setPlanStatus('ready') })
      .catch(() => { setPlan(generateWeeklyPlan(products)); setPlanStatus('ready') })
  }
  const approvePlan = (scheduleAll: boolean) => {
    if (!plan) return
    const monday = new Date()
    const dow = (monday.getDay() + 6) % 7 // 0 = Monday
    const daysUntilNextMonday = dow === 0 ? 7 : 7 - dow
    monday.setDate(monday.getDate() + daysUntilNextMonday)
    if (scheduleAll && can('content.create')) {
      const items = plan.map((d, i) => {
        const p = products.find(x => x.id === d.productId) ?? products[0]
        const at = new Date(monday); at.setDate(monday.getDate() + i); at.setHours(parseInt(d.time), 0, 0, 0)
        return {
          id: `c-plan-${Date.now()}-${i}`, title: `${d.day}: ${PLANNER_THEME_LABEL[d.theme]}`, productId: p?.id,
          objective: PLANNER_THEME_LABEL[d.theme], platform: 'instagram' as const, format: d.format,
          audience: store.profile.targetAudience || 'Core audience', tone: store.profile.brandVoice || 'Elegant & warm',
          idea: d.note, caption: d.note, headline: PLANNER_THEME_LABEL[d.theme], cta: 'Link in bio →',
          hashtags: ['#plan'], recommendedTime: `${d.time} GST`, status: 'scheduled' as const, scheduledAt: at.toISOString(),
          createdAt: new Date().toISOString(), createdBy: 'ai' as const, accountId: 'int-ig',
        }
      })
      store.addContent(items)
      store.addActivity({ kind: 'content', text: `AI weekly plan approved — ${items.length} posts scheduled across next week`, view: 'calendar' })
      setPlannerOpen(false); setPlanStatus('idle'); setPlan(null)
    }
  }

  return (
    <div className="space-y-5">
      <AiBanner
        icon="◈"
        message={`${withDate.filter(c => c.status === 'scheduled').length} posts scheduled and ${withDate.filter(c => c.status === 'published').length} published this month. Drag any item to a new day to reschedule — the AI re-picks the optimal time slot.`}
        action="Ask AI for a week plan"
        onAction={runPlanner}
      />

      {/* toolbar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs value={calView} onValueChange={v => setCalView(v as CalView)}>
              <TabsList>
                <TabsTrigger value="month">Month</TabsTrigger>
                <TabsTrigger value="week">Week</TabsTrigger>
                <TabsTrigger value="day">Day</TabsTrigger>
                <TabsTrigger value="list">List</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" aria-label="Previous" onClick={() => {
                const dd = new Date(cursor)
                if (calView === 'month') dd.setMonth(dd.getMonth() - 1)
                else if (calView === 'week') dd.setDate(dd.getDate() - 7)
                else dd.setDate(dd.getDate() - 1)
                setCursor(dd)
              }}>‹</Button>
              <Button variant="outline" size="sm" onClick={() => setCursor(new Date())}>Today</Button>
              <Button variant="outline" size="icon" aria-label="Next" onClick={() => {
                const dd = new Date(cursor)
                if (calView === 'month') dd.setMonth(dd.getMonth() + 1)
                else if (calView === 'week') dd.setDate(dd.getDate() + 7)
                else dd.setDate(dd.getDate() + 1)
                setCursor(dd)
              }}>›</Button>
              <span className="ml-1 text-sm font-bold">
                {cursor.toLocaleDateString('en-GB', calView === 'day' ? { weekday: 'long', day: 'numeric', month: 'long' } : { month: 'long', year: 'numeric' })}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={platformFilter} onValueChange={setPlatformFilter}>
              <SelectTrigger className="h-8 w-[130px] bg-card" aria-label="Platform filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All platforms</SelectItem>
                {['instagram', 'facebook', 'whatsapp', 'tiktok', 'youtube', 'linkedin'].map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={productFilter} onValueChange={setProductFilter}>
              <SelectTrigger className="h-8 w-[150px] bg-card" aria-label="Product filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All products</SelectItem>
                {products.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={campaignFilter} onValueChange={setCampaignFilter}>
              <SelectTrigger className="h-8 w-[140px] bg-card" aria-label="Campaign filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All campaigns</SelectItem>
                {campaigns.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8 w-[120px] bg-card" aria-label="Status filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['all', 'draft', 'scheduled', 'published', 'failed', 'archived'].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
        <CardContent className="border-t pt-3">
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Accounts (click to filter · none selected = all)</p>
          <AccountSelector selected={accountFilter} onChange={setAccountFilter} />
        </CardContent>
      </Card>

      {/* month */}
      {calView === 'month' && (
        <Card>
          <CardContent className="p-3">
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(dd => (
                <span key={dd} className="pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{dd}</span>
              ))}
              {monthCells.map((day, i) => {
                if (!day) return <div key={i} />
                const k = dayKey(day)
                const items = dayItems(k)
                const isToday = k === todayK
                return (
                  <DropCell key={i} onDropItem={id => reschedule(id, day)} className={cn(
                    'min-h-24 rounded-lg border p-1.5 text-left align-top sm:min-h-28',
                    isToday ? 'border-violet-400 bg-violet-50/50' : 'bg-card'
                  )}>
                    <div className="flex items-center justify-between">
                      <span className={cn('text-[10px] font-bold', isToday ? 'text-violet-700' : 'text-muted-foreground')}>{day.getDate()}</span>
                      <span className="text-[8px] text-muted-foreground">{items.length || ''}</span>
                    </div>
                    <div className="mt-1 space-y-1">
                      {items.slice(0, 3).map(c => <ContentChip key={c.id} c={c} onOpen={setOpenItem} />)}
                      {items.length > 3 && <span className="block px-1 text-[9px] text-muted-foreground">+{items.length - 3} more</span>}
                    </div>
                  </DropCell>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* week */}
      {calView === 'week' && (
        <Card>
          <CardContent className="p-3">
            <div className="grid grid-cols-7 gap-1.5">
              {weekDays.map(day => {
                const k = dayKey(day)
                const items = dayItems(k)
                const isToday = k === todayK
                return (
                  <DropCell key={k} onDropItem={id => reschedule(id, day)} className={cn(
                    'min-h-48 rounded-lg border p-2', isToday ? 'border-violet-400 bg-violet-50/50' : 'bg-card'
                  )}>
                    <p className={cn('text-center text-[10px] font-bold uppercase', isToday ? 'text-violet-700' : 'text-muted-foreground')}>
                      {day.toLocaleDateString('en-GB', { weekday: 'short' })} {day.getDate()}
                    </p>
                    <div className="mt-1.5 space-y-1">
                      {items.map(c => <ContentChip key={c.id} c={c} onOpen={setOpenItem} />)}
                    </div>
                  </DropCell>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* day */}
      {calView === 'day' && (
        <Card>
          <CardContent className="p-3">
            {(() => {
              const k = dayKey(cursor)
              const items = dayItems(k)
              const hours = Array.from({ length: 16 }, (_, i) => i + 8) // 08:00 – 23:00
              return (
                <div className="space-y-1">
                  {hours.map(h => {
                    const cellItems = items.filter(c => new Date(c.scheduledAt ?? c.publishedAt!).getHours() === h)
                    return (
                      <DropCell key={h} onDropItem={id => reschedule(id, cursor, h)} className="flex items-start gap-3 rounded-lg border px-3 py-2">
                        <span className="w-12 shrink-0 pt-0.5 text-[11px] font-bold text-muted-foreground">{String(h).padStart(2, '0')}:00</span>
                        <div className="flex-1 space-y-1.5">
                          {cellItems.map(c => <ContentChip key={c.id} c={c} onOpen={setOpenItem} />)}
                        </div>
                      </DropCell>
                    )
                  })}
                  {items.filter(c => { const hh = new Date(c.scheduledAt ?? c.publishedAt!).getHours(); return hh < 8 || hh >= 24 }).map(c => (
                    <div key={c.id} className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">Outside business hours: {c.title}</div>
                  ))}
                </div>
              )
            })()}
          </CardContent>
        </Card>
      )}

      {/* list */}
      {calView === 'list' && (
        <Card>
          <CardContent className="space-y-2 p-3">
            {[...withDate].sort((a, b) => new Date(a.scheduledAt ?? a.publishedAt!).getTime() - new Date(b.scheduledAt ?? b.publishedAt!).getTime()).map(c => (
              <button key={c.id} onClick={() => setOpenItem(c)} className="flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition hover:bg-muted/50">
                <PlatformIcon platform={c.platform} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{c.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(c.scheduledAt ?? c.publishedAt!).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <StatusBadge status={c.status} />
              </button>
            ))}
            {withDate.length === 0 && (
              <div className="rounded-xl border border-dashed p-8 text-center">
                <p className="text-sm font-semibold">Nothing on the calendar for these filters</p>
                <p className="mt-1 text-xs text-muted-foreground">Ask the AI to plan a week, or create content in the Studio.</p>
                <Button size="sm" className="mt-3 bg-violet-600 text-white hover:bg-violet-700" onClick={runPlanner}>✦ Generate a week plan</Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
        {['published', 'scheduled', 'draft', 'failed', 'archived'].map(s => (
          <span key={s} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: STATUS_DOT[s] }} /> {s}</span>
        ))}
        <span className="ml-auto">Drag & drop to reschedule</span>
      </div>

      {/* content detail dialog */}
      <Dialog open={!!openItem} onOpenChange={v => !v && setOpenItem(null)}>
        <DialogContent className="max-w-md">
          {openItem && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2"><PlatformIcon platform={openItem.platform} size="sm" /> {openItem.title}</DialogTitle>
                <DialogDescription>
                  {openItem.status === 'scheduled' ? `Scheduled ${new Date(openItem.scheduledAt!).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` :
                    openItem.status === 'published' ? `Published ${new Date(openItem.publishedAt!).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` :
                      openItem.status}
                </DialogDescription>
              </DialogHeader>
              <p className="whitespace-pre-line rounded-lg bg-muted/50 p-3 text-sm">{openItem.caption}</p>
              <div className="flex flex-wrap gap-1">{openItem.hashtags.map(h => <Badge key={h} variant="secondary" className="text-[10px]">{h}</Badge>)}</div>
              <DialogFooter className="flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => { store.updateContent(openItem.id, { status: 'archived' }); setOpenItem(null) }}>Archive</Button>
                {openItem.status === 'scheduled' && (
                  <Button variant="outline" size="sm" onClick={() => { store.updateContent(openItem.id, { status: 'draft', scheduledAt: undefined }); setOpenItem(null) }}>Move to drafts</Button>
                )}
                {openItem.status === 'draft' && (
                  <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-700"
                    onClick={() => { const t = new Date(); t.setDate(t.getDate() + 1); t.setHours(19, 30, 0, 0); store.scheduleContent(openItem.id, t.toISOString()); setOpenItem(null) }}>
                    Schedule tomorrow 19:30
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => { setOpenItem(null); store.setView('studio') }}>Open in Studio →</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* AI weekly plan dialog */}
      <Dialog open={plannerOpen} onOpenChange={v => { if (!v) { setPlannerOpen(false); setPlanStatus('idle') } }}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>✦ AI content plan — next week</DialogTitle>
            <DialogDescription>Monday → Sunday, mixing education, showcase, problem/solution, promotion and brand story — the rhythm high-performing accounts follow.</DialogDescription>
          </DialogHeader>
          {planStatus === 'thinking' && (
            <div className="space-y-2 py-4">
              {['Analysing your products & best posting windows…', 'Balancing education, showcase and promo themes…', 'Matching formats to your audience…'].map((s, i) => (
                <p key={s} className="flex items-center gap-2 text-sm text-muted-foreground" style={{ animationDelay: `${i * 150}ms` }}>
                  <span aria-hidden className="inline-block h-2 w-2 animate-pulse rounded-full bg-violet-500" /> {s}
                </p>
              ))}
            </div>
          )}
          {plan && (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {plan.map((d, i) => (
                <div key={d.day} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{d.day} <span className="ml-1 font-medium text-violet-700">· {PLANNER_THEME_LABEL[d.theme]}</span></p>
                    <Badge variant="outline" className="text-[10px]">{d.format.replace('instagram_', 'IG ').replace('_', ' ')} · {d.time}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{d.note}</p>
                  <Input
                    className="mt-2 h-8 text-xs"
                    value={d.note}
                    onChange={e => setPlan(prev => prev ? prev.map((x, xi) => xi === i ? { ...x, note: e.target.value } : x) : prev)}
                    aria-label={`Edit ${d.day} plan note`}
                  />
                </div>
              ))}
            </div>
          )}
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={runPlanner}>
              ↻ Regenerate
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPlannerOpen(false)}>Close</Button>
            <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-700" disabled={!can('content.create')} onClick={() => approvePlan(true)}>
              ✓ Approve & schedule all 7 days
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
