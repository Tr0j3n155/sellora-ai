'use client'

// ─── Workspace switcher (sidebar) + user menu (topbar) ───────────────────────

import React, { useMemo, useState } from 'react'
import { useSaas } from '@/lib/aim/saas'
import { PLANS } from '@/lib/aim/saas-types'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command'
import { WorkspaceFormFields } from './views/onboarding'
import { UserAvatar } from './views/saas-ui'
import { useAim } from '@/lib/aim/store'

type WorkspaceInput = { name: string; businessName: string; industry: string; country: string; currency: string; timezone: string; website: string; description: string }

const EMPTY_INPUT: WorkspaceInput = {
  name: '', businessName: '', industry: 'Beauty & Lifestyle', country: 'United Arab Emirates',
  currency: 'AED', timezone: 'Asia/Dubai', website: '', description: '',
}

function workspaceInitials(name: string) {
  return name.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()
}

export function WorkspaceSwitcher({ onNavigate }: { onNavigate?: () => void }) {
  const workspace = useSaas(s => s.currentWorkspace())
  const allWorkspaces = useSaas(s => s.workspaces)
  const allMembers = useSaas(s => s.members)
  const currentUserId = useSaas(s => s.currentUserId)
  const myMembershipOf = useSaas(s => s.myMembershipOf)
  const switchWorkspace = useSaas(s => s.switchWorkspace)
  const setView = useAim(s => s.setView)
  const [open, setOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const workspaces = useMemo(() => {
    const ids = new Set(allMembers.filter(m => m.userId === currentUserId && m.status === 'active').map(m => m.workspaceId))
    return allWorkspaces.filter(w => ids.has(w.id))
  }, [allWorkspaces, allMembers, currentUserId])

  if (!workspace) return null

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-white/5" aria-label="Switch workspace">
            <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-black text-white shadow-lg" style={{ background: `linear-gradient(135deg, ${workspace.brandColor}, ${workspace.brandColor}99)` }}>
              {workspaceInitials(workspace.name)}
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-sm font-bold text-white">{workspace.name}</span>
              <span className="block text-[10px] font-medium uppercase tracking-wider text-violet-300">Sellora AI · switch</span>
            </span>
            <span aria-hidden className="text-zinc-500">▼</span>
          </button>
        </PopoverTrigger>
        <PopoverContent side="right" align="start" className="w-72 p-0">
          <Command>
            <CommandInput placeholder="Search workspaces…" />
            <CommandList>
              <CommandEmpty>No workspace found.</CommandEmpty>
              <CommandGroup heading="Your workspaces">
                {workspaces.map(ws => {
                  const member = myMembershipOf(ws.id)
                  const active = ws.id === workspace.id
                  return (
                    <CommandItem key={ws.id} value={ws.name} onSelect={() => {
                      if (!active) switchWorkspace(ws.id)
                      setOpen(false)
                    }} className="cursor-pointer">
                      <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-black text-white" style={{ background: `linear-gradient(135deg, ${ws.brandColor}, ${ws.brandColor}99)` }}>
                        {workspaceInitials(ws.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{ws.name}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">{ws.businessName} · {ws.industry}</span>
                      </span>
                      {member?.roleId === 'owner' && <Badge variant="outline" className="shrink-0 text-[9px]">owner</Badge>}
                      {active && <span aria-hidden className="ml-1 text-violet-600">✓</span>}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup>
                <CommandItem onSelect={() => { setOpen(false); setCreateOpen(true) }} className="cursor-pointer">
                  <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg border border-dashed text-zinc-400">+</span>
                  <span className="text-sm font-medium">Create workspace</span>
                </CommandItem>
                <CommandItem onSelect={() => { setOpen(false); setView('workspace'); onNavigate?.() }} className="cursor-pointer">
                  <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg border text-zinc-400">⚙</span>
                  <span className="text-sm font-medium">Workspace settings</span>
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
          <div className="border-t px-3 py-2 text-[10px] text-muted-foreground">Switching refreshes all dashboard data for the selected workspace.</div>
        </PopoverContent>
      </Popover>

      <CreateWorkspaceDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  )
}

export function CreateWorkspaceDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const createWorkspace = useSaas(s => s.createWorkspace)
  const [input, setInput] = useState<WorkspaceInput>(EMPTY_INPUT)

  const submit = () => {
    if (!input.name.trim() || !input.businessName.trim()) return
    createWorkspace({ ...input, name: input.name.trim(), businessName: input.businessName.trim() })
    setInput(EMPTY_INPUT)
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Create a new workspace</DialogTitle>
          <DialogDescription>Completely isolated: products, customers, conversations, social accounts, ads, team, billing and AI configuration all start fresh.</DialogDescription>
        </DialogHeader>
        <WorkspaceFormFields value={input} onChange={patch => setInput(v => ({ ...v, ...patch }))} compact />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!input.name.trim() || !input.businessName.trim()} className="bg-violet-600 text-white hover:bg-violet-500">Create workspace</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function UserMenu() {
  const user = useSaas(s => s.currentUser())
  const role = useSaas(s => { const m = s.currentMember(); return m ? s.memberRole(m) : undefined })
  const logout = useSaas(s => s.logout)
  const setView = useAim(s => s.setView)
  const workspace = useSaas(s => s.currentWorkspace())
  const sub = useSaas(s => s.subscriptionOf(s.currentWorkspaceId ?? ''))

  if (!user) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button aria-label="Account menu" className="rounded-full ring-offset-2 transition hover:ring-2 hover:ring-violet-300">
          <UserAvatar user={user} size="sm" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>
          <p className="text-sm font-bold">{user.name}</p>
          <p className="text-xs font-normal text-muted-foreground">{user.email}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {role?.name ?? '—'} in {workspace?.name ?? 'no workspace'} · {PLANS.find(p => p.id === sub.plan)?.name} plan
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setView('account')}>👤 Account settings</DropdownMenuItem>
        <DropdownMenuItem onClick={() => setView('workspace')}>⚙ Workspace settings</DropdownMenuItem>
        <DropdownMenuItem onClick={() => setView('audit')}>☰ Audit log</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => logout()}>↩ Log out</DropdownMenuItem>
        <DropdownMenuItem onClick={() => logout(true)} className="text-rose-600 focus:text-rose-600">Log out of all devices</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
