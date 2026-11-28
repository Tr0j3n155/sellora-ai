'use client'

// ─── Workspace settings: general · members · roles · integrations · AI · billing · API ──

import React, { useEffect, useState } from 'react'
import { useSaas } from '@/lib/aim/saas'
import { api } from '@/lib/aim/api'
import { useMemo } from 'react'
import { PLANS, type PlanId } from '@/lib/aim/saas-types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { TeamView } from './team'
import { RolesView } from './roles'
import { IntegrationsView } from './integrations'
import { SettingsView } from './settings'
import { WorkspaceFormFields } from './onboarding'
import { useCan } from './saas-ui'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

// ─── General ─────────────────────────────────────────────────────────────────

function GeneralTab() {
  const workspace = useSaas(s => s.currentWorkspace())
  const updateWorkspace = useSaas(s => s.updateWorkspace)
  const isOwner = useSaas(s => s.isOwner)
  const deleteWorkspace = useSaas(s => s.deleteWorkspace)
  const logout = useSaas(s => s.logout)
  const canUpdate = useCan('workspace.update')
  const { toast } = useToast()
  const [form, setForm] = useState(() => workspace ? {
    name: workspace.name, businessName: workspace.businessName, industry: workspace.industry,
    country: workspace.country, currency: workspace.currency, timezone: workspace.timezone,
    website: workspace.website, description: workspace.description,
  } : null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  void workspace

  if (!form || !updateWorkspace) return null

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-5">
          <h2 className="text-sm font-bold">Workspace & business profile</h2>
          <p className="text-xs text-muted-foreground">This is what the AI employee knows about the business behind this workspace.</p>
          <div className="mt-4">
            <WorkspaceFormFields value={form} onChange={patch => setForm(f => f ? { ...f, ...patch } : f)} compact />
          </div>
          <Button className="mt-5 bg-violet-600 text-white hover:bg-violet-500" disabled={!canUpdate} title={canUpdate ? undefined : 'Requires workspace.update permission'}
            onClick={async () => {
              const r = await updateWorkspace(form.name ? (useSaas.getState().currentWorkspaceId ?? '') : '', form)
              toast({ title: r ? 'Workspace updated' : 'Update failed', description: r ? 'Changes are live for the whole team.' : 'Permission denied.', variant: r ? 'default' : 'destructive' })
            }}>
            Save changes
          </Button>
        </CardContent>
      </Card>

      <Card className="border-rose-200">
        <CardContent className="p-5">
          <h2 className="text-sm font-bold text-rose-700">Danger zone</h2>
          <p className="text-xs text-muted-foreground">Deleting a workspace permanently removes its products, customers, conversations, content, ads and team access. Billing stops at the end of the cycle.</p>
          <Button variant="destructive" className="mt-3" disabled={!isOwner()} title={isOwner() ? undefined : 'Only the workspace owner can delete it'} onClick={() => setDeleteOpen(true)}>
            Delete this workspace
          </Button>
        </CardContent>
      </Card>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete &ldquo;{form.name}&rdquo;?</DialogTitle>
            <DialogDescription>This cannot be undone. All workspace data is destroyed and members lose access immediately.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={() => { deleteWorkspace(useSaas.getState().currentWorkspaceId ?? ''); if (!useSaas.getState().currentWorkspaceId) logout(); setDeleteOpen(false) }}>
              I understand, delete workspace
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Billing ─────────────────────────────────────────────────────────────────

interface UsageSnapshot { plan: PlanId; status: string; renewalDate?: string; limits: Record<string, number>; usage: Record<string, number> }

const USAGE_LABELS: Record<string, string> = {
  socialAccounts: 'Connected accounts',
  contentPerMonth: 'Content items this month',
  aiGenerationsPerMonth: 'AI generations this month',
  teamMembers: 'Team members (incl. pending invites)',
}

/** Server-verified plan usage — real row counts computed by the entitlements engine. */
function ServerUsageSnapshot({ workspaceId }: { workspaceId: string }) {
  const [snap, setSnap] = useState<UsageSnapshot | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    api<UsageSnapshot>(`/api/workspaces/${workspaceId}/billing`)
      .then(d => { if (alive) setSnap(d) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [workspaceId])
  if (failed) return <p className="mt-4 text-xs text-muted-foreground">Server usage snapshot unavailable right now.</p>
  if (!snap) return <div className="mt-4 h-16 animate-pulse rounded-xl bg-zinc-100" />
  return (
    <div className="mt-5 rounded-xl border border-dashed p-4">
      <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Server-verified usage</p>
      <p className="mt-0.5 text-[11px] text-muted-foreground">Live counts from the entitlements engine (enforced server-side at every gated call).</p>
      <div className="mt-3 space-y-3">
        {Object.entries(snap.usage).map(([key, used]) => {
          const limit = snap.limits[key] ?? 0
          const pct = Math.min(100, Math.round((used / Math.max(1, limit)) * 100))
          return (
            <div key={key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium">{USAGE_LABELS[key] ?? key}</span>
                <span className="text-muted-foreground">{used.toLocaleString()} / {limit.toLocaleString()}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                <div className={cn('h-full rounded-full', pct > 90 ? 'bg-rose-500' : pct > 70 ? 'bg-amber-400' : 'bg-emerald-500')} style={{ width: `${pct}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function BillingTab() {
  const workspace = useSaas(s => s.currentWorkspace())
  const subscription = useSaas(s => s.subscriptionOf(s.currentWorkspaceId ?? ''))
  const changePlan = useSaas(s => s.changePlan)
  const canManage = useCan('billing.manage')
  const canView = useCan('billing.view')
  const { toast } = useToast()
  const [changeOpen, setChangeOpen] = useState(false)

  if (!workspace) return null
  if (!canView) {
    return <Card><CardContent className="p-6 text-sm text-muted-foreground">Billing is hidden for your role in this workspace. Ask the owner for <code className="rounded bg-zinc-100 px-1">billing.view</code> access.</CardContent></Card>
  }

  const plan = PLANS.find(p => p.id === subscription.plan)!
  const meters = [
    { label: 'AI actions', used: subscription.usage.aiActions, limit: plan.aiActionsLimit },
    { label: 'Customer messages', used: subscription.usage.messages, limit: plan.messagesLimit },
    { label: 'Posts published', used: subscription.usage.posts, limit: plan.postsLimit },
  ]

  return (
    <div className="space-y-5">
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Current plan</p>
                <p className="mt-1 text-2xl font-black">{plan.name} <span className="text-sm font-medium text-muted-foreground">· ${plan.priceMonthly}/mo</span></p>
                <div className="mt-1.5 flex items-center gap-2">
                  <Badge className={subscription.status === 'active' ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100' : 'bg-amber-100 text-amber-700 hover:bg-amber-100'}>{subscription.status === 'active' ? 'Active' : 'Trial'}</Badge>
                  <span className="text-xs text-muted-foreground">Renews {new Date(subscription.renewalDate).toLocaleDateString()} · {plan.seats} seats · {workspace.name}</span>
                </div>
              </div>
              <Button disabled={!canManage} title={canManage ? undefined : 'Requires billing.manage permission'} onClick={() => setChangeOpen(true)} className="bg-violet-600 text-white hover:bg-violet-500">
                Change plan
              </Button>
            </div>
            <div className="mt-5 space-y-3.5">
              {meters.map(m => {
                const pct = Math.min(100, Math.round((m.used / Math.max(1, m.limit)) * 100))
                return (
                  <div key={m.label}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium">{m.label}</span>
                      <span className="text-muted-foreground">{m.used.toLocaleString()} / {m.limit.toLocaleString()}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                      <div className={cn('h-full rounded-full', pct > 90 ? 'bg-rose-500' : pct > 70 ? 'bg-amber-400' : 'bg-violet-500')} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
              <ServerUsageSnapshot workspaceId={workspace.id} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-zinc-400">Payment method</p>
            {subscription.paymentMethod ? (
              <div className="mt-3 rounded-xl border p-3.5">
                <p className="text-sm font-bold">{subscription.paymentMethod.brand} •••• {subscription.paymentMethod.last4}</p>
                <p className="text-xs text-muted-foreground">Expires {subscription.paymentMethod.expiry}</p>
              </div>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed p-3.5 text-xs text-muted-foreground">No payment method on file (trial).</p>
            )}
            <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-zinc-400">Billing belongs to this workspace</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Each workspace has its own plan, usage and invoices. Mohamed&apos;s other workspaces are billed separately — switching workspaces switches billing context.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-5">
          <h2 className="text-sm font-bold">Invoices</h2>
          {subscription.invoices.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No invoices yet — the workspace is on trial.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-[11px] uppercase tracking-wider text-zinc-400">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 pr-3 font-semibold">Plan</th>
                    <th className="py-2 pr-3 font-semibold">Amount</th>
                    <th className="py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {subscription.invoices.map(inv => (
                    <tr key={inv.id} className="border-b last:border-0">
                      <td className="py-2.5 pr-3 text-xs">{new Date(inv.date).toLocaleDateString()}</td>
                      <td className="py-2.5 pr-3 text-xs capitalize">{inv.plan}</td>
                      <td className="py-2.5 pr-3 text-xs font-medium">{inv.currency} {inv.amount}</td>
                      <td className="py-2.5">
                        <Badge className={inv.status === 'paid' ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100' : 'bg-amber-100 text-amber-700 hover:bg-amber-100'}>{inv.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={changeOpen} onOpenChange={setChangeOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Change plan for {workspace.name}</DialogTitle><DialogDescription>Billing is per workspace. The change applies immediately and is recorded in the audit log.</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-3">
            {PLANS.map(p => (
              <button key={p.id} onClick={() => { changePlan(workspace.id, p.id as PlanId); setChangeOpen(false); toast({ title: `Plan changed to ${p.name}`, description: `$${p.priceMonthly}/mo · ${p.seats} seats` }) }}
                className={cn('rounded-xl border p-4 text-left transition hover:border-violet-400 hover:bg-violet-50', p.id === subscription.plan && 'border-violet-500 bg-violet-50')}>
                <p className="font-bold">{p.name}</p>
                <p className="text-lg font-black">${p.priceMonthly}<span className="text-xs font-medium text-muted-foreground">/mo</span></p>
                <p className="mt-1 text-[11px] text-muted-foreground">{p.seats} seats · {p.aiActionsLimit.toLocaleString()} AI actions</p>
                {p.id === subscription.plan && <Badge className="mt-2 bg-violet-600 text-white hover:bg-violet-600">Current</Badge>}
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── API keys ────────────────────────────────────────────────────────────────

function ApiTab() {
  const allKeys = useSaas(s => s.apiKeys)
  const wsId = useSaas(s => s.currentWorkspaceId)
  const keys = useMemo(() => allKeys.filter(k => k.workspaceId === wsId), [allKeys, wsId])
  const users = useSaas(s => s.users)
  const createApiKey = useSaas(s => s.createApiKey)
  const revokeApiKey = useSaas(s => s.revokeApiKey)
  const canCreate = useCan('api_keys.create')
  const canRevoke = useCan('api_keys.revoke')
  const canView = useCan('api_keys.view')
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<string[]>(['products.view', 'orders.view'])
  const [freshSecret, setFreshSecret] = useState<string | null>(null)

  if (!canView) {
    return <Card><CardContent className="p-6 text-sm text-muted-foreground">API keys are hidden for your role. Ask the owner for <code className="rounded bg-zinc-100 px-1">api_keys.view</code> access.</CardContent></Card>
  }

  const SCOPES = ['products.view', 'orders.view', 'customers.view', 'analytics.view', 'content.view']

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-lg text-sm text-muted-foreground">API keys are workspace-scoped — a key from one workspace can never read another workspace&apos;s data. Scopes mirror the permission system.</p>
        <Button size="sm" disabled={!canCreate} title={canCreate ? undefined : 'Requires api_keys.create permission'} onClick={() => setOpen(true)} className="bg-violet-600 text-white hover:bg-violet-500">+ Create API key</Button>
      </div>

      {freshSecret && (
        <div className="rounded-xl bg-emerald-50 p-4 ring-1 ring-inset ring-emerald-200">
          <p className="text-xs font-bold text-emerald-700">Copy your secret now — it won&apos;t be shown again</p>
          <code className="mt-1.5 block break-all rounded-lg bg-zinc-950 p-2.5 font-mono text-xs text-emerald-300">{freshSecret}</code>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wider text-zinc-400">
                  <th className="px-4 py-2.5 font-semibold">Name</th>
                  <th className="px-4 py-2.5 font-semibold">Key</th>
                  <th className="px-4 py-2.5 font-semibold">Scopes</th>
                  <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Created by</th>
                  <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">Last used</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {keys.map(k => (
                  <tr key={k.id} className={cn('border-b last:border-0', k.revoked && 'opacity-50')}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{k.name}</p>
                      {k.revoked && <Badge className="mt-0.5 bg-rose-100 text-[10px] text-rose-700 hover:bg-rose-100">revoked</Badge>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{k.prefix}…</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">{k.scopes.map(s => <Badge key={s} variant="secondary" className="text-[10px] font-normal">{s}</Badge>)}</div>
                    </td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground md:table-cell">{users.find(u => u.id === k.createdBy)?.name}</td>
                    <td className="hidden px-4 py-3 text-xs text-muted-foreground lg:table-cell">{k.lastUsed ? new Date(k.lastUsed).toLocaleDateString() : 'never'}</td>
                    <td className="px-4 py-3 text-right">
                      {!k.revoked && <Button size="sm" variant="ghost" className="text-rose-600" disabled={!canRevoke} title={canRevoke ? undefined : 'Requires api_keys.revoke'} onClick={async () => { if (await revokeApiKey(k.id)) toast({ title: 'API key revoked' }) }}>Revoke</Button>}
                    </td>
                  </tr>
                ))}
                {keys.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-sm text-muted-foreground">No API keys for this workspace.</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create API key</DialogTitle><DialogDescription>Scopes limit what integrations can read via this key.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="key-name">Key name *</Label>
              <Input id="key-name" placeholder="e.g. Zapier order sync" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">Scopes</p>
              <div className="grid gap-2">
                {SCOPES.map(s => (
                  <label key={s} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox checked={scopes.includes(s)} onCheckedChange={() => setScopes(v => v.includes(s) ? v.filter(x => x !== s) : [...v, s])} aria-label={s} />
                    <code className="text-xs">{s}</code>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button className="bg-violet-600 text-white hover:bg-violet-500" disabled={!name.trim()} onClick={async () => {
              const r = await createApiKey(useSaas.getState().currentWorkspaceId ?? '', name, scopes)
              if (r.ok && r.secret) { setFreshSecret(r.secret); setName(''); setOpen(false); toast({ title: 'API key created' }) }
            }}>Create key</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Notifications & security tabs ───────────────────────────────────────────

function NotificationsTab() {
  const workspace = useSaas(s => s.currentWorkspace())
  const allMembers = useSaas(s => s.members)
  const wsId = useSaas(s => s.currentWorkspaceId)
  const members = useMemo(() => allMembers.filter(m => m.workspaceId === wsId), [allMembers, wsId])
  const users = useSaas(s => s.users)
  const canUpdate = useCan('workspace.update')
  const [rules, setRules] = useState([
    { id: 'approval', label: 'Approval requests route to', value: 'members with ai.view', locked: true },
    { id: 'digest', label: 'Daily digest email', value: 'All active members', locked: true },
    { id: 'newlead', label: 'New lead alerts', value: 'Sales roles', locked: true },
  ])

  if (!workspace) return null
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-5">
          <h2 className="text-sm font-bold">Workspace notification rules</h2>
          <p className="text-xs text-muted-foreground">Who gets notified about what inside {workspace.name}. Members fine-tune their own channels in Account settings.</p>
          <div className="mt-4 space-y-2.5">
            {rules.map(r => (
              <div key={r.id} className="flex items-center justify-between rounded-xl border p-3">
                <p className="text-[13px] font-medium">{r.label}</p>
                <Select value={r.value} disabled={!canUpdate} onValueChange={v => setRules(rs => rs.map(x => x.id === r.id ? { ...x, value: v } : x))}>
                  <SelectTrigger className="w-52" aria-label={r.label}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={r.value}>{r.value}</SelectItem>
                    <SelectItem value="All active members">All active members</SelectItem>
                    <SelectItem value="Workspace owner only">Workspace owner only</SelectItem>
                    <SelectItem value="Sales roles">Sales roles</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5">
          <h2 className="text-sm font-bold">Members ({members.length})</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {members.map(m => (
              <span key={m.id} className="flex items-center gap-1.5 rounded-full border bg-zinc-50 px-2.5 py-1 text-xs">
                <span className="h-2 w-2 rounded-full" style={{ background: users.find(u => u.id === m.userId)?.avatarColor }} />
                {users.find(u => u.id === m.userId)?.name}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function SecurityTab() {
  const workspace = useSaas(s => s.currentWorkspace())
  const allMembers = useSaas(s => s.members)
  const wsId = useSaas(s => s.currentWorkspaceId)
  const members = useMemo(() => allMembers.filter(m => m.workspaceId === wsId), [allMembers, wsId])
  const canUpdate = useCan('workspace.update')
  const [twoFaRequired, setTwoFaRequired] = useState(false)
  const [autoSession, setAutoSession] = useState(true)
  if (!workspace) return null
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-5">
          <h2 className="text-sm font-bold">Workspace security</h2>
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between rounded-xl border p-3.5">
              <div>
                <p className="text-[13px] font-medium">Require two-factor for all members</p>
                <p className="text-[11px] text-muted-foreground">Members without 2FA are prompted at next login.</p>
              </div>
              <Switch checked={twoFaRequired} disabled={!canUpdate} onCheckedChange={setTwoFaRequired} aria-label="Require 2FA" />
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3.5">
              <div>
                <p className="text-[13px] font-medium">Auto-expire idle sessions after 30 days</p>
                <p className="text-[11px] text-muted-foreground">Sessions require re-login after the idle window.</p>
              </div>
              <Switch checked={autoSession} disabled={!canUpdate} onCheckedChange={setAutoSession} aria-label="Auto-expire sessions" />
            </div>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5">
          <h2 className="text-sm font-bold">Data isolation</h2>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            This workspace&apos;s {members.length} members can only see data inside <span className="font-semibold text-zinc-700">{workspace.name}</span>. Every backend query is scoped by
            <code className="mx-1 rounded bg-zinc-100 px-1">workspace_id</code> and authorization is verified server-side — a member can never reach another workspace by changing an ID in the URL or API request.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

// ─── View ────────────────────────────────────────────────────────────────────

export function WorkspaceSettingsView() {
  const canMembers = useCan('members.view')
  const canRoles = useCan('roles.view')
  return (
    <Tabs defaultValue="general" className="space-y-4">
      <TabsList className="flex h-auto flex-wrap justify-start gap-1">
        <TabsTrigger value="general">General</TabsTrigger>
        {canMembers && <TabsTrigger value="members">Members</TabsTrigger>}
        {canRoles && <TabsTrigger value="roles">Roles & Permissions</TabsTrigger>}
        <TabsTrigger value="integrations">Integrations</TabsTrigger>
        <TabsTrigger value="ai">AI & Business</TabsTrigger>
        <TabsTrigger value="notifications">Notifications</TabsTrigger>
        <TabsTrigger value="security">Security</TabsTrigger>
        <TabsTrigger value="billing">Billing</TabsTrigger>
        <TabsTrigger value="api">API</TabsTrigger>
      </TabsList>
      <TabsContent value="general"><GeneralTab /></TabsContent>
      {canMembers && <TabsContent value="members"><TeamView /></TabsContent>}
      {canRoles && <TabsContent value="roles"><RolesView /></TabsContent>}
      <TabsContent value="integrations"><IntegrationsView /></TabsContent>
      <TabsContent value="ai"><SettingsView /></TabsContent>
      <TabsContent value="notifications"><NotificationsTab /></TabsContent>
      <TabsContent value="security"><SecurityTab /></TabsContent>
      <TabsContent value="billing"><BillingTab /></TabsContent>
      <TabsContent value="api"><ApiTab /></TabsContent>
    </Tabs>
  )
}
