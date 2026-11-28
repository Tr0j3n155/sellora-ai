'use client'

import React, { useCallback, useEffect, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { fmtNum, timeAgo } from '@/lib/aim/engine'
import { AiBanner, PlatformIcon, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { SocialIntegration } from '@/lib/aim/types'

interface SystemConfig {
  integrations: { platform: string; label: string; envVars: string[]; mode: 'live' | 'sandbox' }[]
  payments: { platform: string; label: string; mode: 'live' | 'sandbox' }
  worker: { lastTick: string | null; lastSummary: Record<string, number> | null }
  realtime: { ok: boolean; lastError: string | null }
  webhookBase: string
}

/** Live deployment status: which integrations are real, worker heartbeat, webhook entry. */
function SystemStatusPanel() {
  const [config, setConfig] = useState<SystemConfig | null>(null)
  const [simulating, setSimulating] = useState(false)
  const { toast } = useToast()

  const load = useCallback(() => {
    fetch('/api/config').then(r => (r.ok ? r.json() : null)).then(setConfig).catch(() => setConfig(null))
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, 30_000)
    return () => clearInterval(t)
  }, [load])

  const simulate = async () => {
    setSimulating(true)
    try {
      const r = await fetch('/api/webhooks/simulate', { method: 'POST' })
      const body = await r.json()
      if (r.ok) {
        toast({ title: `Inbound ${String(body.event).replace('.', ' ')}`, description: `${body.platform} · “${String(body.text).slice(0, 70)}” — processed into your workspace.` })
      } else {
        toast({ title: 'Simulation failed', description: String(body.error ?? r.status), variant: 'destructive' })
      }
    } finally {
      setSimulating(false)
    }
  }

  if (!config) return null
  const liveCount = config.integrations.filter(i => i.mode === 'live').length
  const workerFresh = config.worker.lastTick && Date.now() - new Date(config.worker.lastTick).getTime() < 150_000

  return (
    <Card className="border-zinc-300">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm">System status</CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className={cn('gap-1.5 text-[10px]', workerFresh ? 'border-emerald-300 text-emerald-700' : 'border-amber-300 text-amber-700')}>
              <span className={cn('h-1.5 w-1.5 rounded-full', workerFresh ? 'bg-emerald-500' : 'bg-amber-500')} />
              worker {workerFresh ? 'live' : 'idle'}
            </Badge>
            <Badge variant="outline" className={cn('gap-1.5 text-[10px]', config.realtime.ok ? 'border-emerald-300 text-emerald-700' : 'border-zinc-300 text-zinc-500')}>
              <span className={cn('h-1.5 w-1.5 rounded-full', config.realtime.ok ? 'bg-emerald-500' : 'bg-zinc-400')} />
              realtime {config.realtime.ok ? 'connected' : 'offline'}
            </Badge>
            <Badge variant="outline" className="text-[10px]">{liveCount > 0 ? `${liveCount} live API${liveCount > 1 ? 's' : ''}` : 'sandbox mode'}</Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-1.5 text-xs text-muted-foreground sm:grid-cols-2">
          {config.integrations.map(i => (
            <div key={i.platform} className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
              <span className="min-w-0 truncate font-medium text-zinc-700">{i.label}</span>
              <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold', i.mode === 'live' ? 'bg-emerald-100 text-emerald-700' : 'bg-zinc-200 text-zinc-600')}>
                {i.mode === 'live' ? 'LIVE' : 'SANDBOX'}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5">
            <span className="min-w-0 truncate font-medium text-zinc-700">{config.payments.label}</span>
            <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold', config.payments.mode === 'live' ? 'bg-emerald-100 text-emerald-700' : 'bg-zinc-200 text-zinc-600')}>
              {config.payments.mode === 'live' ? 'LIVE' : 'SANDBOX'}
            </span>
          </div>
        </div>
        {config.worker.lastSummary && (
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Last worker tick{config.worker.lastTick ? ` ${timeAgo(config.worker.lastTick)}` : ''}:{' '}
            {Object.entries(config.worker.lastSummary).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${k.replace(/([A-Z])/g, ' $1').toLowerCase()}`).join(' · ') || 'nothing pending — all clean'}
          </p>
        )}
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Webhook receiver: <span className="font-mono text-[10px]">{config.webhookBase}/&lt;platform&gt;</span> — point platform callbacks here (HMAC-SHA256 via <span className="font-mono text-[10px]">x-sellora-signature</span>). Events land as real customers, conversations, comments and notifications.
        </p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={simulate} disabled={simulating}>
            {simulating ? 'Injecting…' : '⚡ Simulate inbound event'}
          </Button>
          <span className="text-[11px] text-muted-foreground">Injects a realistic platform event through the production ingest pipeline.</span>
        </div>
      </CardContent>
    </Card>
  )
}

const PLATFORM_INFO: Record<string, { name: string; blurb: string; capabilityNote?: string; publishable?: boolean }> = {
  instagram: { name: 'Instagram Business', blurb: 'Publish posts, reels & stories; read comments; reply to DMs; read insights.', capabilityNote: 'Requires an Instagram Business account linked to a Facebook Page. App review needed for publishing scopes. 25 API posts per 24 h.', publishable: true },
  facebook: { name: 'Facebook Page', blurb: 'Publish to your Page, read & reply to comments, handle Messenger conversations.', capabilityNote: 'Works on Facebook Pages (not personal profiles). App review for pages_manage_posts / pages_messaging.', publishable: true },
  whatsapp: { name: 'WhatsApp Business', blurb: 'Two-way sales chats, catalog sharing, template messages and webhooks via the Cloud API.', capabilityNote: 'Messaging platform — publishing does not exist here. Business verification + WABA required; templates need approval.', publishable: false },
  tiktok: { name: 'TikTok Business', blurb: 'Direct Post videos and photo carousels via the Content Posting API; webhook completion events.', capabilityNote: 'Unaudited apps can only post privately (SELF_ONLY) — an app audit is required for public posts. 6 init requests/min per token.', publishable: true },
  snapchat: { name: 'Snapchat', blurb: 'Identity connection via Snap Kit Login Kit.', capabilityNote: 'IMPORTANT: Snapchat provides NO official API for organic publishing, DMs or comments — publishing is unavailable for this platform and is never simulated.', publishable: false },
  x: { name: 'X (Twitter)', blurb: 'Post tweets with media, reply to mentions, send DMs (tier-gated) via API v2 + OAuth 2.0 PKCE.', capabilityNote: 'Free tier is write-limited (≈1,500 posts/month); DMs require Basic tier or higher; Account Activity webhooks are paid-tier only.', publishable: true },
  youtube: { name: 'YouTube Channel', blurb: 'Publish titles/descriptions, manage comments, read channel analytics.', scopes: ['youtube.upload', 'youtube.force-ssl', 'yt-analytics.readonly'] },
  linkedin: { name: 'LinkedIn Company Page', blurb: 'Publish posts as the company, read reactions and comments.', scopes: ['w_organization_social', 'r_organization_admin'] },
} as Record<string, { name: string; blurb: string; capabilityNote?: string; publishable?: boolean; scopes?: string[] }>

/** Starts the official OAuth connect flow (live) or creates an honest sandbox account. */
function useConnectFlow() {
  const store = useAim()
  const { toast } = useToast()
  return useCallback(async (platform: string, label: string, existingAccountId?: string) => {
    try {
      const r = await fetch(`/api/integrations/oauth/${platform}?redirect=${encodeURIComponent(window.location.origin)}`, { credentials: 'include' })
      const data = await r.json()
      if (r.ok && data.mode === 'live' && data.authorizeUrl) {
        window.location.href = String(data.authorizeUrl)
        return
      }
      // sandbox fallback — create an honestly-labelled sandbox account
      const sandboxNote = typeof data.capabilityNote === 'string' && data.capabilityNote ? ` Platform reality: ${data.capabilityNote}` : ''
      store.addSandboxAccount(platform, () => {
        store.addActivity({ kind: 'system', text: `Connected ${label} via sandbox adapter — live OAuth requires platform credentials on this deployment`, view: 'integrations' })
        toast({ title: `${label} connected (sandbox)`, description: `No ${label} credentials on this deployment, so the account uses the sandbox adapter with simulated data flow.${sandboxNote}` })
      })
    } catch {
      toast({ title: 'Connect failed', description: 'Could not start the connect flow — check your connection and try again.', variant: 'destructive' })
    }
  }, [store, toast])
}

const CORE_SIX = ['facebook', 'instagram', 'tiktok', 'snapchat', 'x', 'whatsapp']

// ─── Approval readiness tracker ──────────────────────────────────────────────
// Per-platform gates (app review scopes, business verification, developer
// tiers) tracked against the official capability matrix. Statuses are updated
// by the workspace — the API derives them from the capability matrix.

interface ApprovalRow { id: string; platform: string; item: string; kind: string; status: 'not_started' | 'submitted' | 'approved' | 'blocked'; notes?: string | null }

const APPROVAL_STATUS_STYLE: Record<ApprovalRow['status'], string> = {
  not_started: 'border-zinc-300 text-zinc-500',
  submitted: 'border-amber-300 text-amber-700',
  approved: 'border-emerald-300 text-emerald-700',
  blocked: 'border-red-300 text-red-700',
}

function ApprovalReadinessPanel() {
  const [rows, setRows] = useState<ApprovalRow[] | null>(null)
  const { toast } = useToast()

  const load = useCallback(() => {
    fetch('/api/social/approvals').then(r => (r.ok ? r.json() : null)).then(d => setRows(d?.approvals ?? null)).catch(() => setRows(null))
  }, [])

  useEffect(() => { load() }, [load])

  const update = async (row: ApprovalRow, status: ApprovalRow['status']) => {
    setRows(prev => prev?.map(r => (r.id === row.id ? { ...r, status } : r)) ?? prev)
    try {
      const r = await fetch('/api/social/approvals', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: row.id, status }) })
      if (!r.ok) throw new Error(String((await r.json()).error ?? r.status))
      toast({ title: `${row.platform} · ${row.item.slice(0, 40)}`, description: `Marked ${status.replace('_', ' ')}.` })
    } catch (e) {
      toast({ title: 'Update failed', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
      load()
    }
  }

  if (!rows) return null
  const byPlatform = new Map<string, ApprovalRow[]>()
  for (const r of rows) byPlatform.set(r.platform, [...(byPlatform.get(r.platform) ?? []), r])
  const approved = rows.filter(r => r.status === 'approved').length

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm">Approval readiness</CardTitle>
          <Badge variant="outline" className="text-[10px]">{approved}/{rows.length} approved · live API gates per platform</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {[...byPlatform.entries()].map(([platform, items]) => (
          <div key={platform} className="rounded-lg border border-zinc-200 p-3">
            <div className="flex items-center gap-2">
              <span className="scale-90 origin-left"><PlatformIcon platform={platform} size="sm" /></span>
              <p className="text-xs font-semibold">{PLATFORM_INFO[platform]?.name ?? platform}</p>
            </div>
            <div className="mt-2 space-y-1.5">
              {items.map(r => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground" title={r.item}>
                    <span className={cn('mr-1.5 inline-block rounded border px-1 text-[9px] uppercase', APPROVAL_STATUS_STYLE[r.status])}>{r.kind.replace('_', ' ')}</span>
                    {r.item}
                  </p>
                  <select
                    aria-label={`Approval status for ${r.item}`}
                    value={r.status}
                    onChange={e => update(r, e.target.value as ApprovalRow['status'])}
                    className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] capitalize"
                  >
                    <option value="not_started">not started</option>
                    <option value="submitted">submitted</option>
                    <option value="approved">approved</option>
                    <option value="blocked">blocked</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        ))}
        <p className="text-[10px] text-muted-foreground">A platform is production-ready only when every gate here is approved <em>and</em> real API operations were verified — sandbox tests never count as live verification.</p>
      </CardContent>
    </Card>
  )
}

export function IntegrationsView() {
  const store = useAim()
  const { integrations } = store
  const [configure, setConfigure] = useState<SocialIntegration | null>(null)
  const connectFlow = useConnectFlow()

  const connectedCount = integrations.filter(i => i.status === 'connected').length
  const missingCore = CORE_SIX.filter(p => !integrations.some(i => i.platform === p))

  return (
    <div className="space-y-6">
      <AiBanner icon="⧉" message={`${connectedCount} connected account${connectedCount === 1 ? '' : 's'} across ${new Set(integrations.filter(i => i.status === 'connected').map(i => i.platform)).size} of the 6 mandatory platforms. Your AI can only work where you connect — and it never simulates features a platform's official API does not support.`} action="AI works everywhere" onAction={() => store.setView('agent')} />

      {/* Connect missing core platforms */}
      {missingCore.length > 0 && (
        <Card className="border-dashed">
          <CardContent className="p-4">
            <p className="text-sm font-semibold">Add the remaining core platforms</p>
            <p className="mt-0.5 text-xs text-muted-foreground">All six platforms are mandatory product surfaces. Live OAuth redirects to the official consent screen; without deployment credentials the account connects through the sandbox adapter (clearly labelled).</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {missingCore.map(p => (
                <Button key={p} size="sm" variant="outline" onClick={() => connectFlow(p, PLATFORM_INFO[p]?.name ?? p)}>
                  <span aria-hidden className="mr-1.5 scale-90"><PlatformIcon platform={p} size="sm" /></span>
                  Connect {PLATFORM_INFO[p]?.name.split(' ')[0] ?? p}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <SystemStatusPanel />

      <ApprovalReadinessPanel />

      <div className="grid gap-4 md:grid-cols-2">
        {integrations.map(i => {
          const info = PLATFORM_INFO[i.platform]
          const connected = i.status === 'connected' || i.status === 'expiring'
          return (
            <Card key={i.id} className={cn('overflow-hidden', i.status === 'expiring' && 'border-amber-300')}>
              <CardHeader className="pb-2">
                <div className="flex items-center gap-3">
                  <PlatformIcon platform={i.platform} size="lg" />
                  <div className="min-w-0 flex-1">
                    <CardTitle className="truncate text-sm">{info.name}</CardTitle>
                    <p className="truncate text-xs text-muted-foreground">{i.accountName} · {i.handle}</p>
                  </div>
                  <StatusBadge status={i.status} />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-muted/60 p-2.5">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">Profile</p>
                    <p className="mt-0.5 flex items-center gap-1.5">
                      <span aria-hidden className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-[9px] font-bold text-white">LB</span>
                      {i.accountName}
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/60 p-2.5">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">Last sync</p>
                    <p className="mt-0.5">{i.lastSync === '—' ? 'never' : timeAgo(i.lastSync)}</p>
                  </div>
                  <div className="rounded-lg bg-muted/60 p-2.5">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">Followers</p>
                    <p className="mt-0.5">{i.followers ? fmtNum(i.followers) : '—'}</p>
                  </div>
                  <div className="rounded-lg bg-muted/60 p-2.5">
                    <p className="text-[10px] font-bold uppercase text-muted-foreground">Adapter</p>
                    <p className="mt-0.5 truncate font-mono text-[10px]">{i.adapter}</p>
                  </div>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Permissions</p>
                  {connected ? (
                    <div className="flex flex-wrap gap-1">
                      {i.permissions.map(p => <Badge key={p} variant="secondary" className="text-[10px]">{p}</Badge>)}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">No permissions granted yet</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {connected ? (
                    <>
                      <Button size="sm" variant="outline" onClick={() => store.syncIntegration(i.id)}>Sync now</Button>
                      <Button size="sm" variant="outline" onClick={() => setConfigure(i)}>Configure</Button>
                      <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => { store.disconnectIntegration(i.id); store.addActivity({ kind: 'system', text: `Disconnected ${info.name} — stored platform tokens were purged`, view: 'integrations' }) }}>Disconnect</Button>
                      <Button size="sm" variant="outline" className="text-violet-700" title={`Connect another ${info.name} account (multi-account supported)`} onClick={() => connectFlow(i.platform, info.name, i.id)}>+ Add another {info.name.split(' ')[0]} account</Button>
                    </>
                  ) : (
                    <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => connectFlow(i.platform, info.name, i.id)}>Connect {info.name.split(' ')[0]}</Button>
                  )}
                </div>
                {info.capabilityNote && (
                  <p className="rounded-lg bg-muted/60 p-2.5 text-[11px] leading-relaxed text-muted-foreground">Platform reality: {info.capabilityNote}</p>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <Dialog open={!!configure} onOpenChange={o => !o && setConfigure(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Configure {configure ? PLATFORM_INFO[configure.platform].name : ''}</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-muted-foreground">{configure ? PLATFORM_INFO[configure.platform].blurb : ''}</p>
            <div className="rounded-lg border p-3">
              <p className="text-xs font-bold uppercase text-muted-foreground">Granted scopes</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {configure?.permissions.map(p => <Badge key={p} variant="secondary" className="font-mono text-[10px]">{p}</Badge>)}
              </div>
            </div>
            <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-xs text-violet-900">
              ✦ <span className="font-bold">AI usage:</span> this channel is available to your AI employee for content creation, publishing, comment replies and inbox conversations — always inside your approval rules.
            </div>
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-inset ring-amber-200">Demo build: saving here updates the workspace state only. Real credentials will be requested by the platform OAuth flow when a live API key is connected.</p>
          </div>
          <DialogFooter><Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => setConfigure(null)}>Done</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
