'use client'

import React, { useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { dateOf, fmtNum, timeAgo } from '@/lib/aim/engine'
import { AiBanner, EngagementPill, PlatformIcon, SectionTitle, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { ContentDestination, ContentItem } from '@/lib/aim/types'
import { CORE_PLATFORMS } from '@/lib/aim/types'

// ─── Unified Social Media workspace ──────────────────────────────────────────
// Shows all six core platforms, the content calendar and — critically — the
// PER-DESTINATION publishing results: every connected account gets its own
// status, and unsupported platform features are shown as unavailable (never
// simulated as success). Data for the matrix comes from /api/social/capabilities.

interface CapabilityEntry {
  platform: string
  label: string
  accountTypes: string[]
  oauthScopes: string[]
  approvalRequirement: string
  oauthProtocol: string
  postFormats: Record<string, { supported: boolean; note?: string }>
  messaging: { supported: boolean; note?: string }
  comments: { read: { supported: boolean }; reply: { supported: boolean } }
  webhooks: { supported: { supported: boolean; note?: string }; signature: string; events: string[] }
  insights: { supported: boolean; note?: string }
  rateLimits: { summary: string }
  mediaRequirements: { images: string; videos: string }
  limitations: string[]
  docsUrl: string
  adapterImplemented: boolean
  deploymentMode: 'live' | 'sandbox'
}

function useCapabilities() {
  const [caps, setCaps] = useState<CapabilityEntry[] | null>(null)
  const [loading, setLoading] = useState(false)
  const load = React.useCallback(() => {
    setLoading(true)
    fetch('/api/social/capabilities', { credentials: 'include' })
      .then(r => r.json())
      .then(d => setCaps((d.platforms ?? []) as CapabilityEntry[]))
      .catch(() => setCaps([]))
      .finally(() => setLoading(false))
  }, [])
  return { caps, loading, load }
}

/** Per-destination result list — the honest cross-platform truth. */
function DestinationRows({ c, integrations }: { c: ContentItem; integrations: ReturnType<typeof useAim.getState>['integrations'] }) {
  const store = useAim()
  if (!c.destinations?.length) {
    if (c.status !== 'published' && c.status !== 'partial' && c.status !== 'failed') return null
    return (
      <div className="mt-2 rounded-lg border border-dashed p-2.5 text-xs text-muted-foreground">
        Published before per-destination tracking was enabled — legacy single-platform result ({c.platform}).
      </div>
    )
  }
  return (
    <div className="mt-2 space-y-1.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Per-destination results</p>
      {c.destinations.map(d => {
        const acc = integrations.find(i => i.id === d.accountId)
        return (
          <div key={d.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2">
            <PlatformIcon platform={d.platform} size="sm" />
            <span className="text-xs font-semibold">{acc?.accountName ?? d.platform}</span>
            <span className="text-[10px] text-muted-foreground">{acc?.handle}</span>
            <StatusBadge status={d.status} />
            <Badge variant={d.mode === 'live' ? 'default' : 'secondary'} className="text-[10px]" title={d.mode === 'live' ? 'Result from the live platform API' : 'Sandbox simulation — not a real post'}>
              {d.mode === 'live' ? 'live API' : 'sandbox sim'}
            </Badge>
            {d.providerPostId && <span className="hidden truncate text-[10px] text-muted-foreground sm:inline" title={d.providerPostId}>id: {d.providerPostId}</span>}
            {d.error && <span className="min-w-0 flex-1 truncate text-[10px] text-rose-600" title={d.error.message}>{d.error.message}</span>}
            <div className="ml-auto flex items-center gap-1.5">
              {d.status === 'failed' && (
                <Button size="sm" variant="outline" className="h-6 px-2 text-[10px]" onClick={() => store.retryDestination(d.id)}>
                  Retry
                </Button>
              )}
              {d.status === 'unsupported' && (
                <span className="text-[10px] font-medium text-muted-foreground" title={d.error?.message}>Unavailable via official API</span>
              )}
              {d.status === 'published' && d.permalink && (
                <span className="text-[10px] text-emerald-600">✓ delivered</span>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function PostRow({ c }: { c: ContentItem }) {
  const store = useAim()
  const [open, setOpen] = useState(false)
  const formatLabel = c.format.replace(/_/g, ' ')
  const dests = c.destinations ?? []
  return (
    <div className="rounded-lg border transition hover:bg-muted/40">
      <button onClick={() => setOpen(o => !o)} className="flex w-full items-center gap-3 p-3 text-left">
        <PlatformIcon platform={dests.length > 1 ? dests[0].platform : c.platform} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {c.title}
            {dests.length > 1 && <Badge variant="secondary" className="ml-2 text-[10px]">{dests.length} destinations</Badge>}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {formatLabel} · {c.status === 'scheduled' && c.scheduledAt ? `Scheduled ${dateOf(c.scheduledAt)}` : c.status === 'published' && c.publishedAt ? `Published ${dateOf(c.publishedAt)}` : c.status === 'partial' ? 'Partially published — retry failed destinations' : c.recommendedTime}
            {c.createdBy === 'ai' && ' · ✦ created by AI'}
          </p>
        </div>
        {c.engagement && (
          <div className="hidden items-center gap-3 sm:flex">
            <EngagementPill icon="♥" value={c.engagement.likes} />
            <EngagementPill icon="💬" value={c.engagement.comments} />
            <EngagementPill icon="⤴" value={c.engagement.shares} />
            <EngagementPill icon="◎" value={fmtNum(c.engagement.reach)} />
          </div>
        )}
        <StatusBadge status={c.status} />
      </button>
      {open && (
        <div className="border-t bg-muted/30 p-3">
          <p className="whitespace-pre-line text-sm text-zinc-700">{c.caption}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {c.hashtags.map(h => <Badge key={h} variant="secondary" className="text-[10px]">{h}</Badge>)}
          </div>
          <DestinationRows c={c} integrations={store.integrations} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => store.setView('studio')}>Open in Studio</Button>
            {c.status === 'draft' && (
              <>
                <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => store.scheduleContent(c.id, new Date(Date.now() + 864e5).toISOString())}>Schedule tomorrow</Button>
                <Button size="sm" variant="outline" onClick={() => { store.publishContent(c.id); store.addActivity({ kind: 'content', text: `Published "${c.title}" across destinations (manual publish)`, view: 'social' }) }}>Publish now</Button>
              </>
            )}
            {c.status === 'scheduled' && <Button size="sm" variant="outline" onClick={() => store.updateContent(c.id, { status: 'draft', scheduledAt: undefined })}>Move to drafts</Button>}
            {c.status === 'partial' && <Button size="sm" variant="outline" onClick={() => store.publishContent(c.id)}>Publish remaining destinations</Button>}
          </div>
        </div>
      )}
    </div>
  )
}

/** Platform capability matrix (from the official developer documentation). */
function CapabilityMatrix() {
  const { caps, loading, load } = useCapabilities()
  React.useEffect(load, [load])
  if (loading) return <Card><CardContent className="p-6 text-sm text-muted-foreground">Loading official capability matrix…</CardContent></Card>
  if (!caps?.length) return <Card><CardContent className="p-6 text-sm text-muted-foreground">Capability matrix unavailable — check /api/social/capabilities permissions.</CardContent></Card>
  return (
    <div className="space-y-4">
      {caps.map(cap => {
        const formats = Object.entries(cap.postFormats)
        return (
          <Card key={cap.platform}>
            <CardHeader className="flex-row items-center gap-3 pb-2">
              <PlatformIcon platform={cap.platform} />
              <div className="min-w-0 flex-1">
                <CardTitle className="text-base">{cap.label}</CardTitle>
                <p className="truncate text-xs text-muted-foreground">{cap.oauthProtocol}</p>
              </div>
              <Badge variant={cap.deploymentMode === 'live' ? 'default' : 'secondary'} className="text-[10px]">
                {cap.deploymentMode === 'live' ? 'live credentials' : 'sandbox mode'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {formats.map(([k, v]) => (
                  <div key={k} className={cn('rounded-lg border p-2 text-center', v.supported ? 'border-emerald-200 bg-emerald-50' : 'border-zinc-200 bg-zinc-50')} title={v.note}>
                    <p className="font-semibold capitalize">{k}</p>
                    <p className={cn('mt-0.5 text-[10px]', v.supported ? 'text-emerald-700' : 'text-zinc-500')}>{v.supported ? 'Supported' : 'Unavailable'}</p>
                  </div>
                ))}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <p><span className="font-semibold">Messaging:</span> {cap.messaging.supported ? 'Supported' : 'Unavailable'} {cap.messaging.note && <span className="text-muted-foreground">— {cap.messaging.note}</span>}</p>
                <p><span className="font-semibold">Comments:</span> read {cap.comments.read.supported ? '✓' : '✗'} · reply {cap.comments.reply.supported ? '✓' : '✗'}</p>
                <p><span className="font-semibold">Webhooks:</span> {cap.webhooks.supported.supported ? `Supported — ${cap.webhooks.signature}` : 'Unavailable via official API'}</p>
                <p><span className="font-semibold">Insights:</span> {cap.insights.supported ? 'Supported' : 'Unavailable'} {cap.insights.note && <span className="text-muted-foreground">— {cap.insights.note}</span>}</p>
                <p className="sm:col-span-2"><span className="font-semibold">Rate limits:</span> <span className="text-muted-foreground">{cap.rateLimits.summary}</span></p>
                <p className="sm:col-span-2"><span className="font-semibold">Approval requirement:</span> <span className="text-muted-foreground">{cap.approvalRequirement}</span></p>
              </div>
              <div>
                <p className="mb-1 font-semibold">Known limitations</p>
                <ul className="list-inside list-disc space-y-0.5 text-muted-foreground">
                  {cap.limitations.map((l, i) => <li key={i}>{l}</li>)}
                </ul>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span>Scopes: {cap.oauthScopes.join(', ')}</span>
                <a href={cap.docsUrl} target="_blank" rel="noreferrer" className="font-semibold text-violet-600 hover:underline">Official docs ↗</a>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

// Simple month calendar (current month) with post dots
function ContentCalendar() {
  const content = useAim(s => s.content)
  const setView = useAim(s => s.setView)
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  const first = new Date(year, month, 1)
  const startDow = (first.getDay() + 6) % 7 // Monday-first
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const byDay = new Map<number, ContentItem[]>()
  content.forEach(c => {
    const ref = c.scheduledAt ?? c.publishedAt
    if (!ref) return
    const dt = new Date(ref)
    if (dt.getMonth() === month && dt.getFullYear() === year) {
      const day = dt.getDate()
      byDay.set(day, [...(byDay.get(day) ?? []), c])
    }
  })

  const cells: (number | null)[] = [
    ...Array.from({ length: startDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Content calendar — {first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
            <span key={d} className="pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{d}</span>
          ))}
          {cells.map((day, i) => {
            const items = day ? byDay.get(day) ?? [] : []
            const isToday = day === now.getDate()
            return (
              <div key={i} className={cn(
                'min-h-16 rounded-lg border p-1.5 text-left align-top sm:min-h-20',
                isToday ? 'border-violet-400 bg-violet-50' : 'bg-card',
                !day && 'border-transparent bg-transparent'
              )}>
                {day && (
                  <>
                    <span className={cn('text-[10px] font-bold', isToday ? 'text-violet-700' : 'text-muted-foreground')}>{day}</span>
                    <div className="mt-1 space-y-1">
                      {items.slice(0, 2).map(c => (
                        <button key={c.id} onClick={() => setView('studio')} className="flex w-full items-center gap-1 rounded bg-muted/80 px-1 py-0.5 text-left hover:bg-violet-100" title={`${c.title} · ${c.status}`}>
                          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c.status === 'published' ? '#10b981' : c.status === 'scheduled' ? '#7c3aed' : c.status === 'failed' ? '#f43f5e' : c.status === 'partial' ? '#f59e0b' : '#a1a1aa' }} />
                          <span className="truncate text-[9px] font-medium leading-none">{c.title}</span>
                        </button>
                      ))}
                      {items.length > 2 && <span className="block px-1 text-[9px] text-muted-foreground">+{items.length - 2} more</span>}
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Published</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-violet-500" /> Scheduled</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-zinc-400" /> Draft</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-500" /> Partial</span>
          <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" /> Failed</span>
          <span className="ml-auto">Day · Time · Platform · Content · Status</span>
        </div>
      </CardContent>
    </Card>
  )
}

export function SocialView() {
  const store = useAim()
  const { integrations, content, comments, setView } = store
  const connected = integrations.filter(i => i.status === 'connected' || i.status === 'expiring')
  const [checking, setChecking] = useState(false)

  const scheduled = content.filter(c => c.status === 'scheduled')
  const published = content.filter(c => c.status === 'published' || c.status === 'partial')
  const drafts = content.filter(c => c.status === 'draft' || c.status === 'failed')
  const totalEngagement = published.reduce((s, c) => s + (c.engagement?.likes ?? 0) + (c.engagement?.comments ?? 0) + (c.engagement?.shares ?? 0) + (c.engagement?.saves ?? 0), 0)
  const totalReach = published.reduce((s, c) => s + (c.engagement?.reach ?? 0), 0)
  const pendingComments = comments.filter(c => c.status === 'pending').length

  const runHealthCheck = () => {
    setChecking(true)
    fetch('/api/social/accounts/health', { method: 'POST', credentials: 'include' })
      .then(r => r.json())
      .then(d => store.applyHealthReports((d.reports ?? []) as { accountId: string; state: 'healthy' | 'degraded' | 'invalid'; detail: string }[]))
      .catch(() => undefined)
      .finally(() => setChecking(false))
  }

  return (
    <div className="space-y-6">
      <AiBanner icon="◈" message={`Your AI created and scheduled ${scheduled.length} posts this week across ${connected.length} connected accounts, replied to ${comments.filter(c => c.status === 'replied').length} comments and flagged ${pendingComments} for your review.`} action="Review content" onAction={() => setView('studio')} />

      {/* Six core platforms + any legacy connections */}
      <div>
        <SectionTitle
          title="Connected accounts"
          sub="All six mandatory platforms — Snapchat publishing is unavailable via the official API and is never simulated"
          right={(
            <Button size="sm" variant="outline" onClick={runHealthCheck} disabled={checking}>
              {checking ? 'Checking…' : 'Check connection health'}
            </Button>
          )}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {integrations.map(i => (
            <button key={i.id} onClick={() => setView('integrations')} className={cn(
              'flex flex-col items-center gap-2 rounded-xl border bg-card p-4 text-center transition hover:shadow-md',
              i.status === 'connected' && 'border-emerald-200', i.status === 'expiring' && 'border-amber-300'
            )}>
              <PlatformIcon platform={i.platform} size="lg" />
              <div>
                <p className="text-xs font-bold">{PLATFORM_LABEL(i.platform)}</p>
                <p className="truncate text-[10px] text-muted-foreground">{i.handle}</p>
                <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1">
                  <StatusBadge status={i.status} />
                  {i.connectionMode === 'sandbox' && <span className="text-[9px] font-semibold text-amber-600" title="Sandbox adapter — simulated data flow">sandbox</span>}
                </div>
              </div>
              {i.followers > 0 && <p className="text-[10px] font-semibold text-muted-foreground">{fmtNum(i.followers)} followers</p>}
            </button>
          ))}
        </div>
      </div>

      {/* Engagement stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Total reach (published)</p><p className="mt-1 text-2xl font-bold">{fmtNum(totalReach)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Engagements</p><p className="mt-1 text-2xl font-bold">{fmtNum(totalEngagement)}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Scheduled posts</p><p className="mt-1 text-2xl font-bold text-violet-700">{scheduled.length}</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">AI reply rate</p><p className="mt-1 text-2xl font-bold text-emerald-600">94%</p></Card>
      </div>

      <Tabs defaultValue="scheduled">
        <TabsList>
          <TabsTrigger value="scheduled">Scheduled ({scheduled.length})</TabsTrigger>
          <TabsTrigger value="published">Published ({published.length})</TabsTrigger>
          <TabsTrigger value="drafts">Drafts ({drafts.length})</TabsTrigger>
          <TabsTrigger value="ai">AI activity</TabsTrigger>
          <TabsTrigger value="capabilities">Capability matrix</TabsTrigger>
        </TabsList>
        <TabsContent value="scheduled" className="mt-4 space-y-2.5">
          {scheduled.map(c => <PostRow key={c.id} c={c} />)}
          {scheduled.length === 0 && <p className="text-sm text-muted-foreground">Nothing scheduled — ask the AI in the Command Center.</p>}
        </TabsContent>
        <TabsContent value="published" className="mt-4 space-y-2.5">
          {published.map(c => <PostRow key={c.id} c={c} />)}
        </TabsContent>
        <TabsContent value="drafts" className="mt-4 space-y-2.5">
          {drafts.map(c => <PostRow key={c.id} c={c} />)}
        </TabsContent>
        <TabsContent value="ai" className="mt-4">
          <Card>
            <CardContent className="space-y-3 p-4">
              {store.activities.filter(a => a.kind === 'content' || a.kind === 'comment').slice(0, 6).map(a => (
                <div key={a.id} className="flex items-start gap-3 text-sm">
                  <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-100 text-xs font-bold text-violet-700">✦</span>
                  <span className="flex-1">{a.text}</span>
                  <span className="text-xs text-muted-foreground">{timeAgo(a.time)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="capabilities" className="mt-4">
          <p className="mb-3 text-sm text-muted-foreground">
            What each platform officially supports (from the official developer documentation). Unavailable features are shown as unavailable for connected accounts — never simulated.
          </p>
          <CapabilityMatrix />
        </TabsContent>
      </Tabs>

      <div>
        <SectionTitle title="Content calendar" sub="Day · Time · Platform · Content · Status — the AI picks optimal slots automatically" />
        <ContentCalendar />
      </div>
    </div>
  )
}

function PLATFORM_LABEL(p: string) {
  const map: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', tiktok: 'TikTok', snapchat: 'Snapchat', x: 'X', youtube: 'YouTube', linkedin: 'LinkedIn' }
  return map[p] ?? p
}

export { CORE_PLATFORMS }
