'use client'

// ─── Command palette (⌘K) · global search + quick actions ───────────────────

import React, { useEffect, useMemo, useState } from 'react'
import { useAim, type ViewId } from '@/lib/aim/store'
import { useSaas } from '@/lib/aim/saas'
import { fmtAed } from '@/lib/aim/engine'
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command'
import type { Customer } from '@/lib/aim/types'

interface Action { id: string; label: string; hint?: string; view?: ViewId; run?: () => void; perm?: string }

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const setView = useAim(s => s.setView)
  const store = useAim()
  const saas = useSaas()
  const can = useSaas(s => s.can)

  // ⌘K / Ctrl+K opens the palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(o => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const customers = useAim(s => s.customers)
  const products = useAim(s => s.products)
  const orders = useAim(s => s.orders)
  const conversations = useAim(s => s.conversations)
  const content = useAim(s => s.content)
  const campaigns = useAim(s => s.campaigns)

  const actions: Action[] = useMemo(() => [
    { id: 'a-post', label: 'Create post', hint: 'Content Studio', view: 'studio', perm: 'content.view' },
    { id: 'a-campaign', label: 'Create campaign', hint: 'Ads · 8-step builder', view: 'ads', perm: 'ads.view' },
    { id: 'a-plan', label: 'Create content plan for next week', hint: 'AI planner', view: 'calendar', perm: 'content.view' },
    { id: 'a-product', label: 'Add product', hint: 'Products · edit knowledge', view: 'products', perm: 'products.view' },
    { id: 'a-automation', label: 'Create automation', hint: 'Follow-up Engine', view: 'followups', perm: 'automations.view' },
    { id: 'a-invite', label: 'Invite member', hint: 'Team', view: 'team', perm: 'members.view' },
    { id: 'a-inbox', label: 'Open inbox', hint: 'Unified Inbox', view: 'inbox', perm: 'conversations.view' },
    { id: 'a-analytics', label: 'View analytics', hint: 'Analytics Center', view: 'analytics', perm: 'analytics.view' },
    { id: 'a-approvals', label: 'Review approvals', hint: 'Approval Center', view: 'approvals', perm: 'ai.view' },
    { id: 'a-ws', label: 'Switch workspace', hint: 'All Workspaces', view: 'workspaces', perm: 'workspace.view' },
  ], [])

  const go = (view: ViewId) => { setView(view); setOpen(false) }

  const run = (action: Action) => {
    if (action.view) go(action.view)
    action.run?.()
  }

  const filterText = (q: string) => q.trim().toLowerCase()

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="hidden items-center gap-2 rounded-lg border bg-muted/50 px-3 py-1.5 text-left text-sm text-muted-foreground transition hover:border-violet-300 hover:bg-violet-50 md:flex"
        aria-label="Open command palette"
      >
        <span aria-hidden className="text-violet-600">⌘</span>
        <span className="truncate">Search or run a command…</span>
        <kbd className="ml-auto rounded border bg-background px-1.5 text-[10px] font-semibold">⌘K</kbd>
      </button>
      <button
        onClick={() => setOpen(true)}
        className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold md:hidden"
        aria-label="Search"
      >⌘</button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search customers, leads, orders, content… or type a command" />
        <CommandList>
          <CommandEmpty>Nothing found — try a different search.</CommandEmpty>

          <CommandGroup heading="Quick actions">
            {actions.filter(a => !a.perm || can(a.perm)).map(a => (
              <CommandItem key={a.id} value={`${a.label} ${a.hint ?? ''}`} onSelect={() => run(a)} className="cursor-pointer">
                <span aria-hidden className="mr-2 text-violet-600">✦</span>
                <span className="flex-1">{a.label}</span>
                <span className="text-[10px] text-muted-foreground">{a.hint}</span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />

          <CommandGroup heading="Customers & leads">
            {customers.map((c: Customer) => (
              <CommandItem key={c.id} value={`${c.name} ${c.tags.join(' ')} ${c.location ?? ''} lead score ${c.leadScore}`} onSelect={() => { store.selectCustomer(c.id); go('customers') }} className="cursor-pointer">
                <span aria-hidden className="mr-2 h-2 w-2 rounded-full" style={{ background: c.avatarColor }} />
                <span className="flex-1">{c.name} <span className="text-[10px] text-muted-foreground">· {c.stage} · score {c.leadScore}</span></span>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Products">
            {products.map(p => (
              <CommandItem key={p.id} value={`${p.name} ${p.category} ${p.sku ?? ''}`} onSelect={() => { store.selectProduct(p.id); go('products') }} className="cursor-pointer">
                <span aria-hidden className="mr-2">{p.motif}</span>
                <span className="flex-1">{p.name} <span className="text-[10px] text-muted-foreground">· {fmtAed(p.price)}</span></span>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Orders">
            {orders.slice(0, 6).map(o => (
              <CommandItem key={o.id} value={`${o.id} ${store.customers.find(c => c.id === o.customerId)?.name ?? ''}`} onSelect={() => go('orders')} className="cursor-pointer">
                <span aria-hidden className="mr-2">▤</span>
                <span className="flex-1">{o.id} <span className="text-[10px] text-muted-foreground">· {fmtAed(o.total)} · {o.status}</span></span>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Conversations">
            {conversations.slice(0, 6).map(cv => {
              const cust = store.customers.find(c => c.id === cv.customerId)
              return (
                <CommandItem key={cv.id} value={`${cust?.name ?? ''} ${cv.channel}`} onSelect={() => { store.selectConversation(cv.id); go('inbox') }} className="cursor-pointer">
                  <span aria-hidden className="mr-2">✉</span>
                  <span className="flex-1">{cust?.name} <span className="text-[10px] text-muted-foreground">· {cv.channel} · {cv.status}</span></span>
                </CommandItem>
              )
            })}
          </CommandGroup>

          <CommandGroup heading="Content">
            {content.slice(0, 5).map(c => (
              <CommandItem key={c.id} value={`${c.title} ${c.status}`} onSelect={() => go('social')} className="cursor-pointer">
                <span aria-hidden className="mr-2">◐</span>
                <span className="flex-1">{c.title} <span className="text-[10px] text-muted-foreground">· {c.status}</span></span>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandGroup heading="Campaigns">
            {campaigns.map(c => (
              <CommandItem key={c.id} value={`${c.name} ${c.status}`} onSelect={() => go('ads')} className="cursor-pointer">
                <span aria-hidden className="mr-2">◎</span>
                <span className="flex-1">{c.name} <span className="text-[10px] text-muted-foreground">· {c.status}</span></span>
              </CommandItem>
            ))}
          </CommandGroup>

          {saas.currentWorkspace() && (
            <>
              <CommandSeparator />
              <CommandGroup heading="AI command">
                <CommandItem
                  value="ask ai"
                  onSelect={() => {
                    const input = window.prompt('Ask your AI employee…') ?? ''
                    if (input.trim()) {
                      go('agent')
                      window.dispatchEvent(new CustomEvent('aim-command', { detail: input }))
                    }
                  }}
                  className="cursor-pointer"
                >
                  <span aria-hidden className="mr-2 text-violet-600">✦</span>
                  <span className="flex-1">Ask your AI employee to do something…</span>
                </CommandItem>
              </CommandGroup>
            </>
          )}
        </CommandList>
      </CommandDialog>
    </>
  )
}
