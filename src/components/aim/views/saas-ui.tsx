'use client'

// ─── Shared SaaS UI primitives used by Team / Roles / Settings views ─────────

import React from 'react'
import { useSaas } from '@/lib/aim/saas'
import { PRESET_ROLES, resolveRole } from '@/lib/aim/saas-types'
import type { Invitation, SaasUser, WorkspaceMember } from '@/lib/aim/saas-types'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export function useCurrentUserInfo() {
  const user = useSaas(s => s.currentUser())
  const member = useSaas(s => s.currentMember())
  const role = useSaas(s => {
    const m = s.currentMember()
    return m ? s.memberRole(m) : undefined
  })
  return { user, member, role }
}

export function useCan(permission: string): boolean {
  const can = useSaas(s => s.can)
  const member = useSaas(s => s.currentMember())
  void member
  return can(permission)
}

export function UserAvatar({ user, size = 'md' }: { user: SaasUser | undefined; size?: 'sm' | 'md' | 'lg' }) {
  const initials = (user?.name ?? '?').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()
  const sz = size === 'sm' ? 'h-7 w-7 text-[10px]' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-9 w-9 text-xs'
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-full font-bold text-white', sz)}
      style={{ background: `linear-gradient(135deg, ${user?.avatarColor ?? '#71717a'}, ${user?.avatarColor ?? '#71717a'}cc)` }}>
      {initials}
    </span>
  )
}

export function MemberStatusBadge({ status }: { status: WorkspaceMember['status'] }) {
  return status === 'active'
    ? <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Active</Badge>
    : <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100">Suspended</Badge>
}

export function InviteStatusBadge({ status }: { status: Invitation['status'] }) {
  const map: Record<Invitation['status'], string> = {
    pending: 'bg-amber-100 text-amber-700 hover:bg-amber-100',
    accepted: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100',
    expired: 'bg-zinc-200 text-zinc-600 hover:bg-zinc-200',
    revoked: 'bg-rose-100 text-rose-700 hover:bg-rose-100',
  }
  return <Badge className={cn('capitalize', map[status])}>{status}</Badge>
}

export function RoleName({ roleId }: { roleId: string }) {
  const workspace = useSaas(s => s.currentWorkspace())
  const role = workspace ? resolveRole(roleId, workspace) : undefined
  const preset = PRESET_ROLES.find(r => r.id === roleId)
  const name = role?.name ?? preset?.name ?? roleId
  const isCustom = !preset
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-medium">{name}</span>
      {roleId === 'owner' && <Badge variant="outline" className="border-violet-300 text-[10px] text-violet-600">system</Badge>}
      {isCustom && <Badge variant="outline" className="border-fuchsia-300 text-[10px] text-fuchsia-600">custom</Badge>}
    </span>
  )
}

export function memberUser(users: SaasUser[], member: WorkspaceMember): SaasUser | undefined {
  return users.find(u => u.id === member.userId)
}
