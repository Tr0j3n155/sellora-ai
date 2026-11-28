'use client'

// ─── All Workspaces · visual overview of every workspace the user belongs to ─

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { useSaas } from '@/lib/aim/saas'
import { PLANS } from '@/lib/aim/saas-types'
import { getWorkspaceData } from '@/lib/aim/workspace-data'
import { fmtAed, fmtNum } from '@/lib/aim/engine'
import { AiBanner, StatCard } from '../platform'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { CreateWorkspaceDialog } from '../switcher'
import { cn } from '@/lib/utils'

function workspaceInitials(name: string) {
  return name.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()
}

export function WorkspacesView() {
  const setView = useAim(s => s.setView)
  const switchWorkspace = useSaas(s => s.switchWorkspace)
  const currentWorkspaceId = useSaas(s => s.currentWorkspaceId)
  const currentUserId = useSaas(s => s.currentUserId)
  const workspaces = useSaas(s => s.workspaces)
  const members = useSaas(s => s.members)
  const subscriptionOf = useSaas(s => s.subscriptionOf)
  const myMembershipOf = useSaas(s => s.myMembershipOf)
  const liveProducts = useAim(s => s.products)
  const liveCustomers = useAim(s => s.customers)
  const liveConversations = useAim(s => s.conversations)
  const liveOrders = useAim(s => s.orders)
  const liveIntegrations = useAim(s => s.integrations)
  const liveCampaigns = useAim(s => s.campaigns)
  const liveWorkspaces = useMemo(() => ({
    products: liveProducts, customers: liveCustomers, conversations: liveConversations,
    orders: liveOrders, integrations: liveIntegrations, campaigns: liveCampaigns,
  }), [liveProducts, liveCustomers, liveConversations, liveOrders, liveIntegrations, liveCampaigns])
  const [createOpen, setCreateOpen] = useState(false)

  const myWorkspaces = useMemo(() => {
    const ids = new Set(members.filter(m => m.userId === currentUserId && m.status === 'active').map(m => m.workspaceId))
    return workspaces.filter(w => ids.has(w.id))
  }, [workspaces, members, currentUserId])

  return (
    <div className="space-y-6">
      <AiBanner
        icon="⌗"
        message={`You belong to ${myWorkspaces.length} workspace(s). Every workspace is a fully isolated business — its own products, customers, conversations, social & ad accounts, content, automations, analytics, team and billing. Switching refreshes the entire dashboard.`}
        action="Create workspace"
        onAction={() => setCreateOpen(true)}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {myWorkspaces.map(ws => {
          const member = myMembershipOf(ws.id)
          const sub = subscriptionOf(ws.id)
          const plan = PLANS.find(p => p.id === sub?.plan)
          const isActive = ws.id === currentWorkspaceId
          // active workspace → live slice; others → snapshot registry (isolation preserved)
          const summary = isActive ? liveWorkspaces : getWorkspaceData(ws.id, ws)
          return (
            <Card key={ws.id} className={cn('overflow-hidden transition hover:shadow-lg', isActive && 'ring-2 ring-violet-400')}>
              <div className="h-2" style={{ background: `linear-gradient(90deg, ${ws.brandColor}, ${ws.brandColor}88)` }} />
              <CardContent className="space-y-4 p-5">
                <div className="flex items-center gap-3">
                  <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-xl text-base font-black text-white shadow" style={{ background: `linear-gradient(135deg, ${ws.brandColor}, ${ws.brandColor}99)` }}>
                    {workspaceInitials(ws.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-bold">{ws.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{ws.businessName} · {ws.industry}</p>
                  </div>
                  {isActive && <Badge className="bg-violet-600 text-white hover:bg-violet-600">active</Badge>}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {member?.roleId === 'owner' && <Badge variant="outline" className="text-[10px]">👑 you are owner</Badge>}
                  {plan && <Badge variant="secondary" className="text-[10px]">{plan.name} plan · {fmtAed(plan.priceMonthly)}/mo</Badge>}
                  <Badge variant={sub?.status === 'active' ? 'secondary' : 'outline'} className="text-[10px]">{sub?.status ?? 'trial'}</Badge>
                </div>

                {summary && (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-muted/50 p-2">
                      <p className="text-[9px] font-bold uppercase text-muted-foreground">Products</p>
                      <p className="text-sm font-bold">{summary.products.length}</p>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-2">
                      <p className="text-[9px] font-bold uppercase text-muted-foreground">Customers</p>
                      <p className="text-sm font-bold">{summary.customers.length}</p>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-2">
                      <p className="text-[9px] font-bold uppercase text-muted-foreground">Conversations</p>
                      <p className="text-sm font-bold">{summary.conversations.length}</p>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-2">
                      <p className="text-[9px] font-bold uppercase text-muted-foreground">Orders</p>
                      <p className="text-sm font-bold">{summary.orders.length}</p>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-2">
                      <p className="text-[9px] font-bold uppercase text-muted-foreground">Social accts</p>
                      <p className="text-sm font-bold">{summary.integrations.filter(i => i.status === 'connected' || i.status === 'expiring').length}</p>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-2">
                      <p className="text-[9px] font-bold uppercase text-muted-foreground">Campaigns</p>
                      <p className="text-sm font-bold">{summary.campaigns.length}</p>
                    </div>
                  </div>
                )}

                <div className="flex gap-2">
                  {!isActive ? (
                    <Button size="sm" className="flex-1 bg-violet-600 text-white hover:bg-violet-700" onClick={() => { switchWorkspace(ws.id); setView('dashboard') }}>
                      Switch to this workspace
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => setView('dashboard')}>Open dashboard</Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => setView('workspace')}>Settings</Button>
                </div>
              </CardContent>
            </Card>
          )
        })}

        {/* create card */}
        <button
          onClick={() => setCreateOpen(true)}
          className="flex min-h-56 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition hover:border-violet-400 hover:bg-violet-50/40"
        >
          <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed text-xl text-zinc-400">+</span>
          <p className="text-sm font-bold">Create a new workspace</p>
          <p className="max-w-44 text-xs text-muted-foreground">Isolated products, customers, accounts, team and billing — a fresh home for another business.</p>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Your workspaces" value={String(myWorkspaces.length)} sub="active memberships" />
        <StatCard label="Owner of" value={String(myWorkspaces.filter(w => myMembershipOf(w.id)?.roleId === 'owner').length)} sub="workspaces" />
        <StatCard label="Total members" value={fmtNum(members.filter(m => myWorkspaces.some(w => w.id === m.workspaceId) && m.status === 'active').length)} sub="across workspaces" />
        <StatCard label="Monthly billing" value={fmtAed(myWorkspaces.reduce((s, w) => s + (PLANS.find(p => p.id === subscriptionOf(w.id)?.plan)?.priceMonthly ?? 0), 0))} sub="sum of all plans" />
      </div>

      <CreateWorkspaceDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  )
}
