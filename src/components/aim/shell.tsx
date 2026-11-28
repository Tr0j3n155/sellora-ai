'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { useAim, type ViewId } from '@/lib/aim/store'
import { useSaas } from '@/lib/aim/saas'
import { useRealtime, disconnectRealtime } from '@/lib/aim/realtime'
import { VIEW_PERMISSION } from '@/lib/aim/saas-types'
import { timeAgo } from '@/lib/aim/engine'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Toaster } from '@/components/ui/toaster'
import { useToast } from '@/hooks/use-toast'
import { WorkspaceSwitcher, UserMenu } from './switcher'

import { AuthScreen, type AuthMode } from './views/auth'
import { OnboardingView } from './views/onboarding'
import { LandingView } from './views/landing'
import { DashboardView } from './views/dashboard'
import { AgentView } from './views/agent'
import { SocialView } from './views/social'
import { StudioView } from './views/studio'
import { InboxView } from './views/inbox'
import { CommentsView } from './views/comments'
import { LeadsView, CustomersView, OrdersView } from './views/crm'
import { ProductsView } from './views/products'
import { FollowUpsView } from './views/followups'
import { AdsView } from './views/ads'
import { AnalyticsView } from './views/analytics'
import { ApprovalsView } from './views/approvals'
import { IntegrationsView } from './views/integrations'
import { SettingsView } from './views/settings'
import { TeamView } from './views/team'
import { RolesView } from './views/roles'
import { AuditView } from './views/audit'
import { AccountView } from './views/account'
import { WorkspaceSettingsView } from './views/workspace-settings'
import { AccountsView } from './views/accounts'
import { CalendarView } from './views/calendar'
import { MediaView } from './views/media'
import { InventoryView } from './views/inventory'
import { WorkspacesView } from './views/workspaces'
import { CommandPalette } from './views/command-palette'
import { NotificationBell } from './views/notifications'

interface NavItem { id: ViewId; label: string; icon: string; group: string; badge?: 'approvals' | 'unread' | 'comments'; perm?: string }

const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '◧', group: 'Overview', perm: 'workspace.view' },
  { id: 'agent', label: 'AI Command Center', icon: '✦', group: 'Overview', perm: 'ai.view' },
  { id: 'social', label: 'Social Media', icon: '◈', group: 'Marketing', perm: 'content.view' },
  { id: 'accounts', label: 'Social Accounts', icon: '⊛', group: 'Marketing', perm: 'integrations.view' },
  { id: 'studio', label: 'Content Studio', icon: '◐', group: 'Marketing', perm: 'content.view' },
  { id: 'calendar', label: 'Content Calendar', icon: '▤', group: 'Marketing', perm: 'content.view' },
  { id: 'media', label: 'Media Library', icon: '▦', group: 'Marketing', perm: 'content.view' },
  { id: 'ads', label: 'Ads', icon: '◎', group: 'Marketing', perm: 'ads.view' },
  { id: 'inbox', label: 'Unified Inbox', icon: '✉', group: 'Conversations', badge: 'unread', perm: 'conversations.view' },
  { id: 'whatsapp', label: 'WhatsApp Sales', icon: '☎', group: 'Conversations', perm: 'conversations.view' },
  { id: 'comments', label: 'Comments', icon: '❝', group: 'Conversations', badge: 'comments', perm: 'conversations.view' },
  { id: 'leads', label: 'Leads', icon: '⬡', group: 'Sales', perm: 'leads.view' },
  { id: 'customers', label: 'Customers', icon: '☰', group: 'Sales', perm: 'customers.view' },
  { id: 'products', label: 'Products', icon: '▣', group: 'Sales', perm: 'products.view' },
  { id: 'inventory', label: 'Inventory', icon: '▥', group: 'Sales', perm: 'inventory.view' },
  { id: 'orders', label: 'Orders', icon: '▤', group: 'Sales', perm: 'orders.view' },
  { id: 'followups', label: 'Follow-up Engine', icon: '↻', group: 'Sales', perm: 'automations.view' },
  { id: 'analytics', label: 'Analytics', icon: '▲', group: 'Insights', perm: 'analytics.view' },
  { id: 'approvals', label: 'Approval Center', icon: '✓', group: 'Insights', badge: 'approvals', perm: 'ai.view' },
  { id: 'workspaces', label: 'All Workspaces', icon: '⌗', group: 'Workspace', perm: 'workspace.view' },
  { id: 'team', label: 'Team', icon: '⌘', group: 'Workspace', perm: 'members.view' },
  { id: 'roles', label: 'Roles & Permissions', icon: '⛨', group: 'Workspace', perm: 'roles.view' },
  { id: 'audit', label: 'Audit Logs', icon: '≡', group: 'Workspace', perm: 'audit.view' },
  { id: 'integrations', label: 'Integrations', icon: '⧉', group: 'Setup', perm: 'integrations.view' },
  { id: 'settings', label: 'Business Setup', icon: '◈', group: 'Setup', perm: 'workspace.view' },
  { id: 'workspace', label: 'Workspace Settings', icon: '⚙', group: 'Setup', perm: 'workspace.view' },
  { id: 'account', label: 'Account Settings', icon: '☉', group: 'Setup', perm: 'workspace.view' },
]

const GROUPS = ['Overview', 'Marketing', 'Conversations', 'Sales', 'Insights', 'Workspace', 'Setup']

const AUTH_MODES: AuthMode[] = ['login', 'signup', 'forgot', 'reset', 'verify', 'invite']

function Splash({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50">
      <div className="text-center">
        <span aria-hidden className="inline-block h-12 w-12 animate-pulse rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-2xl font-black leading-[3rem] text-white">✦</span>
        <p className="mt-3 text-sm font-medium text-zinc-500">{label}</p>
      </div>
    </div>
  )
}

function BrandRow() {
  return (
    <div className="flex items-center gap-2 px-2 pb-2.5">
      <span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-fuchsia-500 text-xs font-black text-white">✦</span>
      <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">Sellora AI</p>
    </div>
  )
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const view = useAim(s => s.view)
  const setView = useAim(s => s.setView)
  const pendingApprovals = useAim(s => s.approvals.filter(a => a.status === 'pending').length)
  const unread = useAim(s => s.conversations.reduce((n, c) => n + c.unread, 0))
  const pendingComments = useAim(s => s.comments.filter(c => c.status === 'pending').length)
  const badges = { approvals: pendingApprovals, unread, comments: pendingComments }
  const can = useSaas(s => s.can)
  const member = useSaas(s => s.currentMember())
  void member
  const workspace = useSaas(s => s.currentWorkspace())

  return (
    <nav aria-label="Main navigation" className="flex-1 space-y-4 overflow-y-auto px-3 py-2 [scrollbar-width:thin]">
      {workspace && (
        <div className="rounded-xl bg-white/5 p-2.5 text-[11px] leading-snug text-zinc-400">
          <span className="font-bold text-zinc-200">✦ {workspace.businessName}</span> — your AI employee works only inside this workspace, under your role&apos;s permissions.
        </div>
      )}
      {GROUPS.map(group => {
        const items = NAV.filter(n => n.group === group && (!n.perm || can(n.perm)))
        if (items.length === 0) return null
        return (
          <div key={group}>
            <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">{group}</p>
            <ul className="space-y-0.5">
              {items.map(item => {
                const count = item.badge ? badges[item.badge] : 0
                return (
                  <li key={item.id}>
                    <button
                      onClick={() => { setView(item.id); onNavigate?.() }}
                      aria-current={view === item.id ? 'page' : undefined}
                      className={cn(
                        'group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium transition',
                        view === item.id
                          ? 'bg-violet-600/20 text-white ring-1 ring-inset ring-violet-500/40'
                          : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
                      )}
                    >
                      <span aria-hidden className={cn('w-4 text-center text-[13px]', view === item.id ? 'text-violet-300' : 'text-zinc-500 group-hover:text-zinc-300')}>{item.icon}</span>
                      <span className="flex-1 truncate">{item.label}</span>
                      {count > 0 && (
                        <span className={cn(
                          'rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none',
                          item.badge === 'approvals' ? 'bg-amber-400/90 text-amber-950' : 'bg-rose-500 text-white'
                        )}>{count}</span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

function SidebarFooter() {
  const setView = useAim(s => s.setView)
  const profile = useAim(s => s.profile)
  return (
    <div className="border-t border-white/10 p-3">
      <button onClick={() => setView('agent')} className="mb-2 flex w-full items-center gap-2 rounded-lg bg-gradient-to-r from-violet-600/20 to-fuchsia-600/20 px-2.5 py-2 text-left ring-1 ring-inset ring-violet-500/30 transition hover:from-violet-600/30 hover:to-fuchsia-600/30">
        <span aria-hidden className="relative flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-xs font-bold text-white">
          ✦<span aria-hidden className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-zinc-950" />
        </span>
        <span className="leading-tight">
          <span className="block text-xs font-bold text-white">Your AI employee</span>
          <span className="block text-[10px] text-emerald-400">online · working now</span>
        </span>
      </button>
      <p className="px-1 text-[10px] text-zinc-500">Working for <span className="font-semibold text-zinc-300">{profile.name}</span></p>
    </div>
  )
}

function Topbar({ onOpenMobile }: { onOpenMobile: () => void }) {
  const setView = useAim(s => s.setView)
  const can = useSaas(s => s.can)
  const [q, setQ] = useState('')
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <Button variant="outline" size="icon" className="lg:hidden" onClick={onOpenMobile} aria-label="Open navigation menu">
        ☰
      </Button>
      <div className="hidden flex-1 md:block"><CommandPalette /></div>
      <form
        className="flex flex-1 items-center gap-2 md:hidden"
        onSubmit={e => { e.preventDefault(); if (q.trim()) { setView('agent'); window.dispatchEvent(new CustomEvent('aim-command', { detail: q })); setQ('') } }}
      >
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Ask your AI employee…"
          aria-label="Ask your AI employee"
          className="h-9 w-full rounded-lg border bg-muted/50 px-3 text-sm outline-none focus:border-violet-400"
        />
      </form>
      <div className="flex items-center gap-2">
        <NotificationBell />
        {can('ai.view') && (
          <button onClick={() => setView('approvals')} className="relative rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-50" aria-label="Pending approvals">
            ✓ Approvals
          </button>
        )}
        <UserMenu />
      </div>
    </header>
  )
}

const VIEW_TITLES: Record<ViewId, { title: string; sub: string }> = {
  landing: { title: 'Landing', sub: '' },
  dashboard: { title: 'Dashboard', sub: 'What your AI employee did today' },
  agent: { title: 'AI Command Center', sub: 'One place to command your AI employee' },
  social: { title: 'Social Media', sub: 'Your AI-managed social presence' },
  studio: { title: 'Content Studio', sub: 'AI content, images & publishing' },
  ads: { title: 'Ads Manager', sub: 'AI-managed advertising' },
  inbox: { title: 'Unified Inbox', sub: 'Instagram DMs · Messenger · WhatsApp · Web chat' },
  whatsapp: { title: 'WhatsApp Sales', sub: 'AI selling on WhatsApp' },
  comments: { title: 'Comments', sub: 'AI-managed comments across platforms' },
  leads: { title: 'Leads', sub: 'AI-qualified pipeline' },
  customers: { title: 'Customers', sub: 'Full customer intelligence' },
  products: { title: 'Products', sub: 'What your AI knows and sells' },
  orders: { title: 'Orders', sub: 'Every order, every channel' },
  followups: { title: 'Follow-up Engine', sub: 'Automated AI follow-ups that close' },
  analytics: { title: 'Analytics', sub: 'Unified numbers + AI insights' },
  approvals: { title: 'Approval Center', sub: 'Nothing ships without you' },
  integrations: { title: 'Integrations', sub: 'Connect your channels' },
  settings: { title: 'Business Setup', sub: 'Teach the AI about your business' },
  team: { title: 'Team', sub: 'Members, invitations and access scopes' },
  roles: { title: 'Roles & Permissions', sub: 'Granular access your AI also obeys' },
  audit: { title: 'Audit Logs', sub: 'Every human and AI action, on the record' },
  account: { title: 'Account Settings', sub: 'Your profile, security and sessions' },
  workspace: { title: 'Workspace Settings', sub: 'This workspace, its team, billing and API' },
  accounts: { title: 'Social Accounts', sub: 'Multi-account management across every platform' },
  calendar: { title: 'Content Calendar', sub: 'Month · Week · Day · List — drag to reschedule' },
  media: { title: 'Media Library', sub: 'Images, videos, generated creatives & brand assets' },
  inventory: { title: 'Inventory Center', sub: 'Stock health across products, variants and warehouses' },
  workspaces: { title: 'All Workspaces', sub: 'Every business you own or collaborate on' },
}

export function AppShell() {
  const view = useAim(s => s.view)
  const entered = useAim(s => s.entered)
  const hydrated = useSaas(s => s.hydrated)
  const switching = useSaas(s => s.switching)
  const authStatus = useSaas(s => s.authStatus)
  const currentUserId = useSaas(s => s.currentUserId)
  const currentWorkspaceId = useSaas(s => s.currentWorkspaceId)
  const currentUser = useSaas(s => s.currentUser())
  const currentWorkspace = useSaas(s => s.currentWorkspace())
  const workspacesOf = useSaas(s => s.workspacesOf)
  const switchWorkspace = useSaas(s => s.switchWorkspace)
  const setView = useAim(s => s.setView)

  // realtime: single socket while authenticated; re-joins the room on workspace switch
  useRealtime(authStatus === 'authenticated' && !!currentWorkspaceId)
  useEffect(() => {
    if (authStatus === 'unauthenticated' || authStatus === 'session_expired') disconnectRealtime()
  }, [authStatus])
  const [mobileOpen, setMobileOpen] = useState(false)
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const { toast } = useToast()

  // hash routing: auth screens are public, dashboard views are protected
  useEffect(() => {
    const apply = () => {
      const h = window.location.hash.replace(/^#\/?/, '') as string
      if (AUTH_MODES.includes(h as AuthMode)) { setAuthMode(h as AuthMode); return }
      if (useSaas.getState().authStatus !== 'authenticated') {
        // protected route requested while logged out → force login
        if (h && h !== 'landing') { setAuthMode('login'); window.location.hash = '#/login' }
        return
      }
      if (h && h !== 'landing') useAim.getState().enter()
      if (h && NAV.some(n => n.id === h)) useAim.getState().setView(h as ViewId)
    }
    apply()
    window.addEventListener('hashchange', apply)
    return () => window.removeEventListener('hashchange', apply)
  }, [])

  useEffect(() => {
    if (authStatus !== 'authenticated') return
    if (view === 'landing') { window.location.hash = ''; return }
    window.location.hash = `#/${view}`
  }, [view, authStatus])

  // quick command events from topbar
  useEffect(() => {
    const handler = (e: Event) => {
      const cmd = (e as CustomEvent).detail as string
      if (!cmd) return
      const parsed = useAim.getState().runCommand(cmd)
      if (parsed.refused) {
        toast({ title: '✦ AI needs permission', description: parsed.refused, variant: 'destructive' })
      } else {
        toast({ title: 'AI is on it', description: parsed.summary })
      }
    }
    window.addEventListener('aim-command', handler)
    return () => window.removeEventListener('aim-command', handler)
  }, [toast])

  // permission-denied events from the store-level guards (server-style enforcement)
  useEffect(() => {
    const handler = (e: Event) => {
      const { permission, action } = (e as CustomEvent).detail as { permission: string; action: string }
      toast({ title: `Permission required: ${permission}`, description: `"${action}" was blocked — your role doesn't allow it. The attempt was recorded in the audit log.`, variant: 'destructive' })
    }
    window.addEventListener('aim-denied', handler)
    return () => window.removeEventListener('aim-denied', handler)
  }, [toast])

  // server-side failures that aren't permission related (network, validation)
  useEffect(() => {
    const handler = (e: Event) => {
      const message = (e as CustomEvent).detail as string
      toast({ title: 'Change not saved', description: message || 'The server rejected the request — retry in a moment.', variant: 'destructive' })
    }
    window.addEventListener('aim-error', handler)
    return () => window.removeEventListener('aim-error', handler)
  }, [toast])

  // server-side failures that aren't permission related (network, validation)
  useEffect(() => {
    const handler = (e: Event) => {
      const message = (e as CustomEvent).detail as string
      toast({ title: 'Change not saved', description: message || 'The server rejected the request — retry in a moment.', variant: 'destructive' })
    }
    window.addEventListener('aim-error', handler)
    return () => window.removeEventListener('aim-error', handler)
  }, [toast])

  // server-side failures that aren't permission related (network, validation)
  useEffect(() => {
    const handler = (e: Event) => {
      const message = (e as CustomEvent).detail as string
      toast({ title: 'Change not saved', description: message || 'The server rejected the request — retry in a moment.', variant: 'destructive' })
    }
    window.addEventListener('aim-error', handler)
    return () => window.removeEventListener('aim-error', handler)
  }, [toast])

  // ensure the active workspace matches the session (and its data slice is loaded)
  useEffect(() => {
    if (authStatus !== 'authenticated' || !currentUserId) return
    const owned = workspacesOf(currentUserId)
    if (owned.length === 0) return
    const target = currentWorkspaceId && owned.some(w => w.id === currentWorkspaceId) ? currentWorkspaceId : owned[0].id
    switchWorkspace(target)
  }, [authStatus, currentUserId, currentWorkspaceId, workspacesOf, switchWorkspace])

  // authenticated users go straight to the dashboard, never the public landing
  useEffect(() => {
    if (authStatus === 'authenticated' && (view === 'landing' || !entered)) {
      useAim.getState().enter()
    }
  }, [authStatus, view, entered])

  const content = useMemo(() => {
    switch (view) {
      case 'landing': return <LandingView />
      case 'dashboard': return <DashboardView />
      case 'agent': return <AgentView />
      case 'social': return <SocialView />
      case 'studio': return <StudioView />
      case 'inbox': return <InboxView />
      case 'whatsapp': return <InboxView whatsappMode />
      case 'comments': return <CommentsView />
      case 'leads': return <LeadsView />
      case 'customers': return <CustomersView />
      case 'orders': return <OrdersView />
      case 'products': return <ProductsView />
      case 'followups': return <FollowUpsView />
      case 'ads': return <AdsView />
      case 'analytics': return <AnalyticsView />
      case 'approvals': return <ApprovalsView />
      case 'integrations': return <IntegrationsView />
      case 'settings': return <SettingsView />
      case 'team': return <TeamView />
      case 'roles': return <RolesView />
      case 'audit': return <AuditView />
      case 'account': return <AccountView />
      case 'workspace': return <WorkspaceSettingsView />
      case 'accounts': return <AccountsView />
      case 'calendar': return <CalendarView />
      case 'media': return <MediaView />
      case 'inventory': return <InventoryView />
      case 'workspaces': return <WorkspacesView />
      default: return <DashboardView />
    }
  }, [view])

  // ── auth gate ──────────────────────────────────────────────────────────────
  if (!hydrated) return <Splash label="Waking up your AI employee…" />
  if (authStatus === 'authenticating') return <Splash label="Signing you in…" />
  if (authStatus === 'authenticated' && switching) return <Splash label="Loading your workspace…" />

  if (authStatus === 'unauthenticated' || authStatus === 'session_expired') {
    const h = typeof window !== 'undefined' ? window.location.hash.replace(/^#\/?/, '') : ''
    const onAuthRoute = AUTH_MODES.includes(h as AuthMode) || view !== 'landing'
    // session_expired always lands on login; unauthenticated sees landing or the auth screen
    if (authStatus === 'session_expired' || onAuthRoute) {
      return (
        <>
          <AuthScreen key={`${authStatus}-${h}`} initialMode={authStatus === 'session_expired' ? 'login' : (AUTH_MODES.includes(h as AuthMode) ? (h as AuthMode) : authMode)} />
          <Toaster />
        </>
      )
    }
    return (
      <>
        <LandingView />
        <Toaster />
      </>
    )
  }

  // authenticated
  if (!currentUser) return <Splash label="Loading your session…" />
  const myWorkspaces = workspacesOf(currentUser.id)
  if (myWorkspaces.length === 0 || !currentWorkspace) return <OnboardingView />

  const meta = VIEW_TITLES[view]

  return (
    <div className="flex min-h-screen bg-zinc-50">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col bg-zinc-950 lg:flex" aria-label="Sidebar">
        <div className="border-b border-white/10 px-3 py-3">
          <BrandRow />
          <WorkspaceSwitcher />
        </div>
        <NavList />
        <SidebarFooter />
      </aside>

      {/* Mobile sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 border-0 bg-zinc-950 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-full flex-col">
            <div className="border-b border-white/10 px-3 py-3">
              <BrandRow />
              <WorkspaceSwitcher onNavigate={() => setMobileOpen(false)} />
            </div>
            <NavList onNavigate={() => setMobileOpen(false)} />
            <SidebarFooter />
          </div>
        </SheetContent>
      </Sheet>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <Topbar onOpenMobile={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-16 sm:px-6">
          {view !== 'dashboard' && (
            <div className="mb-5">
              <h1 className="text-2xl font-bold tracking-tight">{meta.title}</h1>
              <p className="text-sm text-muted-foreground">{meta.sub}</p>
            </div>
          )}
          {content}
        </main>
      </div>
      <Toaster />
    </div>
  )
}

export { timeAgo }
