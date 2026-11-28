'use client'

// ─── Team / Members view: invite, roles, status, assignments ─────────────────

import React, { useMemo, useState } from 'react'
import { useSaas } from '@/lib/aim/saas'
import { PRESET_ROLE_OPTIONS, resolveRole, type WorkspaceMember } from '@/lib/aim/saas-types'
import { timeAgo } from '@/lib/aim/engine'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent } from '@/components/ui/card'
import { UserAvatar, InviteStatusBadge, MemberStatusBadge, RoleName, memberUser, useCan } from './saas-ui'
import { useToast } from '@/hooks/use-toast'

function InviteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const workspace = useSaas(s => s.currentWorkspace())
  const inviteMember = useSaas(s => s.inviteMember)
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [roleId, setRoleId] = useState('sales_agent')

  if (!workspace) return null
  const roleOptions = [...PRESET_ROLE_OPTIONS, ...workspace.customRoles]

  const submit = async () => {
    const r = await inviteMember(workspace.id, { email, name, roleId })
    if (r.ok) {
      toast({ title: 'Invitation sent', description: `${email} will receive an invite to join ${workspace.name}.` })
      setEmail(''); setName(''); onClose()
    } else {
      toast({ title: 'Could not invite', description: r.error === 'pending_exists' ? 'This email already has a pending invitation.' : r.error === 'already_member' ? 'This email is already a member.' : 'You need the members.invite permission.', variant: 'destructive' })
    }
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a team member</DialogTitle>
          <DialogDescription>They&apos;ll receive an invitation email valid for 7 days.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="inv-email">Email *</Label>
            <Input id="inv-email" type="email" placeholder="teammate@business.com" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inv-name">Name</Label>
            <Input id="inv-name" placeholder="Their full name" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={roleId} onValueChange={setRoleId}>
              <SelectTrigger aria-label="Role"><SelectValue /></SelectTrigger>
              <SelectContent>
                {roleOptions.map(r => <SelectItem key={r.id} value={r.id}>{r.name}{r.preset ? '' : ' (custom)'}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{roleOptions.find(r => r.id === roleId)?.description}</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!email.includes('@')} className="bg-violet-600 text-white hover:bg-violet-500">Send invitation</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function MemberDetailDialog({ member, onClose }: { member: WorkspaceMember; onClose: () => void }) {
  const users = useSaas(s => s.users)
  const workspace = useSaas(s => s.currentWorkspace())
  const updateMember = useSaas(s => s.updateMember)
  const removeMember = useSaas(s => s.removeMember)
  const memberRole = useSaas(s => s.memberRole)
  const { toast } = useToast()
  const [confirmRemove, setConfirmRemove] = useState(false)
  const user = memberUser(users, member)
  const role = memberRole(member)
  if (!workspace) return null
  const isOwner = member.roleId === 'owner'
  const roleOptions = [...PRESET_ROLE_OPTIONS, ...workspace.customRoles]

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <UserAvatar user={user} size="lg" />
            <span>
              {user?.name}
              <span className="block text-xs font-normal text-muted-foreground">{user?.email}{user?.jobTitle ? ` · ${user.jobTitle}` : ''}</span>
            </span>
          </DialogTitle>
          <DialogDescription>Member since {new Date(member.joinedAt).toLocaleDateString()} · Last active {timeAgo(member.lastActiveAt)}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-xl border p-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Role</p>
              <p className="mt-0.5 text-sm"><RoleName roleId={member.roleId} /></p>
            </div>
            {!isOwner && (
              <Select value={member.roleId} onValueChange={async v => {
                const r = await updateMember(member.id, { roleId: v })
                toast({ title: r.ok ? 'Role updated' : 'Could not update role', description: r.ok ? `${user?.name} is now ${resolveRole(v, workspace)?.name}.` : 'Permission denied or invalid change.', variant: r.ok ? 'default' : 'destructive' })
              }}>
                <SelectTrigger className="w-44" aria-label="Change role"><SelectValue /></SelectTrigger>
                <SelectContent>{roleOptions.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent>
              </Select>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border p-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Access scope</p>
              <p className="mt-0.5 text-sm">{member.assignedOnly ? 'Assigned resources only' : 'All workspace resources'}</p>
              <p className="text-[11px] text-muted-foreground">Restrict this member to leads, customers & conversations assigned to them.</p>
            </div>
            {!isOwner && (
              <Switch checked={member.assignedOnly} onCheckedChange={async v => {
                const r = await updateMember(member.id, { assignedOnly: v })
                if (!r.ok) toast({ title: 'Permission denied', variant: 'destructive' })
              }} aria-label="Restrict to assigned resources" />
            )}
          </div>

          <div className="rounded-xl border p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Status</p>
            <div className="mt-1.5 flex items-center gap-2">
              <MemberStatusBadge status={member.status} />
              {!isOwner && (
                <Button size="sm" variant={member.status === 'active' ? 'outline' : 'default'}
                  onClick={async () => {
                    const r = await updateMember(member.id, { status: member.status === 'active' ? 'suspended' : 'active' })
                    if (!r.ok) toast({ title: 'Permission denied', variant: 'destructive' })
                  }}>
                  {member.status === 'active' ? 'Suspend member' : 'Reactivate'}
                </Button>
              )}
            </div>
          </div>

          <div className="rounded-xl border p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Permissions ({role?.permissions.length ?? 0})</p>
            <div className="mt-1.5 flex max-h-28 flex-wrap gap-1 overflow-y-auto">
              {role?.permissions.map(p => <Badge key={p} variant="outline" className="text-[10px] font-normal">{p}</Badge>)}
            </div>
          </div>
        </div>

        <DialogFooter className="items-center gap-2">
          {!isOwner && (
            confirmRemove ? (
              <span className="flex items-center gap-2">
                <span className="text-xs text-rose-600">Remove {user?.name} from this workspace?</span>
                <Button size="sm" variant="destructive" onClick={async () => {
                  const r = await removeMember(member.id)
                  toast({ title: r.ok ? 'Member removed' : 'Could not remove member', variant: r.ok ? 'default' : 'destructive' })
                  if (r.ok) onClose()
                }}>Confirm</Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmRemove(false)}>Cancel</Button>
              </span>
            ) : (
              <Button variant="destructive" onClick={() => setConfirmRemove(true)}>Remove member</Button>
            )
          )}
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function TeamView() {
  const workspace = useSaas(s => s.currentWorkspace())
  const currentWsId = useSaas(s => s.currentWorkspaceId)
  const allMembers = useSaas(s => s.members)
  const members = useMemo(() => allMembers.filter(m => m.workspaceId === currentWsId), [allMembers, currentWsId])
  const allInvitations = useSaas(s => s.invitations)
  const invitations = useMemo(() => allInvitations.filter(i => i.workspaceId === currentWsId), [allInvitations, currentWsId])
  const users = useSaas(s => s.users)
  const resendInvitation = useSaas(s => s.resendInvitation)
  const revokeInvitation = useSaas(s => s.revokeInvitation)
  const simulateInvitationAccept = useSaas(s => s.simulateInvitationAccept)
  const canInvite = useCan('members.invite')
  const { toast } = useToast()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)

  if (!workspace) return null
  const detail = members.find(m => m.id === detailId)

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
            <div>
              <h2 className="text-sm font-bold">Members ({members.length})</h2>
              <p className="text-xs text-muted-foreground">People with access to {workspace.name}. Roles control what they can see and do.</p>
            </div>
            <Button size="sm" onClick={() => setInviteOpen(true)} disabled={!canInvite} title={canInvite ? undefined : 'Requires members.invite permission'} className="bg-violet-600 text-white hover:bg-violet-500">
              + Invite member
            </Button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wider text-zinc-400">
                  <th className="px-4 py-2.5 font-semibold">Member</th>
                  <th className="px-4 py-2.5 font-semibold">Role</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Access scope</th>
                  <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Last active</th>
                  <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">Joined</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {members.map(m => {
                  const u = memberUser(users, m)
                  return (
                    <tr key={m.id} className="border-b last:border-0 hover:bg-zinc-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar user={u} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{u?.name} {m.roleId === 'owner' && <span className="ml-1 text-[10px] font-bold uppercase text-violet-600">Owner</span>}</p>
                            <p className="truncate text-xs text-muted-foreground">{u?.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[13px]"><RoleName roleId={m.roleId} /></td>
                      <td className="px-4 py-3"><MemberStatusBadge status={m.status} /></td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{m.assignedOnly ? 'Assigned only' : 'Full workspace'}</td>
                      <td className="hidden px-4 py-3 text-xs text-muted-foreground md:table-cell">{timeAgo(m.lastActiveAt)}</td>
                      <td className="hidden px-4 py-3 text-xs text-muted-foreground lg:table-cell">{new Date(m.joinedAt).toLocaleDateString()}</td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => setDetailId(m.id)}>View</Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="border-b p-4">
            <h2 className="text-sm font-bold">Invitations ({invitations.length})</h2>
            <p className="text-xs text-muted-foreground">Invitation flow: owner sends → member receives → accepts → account linked → member joins.</p>
          </div>
          {invitations.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">No invitations yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-[11px] uppercase tracking-wider text-zinc-400">
                    <th className="px-4 py-2.5 font-semibold">Email</th>
                    <th className="px-4 py-2.5 font-semibold">Role</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Invited by</th>
                    <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">Expires</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {invitations.map(inv => (
                    <tr key={inv.id} className="border-b last:border-0 hover:bg-zinc-50">
                      <td className="px-4 py-3">
                        <p className="font-medium">{inv.name || inv.email}</p>
                        <p className="text-xs text-muted-foreground">{inv.email}</p>
                      </td>
                      <td className="px-4 py-3 text-[13px]"><RoleName roleId={inv.roleId} /></td>
                      <td className="px-4 py-3"><InviteStatusBadge status={inv.status} /></td>
                      <td className="hidden px-4 py-3 text-xs text-muted-foreground md:table-cell">Owner</td>
                      <td className="hidden px-4 py-3 text-xs text-muted-foreground lg:table-cell">{inv.status === 'pending' ? new Date(inv.expiresAt).toLocaleDateString() : '—'}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {inv.status === 'pending' && (
                            <>
                              <Button size="sm" variant="outline" onClick={async () => { const r = await simulateInvitationAccept(inv.id); toast({ title: r.ok ? 'Invitation accepted (simulated)' : 'Failed', description: r.ok ? `${inv.email} joined ${workspace.name}.` : r.error, variant: r.ok ? 'default' : 'destructive' }) }}>Simulate accept</Button>
                              <Button size="sm" variant="outline" onClick={() => resendInvitation(inv.id)}>Resend</Button>
                              <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700" onClick={() => revokeInvitation(inv.id)}>Revoke</Button>
                            </>
                          )}
                          {(inv.status === 'expired' || inv.status === 'revoked') && (
                            <Button size="sm" variant="outline" onClick={() => resendInvitation(inv.id)}>Re-invite</Button>
                          )}
                          {inv.status === 'accepted' && <span className="text-xs text-muted-foreground">Joined ✓</span>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        ✦ Demo tip: use <span className="font-semibold">Simulate accept</span> to act as the invited member joining this workspace, or share the invite code via the Login screen&apos;s <span className="font-semibold">&ldquo;Have an invite code?&rdquo;</span> flow.
      </p>

      {inviteOpen && <InviteDialog open onClose={() => setInviteOpen(false)} />}
      {detail && <MemberDetailDialog member={detail} onClose={() => setDetailId(null)} />}
    </div>
  )
}
