'use client'

// ─── Social Accounts · multi-account management page ─────────────────────────

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { useSaas } from '@/lib/aim/saas'
import { fmtAed, fmtNum, timeAgo } from '@/lib/aim/engine'
import { AiBanner, PlatformIcon, StatCard, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type { SocialIntegration } from '@/lib/aim/types'

function AccountAvatar({ account, size = 'md' }: { account: SocialIntegration; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'sm' ? 'h-8 w-8 text-[11px]' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-10 w-10 text-xs'
  return (
    <span
      aria-hidden
      className={cn('flex shrink-0 items-center justify-center rounded-xl font-bold text-white shadow-inner ring-1 ring-black/10', sz)}
      style={{ background: account.avatarColor ?? '#7C3AED' }}
    >
      {account.accountName.replace(/[^A-Za-z0-9 ]/g, '').split(' ').map(w => w[0]).slice(0, 2).join('')}
    </span>
  )
}

/** Shared multi-account selector: one / several / all accounts. */
export function AccountSelector({ selected, onChange, className, platforms }: {
  selected: string[]            // [] = all accounts
  onChange: (ids: string[]) => void
  className?: string
  platforms?: string[]
}) {
  const integrations = useAim(s => s.integrations)
  const accounts = integrations.filter(i =>
    (i.status === 'connected' || i.status === 'expiring') && !i.disabled && (!platforms || platforms.includes(i.platform)))
  const allSelected = selected.length === 0 || selected.length === accounts.length

  const toggle = (id: string) => {
    if (selected.includes(id)) onChange(selected.filter(x => x !== id))
    else onChange([...selected, id])
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Select
        value={allSelected ? 'all' : selected.length === 1 ? selected[0] : 'custom'}
        onValueChange={v => {
          if (v === 'all') onChange([])
          else onChange([v])
        }}
      >
        <SelectTrigger className="h-9 w-[220px] bg-card" aria-label="Account selector">
          <SelectValue placeholder="All accounts" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All accounts ({accounts.length})</SelectItem>
          <SelectItem value="custom" disabled={selected.length < 2}>Custom selection ({selected.length})</SelectItem>
          {accounts.map(a => (
            <SelectItem key={a.id} value={a.id}>
              {a.platform === 'whatsapp' ? `${a.accountName} · ${a.handle}` : `${a.handle}`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex flex-wrap gap-1.5">
        {accounts.map(a => {
          const active = allSelected || selected.includes(a.id)
          return (
            <button
              key={a.id}
              onClick={() => toggle(a.id)}
              title={`${a.accountName} (${a.handle})`}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium transition',
                active ? 'border-violet-300 bg-violet-50 text-violet-800' : 'border-border bg-card text-muted-foreground opacity-70 hover:opacity-100'
              )}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: a.avatarColor ?? '#7C3AED' }} />
              {a.handle}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function AccountsView() {
  const store = useAim()
  const { integrations, accountGroups, conversations, content, setView } = store
  const can = useSaas(s => s.can)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const [groupFilter, setGroupFilter] = useState<string>('all')

  const connected = integrations.filter(i => i.status === 'connected' || i.status === 'expiring')
  const totals = {
    followers: integrations.reduce((s, i) => s + i.followers, 0),
    published: integrations.reduce((s, i) => s + (i.contentPublished ?? 0), 0),
    messages: integrations.reduce((s, i) => s + (i.messagesCount ?? 0), 0),
    revenue: integrations.reduce((s, i) => s + (i.revenue ?? 0), 0),
  }

  const filtered = integrations.filter(i => groupFilter === 'all' || i.groupId === groupFilter)
  const detail = integrations.find(i => i.id === detailId)
  const removeTarget = integrations.find(i => i.id === confirmRemove)

  // per-account analytics (view action) — derived from the workspace's own data
  const accountStats = (id: string) => ({
    conversations: conversations.filter(c => c.accountId === id).length,
    content: content.filter(c => c.accountId === id).length,
  })

  return (
    <div className="space-y-6">
      <AiBanner
        icon="◈"
        message={`${connected.length} connected accounts across ${new Set(connected.map(i => i.platform)).size} platforms. Your AI can publish, reply and analyse on every one of them — set a default per platform so commands know where to go.`}
        action="Connect another"
        onAction={() => setView('integrations')}
      />

      {/* totals */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total followers" value={fmtNum(totals.followers)} sub="across all accounts" />
        <StatCard label="Content published" value={fmtNum(totals.published)} sub="lifetime, all accounts" />
        <StatCard label="Messages handled" value={fmtNum(totals.messages)} sub="DMs + WhatsApp" />
        <StatCard label="Attributed revenue" value={fmtAed(totals.revenue)} sub="conversations → orders" />
      </div>

      {/* group filter */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setGroupFilter('all')}
          className={cn('rounded-full border px-3 py-1.5 text-xs font-semibold transition',
            groupFilter === 'all' ? 'border-violet-300 bg-violet-50 text-violet-800' : 'bg-card text-muted-foreground hover:bg-muted/60')}
        >
          All groups
        </button>
        {accountGroups.map(g => (
          <button
            key={g.id}
            onClick={() => setGroupFilter(g.id)}
            className={cn('flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition',
              groupFilter === g.id ? 'border-violet-300 bg-violet-50 text-violet-800' : 'bg-card text-muted-foreground hover:bg-muted/60')}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />
            {g.name}
          </button>
        ))}
        <Badge variant="outline" className="text-[10px]">{filtered.length} accounts</Badge>
      </div>

      {/* accounts table (cards on mobile) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">All accounts</CardTitle>
          <p className="text-xs text-muted-foreground">Platform · Account · Username · Status · Followers · Last sync · Content · Messages · Leads · Revenue</p>
        </CardHeader>
        <CardContent className="space-y-2">
          {filtered.map(i => {
            const group = accountGroups.find(g => g.id === i.groupId)
            return (
              <div key={i.id} className={cn(
                'flex flex-col gap-3 rounded-xl border p-3 transition hover:bg-muted/40 sm:flex-row sm:items-center',
                i.disabled && 'opacity-55'
              )}>
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <div className="relative">
                    <AccountAvatar account={i} />
                    <span className="absolute -bottom-1.5 -right-1.5"><PlatformIcon platform={i.platform} size="sm" /></span>
                  </div>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-sm font-bold">
                      {i.accountName}
                      {i.isDefault && <Badge className="bg-violet-100 text-[9px] font-bold text-violet-700 hover:bg-violet-100">default</Badge>}
                      {group && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold text-muted-foreground">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: group.color }} />{group.name}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{i.handle} · {i.platform}</p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center sm:flex sm:items-center sm:gap-5">
                  <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Status</p><StatusBadge status={i.disabled ? 'disabled' : i.status} /></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Followers</p><p className="text-sm font-bold">{i.followers ? fmtNum(i.followers) : '—'}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Last sync</p><p className="text-xs font-medium">{i.lastSync === '—' ? '—' : timeAgo(i.lastSync)}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Content</p><p className="text-sm font-bold">{i.contentPublished ?? 0}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Messages</p><p className="text-sm font-bold">{fmtNum(i.messagesCount ?? 0)}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Leads</p><p className="text-sm font-bold">{i.leadsCount ?? 0}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Revenue</p><p className="text-sm font-bold">{fmtAed(i.revenue ?? 0)}</p></div>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="shrink-0" aria-label={`Manage ${i.accountName}`}>Manage ▾</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onClick={() => setDetailId(i.id)}>👁 View analytics</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setDetailId(i.id)}>⚙ Configure</DropdownMenuItem>
                    {!i.isDefault && (
                      <DropdownMenuItem
                        disabled={!can('integrations.connect')}
                        onClick={() => { store.setDefaultAccount(i.id); store.addActivity({ kind: 'system', text: `Set ${i.handle} as default ${i.platform} account`, view: 'accounts' }) }}
                      >
                        ★ Set as default
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      disabled={!can('integrations.disconnect')}
                      onClick={() => { store.toggleAccountDisabled(i.id) }}
                    >
                      {i.disabled ? '✓ Enable account' : '⏸ Disable account'}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      disabled={!can('integrations.disconnect')}
                      className="text-rose-600 focus:text-rose-600"
                      onClick={() => setConfirmRemove(i.id)}
                    >
                      ✕ Remove account
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )
          })}
          {filtered.length === 0 && (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <p className="text-sm font-semibold">No accounts in this group yet</p>
              <p className="mt-1 text-xs text-muted-foreground">Connect an account from the Integrations page, then group it here.</p>
              <Button size="sm" className="mt-3 bg-violet-600 text-white hover:bg-violet-700" onClick={() => setView('integrations')}>Go to Integrations</Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* detail / configure / per-account analytics dialog */}
      <Dialog open={!!detail} onOpenChange={v => !v && setDetailId(null)}>
        <DialogContent className="max-w-lg">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2.5">
                  <AccountAvatar account={detail} size="sm" /> {detail.accountName}
                  <StatusBadge status={detail.disabled ? 'disabled' : detail.status} />
                </DialogTitle>
                <DialogDescription>
                  {detail.handle} · {detail.platform} · adapter <code className="rounded bg-muted px-1">{detail.adapter}</code>
                  {' '}· <Badge variant={detail.connectionMode === 'live' ? 'default' : 'secondary'} className="text-[10px]">{detail.connectionMode === 'live' ? 'live API' : 'sandbox adapter'}</Badge>
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div className="rounded-lg border p-2.5"><p className="text-[10px] uppercase text-muted-foreground">Conversations</p><p className="text-lg font-bold">{accountStats(detail.id).conversations}</p></div>
                <div className="rounded-lg border p-2.5"><p className="text-[10px] uppercase text-muted-foreground">Content</p><p className="text-lg font-bold">{accountStats(detail.id).content}</p></div>
                <div className="rounded-lg border p-2.5"><p className="text-[10px] uppercase text-muted-foreground">Leads</p><p className="text-lg font-bold">{detail.leadsCount ?? 0}</p></div>
                <div className="rounded-lg border p-2.5"><p className="text-[10px] uppercase text-muted-foreground">Revenue</p><p className="text-lg font-bold">{fmtAed(detail.revenue ?? 0)}</p></div>
              </div>
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Connection health</p>
                <div className="grid gap-2 rounded-lg border p-3 text-xs sm:grid-cols-2">
                  <p><span className="font-semibold">Health:</span> <StatusBadge status={detail.healthStatus ?? 'unknown'} /></p>
                  <p><span className="font-semibold">Tokens stored:</span> {detail.hasStoredTokens ? 'yes (AES-256-GCM encrypted, server-side)' : 'sandbox account — no platform tokens'}</p>
                  <p><span className="font-semibold">Token expiry:</span> {detail.tokenExpiresAt ? new Date(detail.tokenExpiresAt).toLocaleString() : '—'}</p>
                  <p><span className="font-semibold">External id:</span> <code className="rounded bg-muted px-1">{detail.externalId ?? '—'}</code></p>
                  {detail.healthDetail && <p className="sm:col-span-2 text-muted-foreground">{detail.healthDetail}</p>}
                  {detail.scopes && detail.scopes.length > 0 && <p className="sm:col-span-2"><span className="font-semibold">Granted scopes:</span> <span className="text-muted-foreground">{detail.scopes.join(', ')}</span></p>}
                </div>
              </div>
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Account settings</p>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-semibold">AI replies on this account</p>
                    <p className="text-xs text-muted-foreground">The AI employee answers DMs and comments here</p>
                  </div>
                  <Switch defaultChecked={!detail.disabled} onCheckedChange={() => store.toggleAccountDisabled(detail.id)} />
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-semibold">Default for new commands</p>
                    <p className="text-xs text-muted-foreground">New {detail.platform} commands target this account by default</p>
                  </div>
                  <Switch
                    checked={!!detail.isDefault}
                    disabled={!can('integrations.connect')}
                    onCheckedChange={() => { if (!detail.isDefault) store.setDefaultAccount(detail.id) }}
                  />
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-sm font-semibold">Group</p>
                  <Select value={detail.groupId ?? 'none'} onValueChange={v => store.setAccountGroup(detail.id, v === 'none' ? null : v)}>
                    <SelectTrigger className="mt-1.5 h-9"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No group</SelectItem>
                      {accountGroups.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800 ring-1 ring-inset ring-amber-200">
                  Platform permissions: {detail.permissions.length ? detail.permissions.join(' · ') : 'none — reconnect to grant permissions'}
                  {detail.platform === 'snapchat' && <span className="mt-1 block">Snapchat note: organic publishing, DMs and comments are unavailable via the official API — only the identity connection exists.</span>}
                  {detail.platform === 'whatsapp' && <span className="mt-1 block">WhatsApp note: messaging platform — publishing is unavailable; conversations and templates work through the Cloud API.</span>}
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDetailId(null)}>Close</Button>
                <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => { setDetailId(null); setView('studio') }}>Create content for this account</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* remove confirmation */}
      <Dialog open={!!removeTarget} onOpenChange={v => !v && setConfirmRemove(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Remove {removeTarget?.accountName}?</DialogTitle>
            <DialogDescription>
              This disconnects {removeTarget?.handle} from the workspace. Historical messages, leads and revenue stay in your reports.
              You can connect the account again at any time. (Demo action — nothing external is touched.)
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRemove(null)}>Cancel</Button>
            <Button
              className="bg-rose-600 text-white hover:bg-rose-700"
              onClick={() => { if (confirmRemove) { store.removeAccount(confirmRemove); setConfirmRemove(null) } }}
            >
              Remove account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
