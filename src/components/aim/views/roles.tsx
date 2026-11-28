'use client'

// ─── Roles & Permissions: preset roles, custom role builder, permission matrix ─

import React, { useMemo, useState } from 'react'
import { useSaas } from '@/lib/aim/saas'
import { PERMISSION_GROUPS, PRESET_ROLES, type Role } from '@/lib/aim/saas-types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Card, CardContent } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { RoleName } from './saas-ui'
import { useCan } from './saas-ui'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'

// ─── Permission checkbox builder ─────────────────────────────────────────────

function PermissionPicker({ selected, onChange }: { selected: string[]; onChange: (perms: string[]) => void }) {
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter(p => p !== id) : [...selected, id])
  const toggleGroup = (group: string) => {
    const ids = PERMISSION_GROUPS.find(g => g.group === group)!.perms.map(p => p.id)
    const allOn = ids.every(id => selected.includes(id))
    onChange(allOn ? selected.filter(p => !ids.includes(p)) : [...new Set([...selected, ...ids])])
  }
  return (
    <div className="space-y-4">
      {PERMISSION_GROUPS.map(g => {
        const ids = g.perms.map(p => p.id)
        const all = ids.every(id => selected.includes(id))
        const some = ids.some(id => selected.includes(id))
        return (
          <div key={g.group} className="rounded-xl border p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">{g.group}</p>
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-violet-600">
                <Checkbox checked={all} onCheckedChange={() => toggleGroup(g.group)} aria-label={`Toggle all ${g.group} permissions`} />
                All
              </label>
            </div>
            <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
              {g.perms.map(p => (
                <label key={p.id} className="flex cursor-pointer items-center gap-2 text-[13px]">
                  <Checkbox checked={selected.includes(p.id)} onCheckedChange={() => toggle(p.id)} aria-label={p.label} />
                  <span className={cn(selected.includes(p.id) ? 'font-medium text-zinc-800' : 'text-zinc-500')}>{p.label}</span>
                  <code className="ml-auto hidden text-[10px] text-zinc-300 lg:inline">{p.id}</code>
                </label>
              ))}
            </div>
            {some && !all && <p className="mt-2 text-[10px] text-amber-600">Partially selected</p>}
          </div>
        )
      })}
    </div>
  )
}

function PermissionSummary({ selected, name }: { selected: string[]; name: string }) {
  return (
    <div className="rounded-xl bg-zinc-950 p-4 text-zinc-100">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-violet-300">Summary before saving</p>
      <p className="mt-1 text-sm font-bold">Role: {name || '(unnamed)'}</p>
      <p className="mt-0.5 text-xs text-zinc-400">{selected.length} of {PERMISSION_GROUPS.reduce((n, g) => n + g.perms.length, 0)} permissions granted</p>
      <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-xs">
        {PERMISSION_GROUPS.map(g => {
          const on = g.perms.filter(p => selected.includes(p.id))
          return (
            <div key={g.group} className="flex items-center justify-between gap-2">
              <span className="text-zinc-300">{g.group}</span>
              <span className={cn('font-medium', on.length === 0 ? 'text-zinc-600' : on.length === g.perms.length ? 'text-emerald-400' : 'text-amber-300')}>
                {on.length === 0 ? 'No access' : on.length === g.perms.length ? 'Full access' : `${on.length}/${g.perms.length}`}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─── Role editor dialog ──────────────────────────────────────────────────────

function RoleEditor({ editing, onClose }: { editing: Role | 'new'; onClose: () => void }) {
  const workspace = useSaas(s => s.currentWorkspace())
  const createRole = useSaas(s => s.createRole)
  const updateRole = useSaas(s => s.updateRole)
  const { toast } = useToast()
  const isNew = editing === 'new'
  const [name, setName] = useState(isNew ? '' : (editing as Role).name)
  const [description, setDescription] = useState(isNew ? '' : (editing as Role).description)
  const [permissions, setPermissions] = useState<string[]>(isNew ? ['workspace.view'] : [...(editing as Role).permissions])

  if (!workspace) return null

  const submit = async () => {
    const r = isNew
      ? await createRole(workspace.id, { name, description, permissions })
      : await updateRole(workspace.id, (editing as Role).id, { name, description, permissions })
    if (r.ok) {
      toast({ title: isNew ? 'Role created' : 'Role updated', description: `${name} · ${permissions.length} permissions` })
      onClose()
    } else {
      toast({ title: 'Could not save role', description: r.error === 'denied' ? 'You need the roles.create / roles.update permission.' : r.error, variant: 'destructive' })
    }
  }

  return (
    <Dialog open onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{isNew ? 'Create custom role' : `Edit role: ${name}`}</DialogTitle>
          <DialogDescription>Pick granular permissions. The AI employee respects these too — it refuses actions a member isn&apos;t allowed to take.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5 md:grid-cols-[1fr_260px]">
          <ScrollArea className="max-h-[52vh] pr-2">
            <div className="mb-4 space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="role-name">Role name *</Label>
                <Input id="role-name" placeholder="e.g. Sales Manager" value={name} onChange={e => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="role-desc">Description</Label>
                <Textarea id="role-desc" rows={2} placeholder="What is this role for?" value={description} onChange={e => setDescription(e.target.value)} />
              </div>
            </div>
            <PermissionPicker selected={permissions} onChange={setPermissions} />
          </ScrollArea>
          <div className="md:sticky md:top-0 md:self-start">
            <PermissionSummary selected={permissions} name={name} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!name.trim()} className="bg-violet-600 text-white hover:bg-violet-500">
            {isNew ? 'Create role' : 'Save changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── View ────────────────────────────────────────────────────────────────────

export function RolesView() {
  const workspace = useSaas(s => s.currentWorkspace())
  const allMembers = useSaas(s => s.members)
  const currentWsId = useSaas(s => s.currentWorkspaceId)
  const members = useMemo(() => allMembers.filter(m => m.workspaceId === currentWsId), [allMembers, currentWsId])
  const deleteRole = useSaas(s => s.deleteRole)
  const canManage = useCan('roles.create')
  const canDelete = useCan('roles.delete')
  const { toast } = useToast()
  const [editor, setEditor] = useState<Role | 'new' | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)

  if (!workspace) return null
  const memberCountFor = (roleId: string) => members.filter(m => m.roleId === roleId).length

  const customRoles = workspace.customRoles

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Predefined roles cover the common team shapes. Create custom roles for anything else — every permission is checked server-side too, and the AI employee obeys them.
        </p>
        <Button size="sm" disabled={!canManage} title={canManage ? undefined : 'Requires roles.create permission'} onClick={() => setEditor('new')} className="bg-violet-600 text-white hover:bg-violet-500">
          + Create custom role
        </Button>
      </div>

      {/* Preset roles */}
      <div>
        <h2 className="mb-2.5 text-xs font-bold uppercase tracking-widest text-zinc-400">Predefined roles</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {PRESET_ROLES.map(role => {
            const count = memberCountFor(role.id)
            const isOpen = expanded === role.id
            return (
              <Card key={role.id} className={cn('transition', isOpen && 'ring-2 ring-violet-300')}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="flex items-center gap-1.5 font-bold"><RoleName roleId={role.id} /></p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{role.description}</p>
                    </div>
                    <Badge variant="outline" className="shrink-0 text-[10px]">{count} member{count === 1 ? '' : 's'}</Badge>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {(isOpen ? role.permissions : role.permissions.slice(0, 6)).map(p => (
                      <Badge key={p} variant="secondary" className="text-[10px] font-normal">{p}</Badge>
                    ))}
                    {!isOpen && role.permissions.length > 6 && (
                      <Badge variant="secondary" className="text-[10px]">+{role.permissions.length - 6} more</Badge>
                    )}
                  </div>
                  <Button size="sm" variant="ghost" className="mt-2 h-7 px-2 text-xs text-violet-600" onClick={() => setExpanded(isOpen ? null : role.id)}>
                    {isOpen ? 'Show less' : `View all ${role.permissions.length} permissions`}
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>

      {/* Custom roles */}
      <div>
        <h2 className="mb-2.5 text-xs font-bold uppercase tracking-widest text-zinc-400">Custom roles ({customRoles.length})</h2>
        {customRoles.length === 0 ? (
          <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">
            No custom roles yet. Create one to fit your exact team structure — for example an &ldquo;Atelier Reporter&rdquo; with read-only inventory access.
          </CardContent></Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {customRoles.map(role => {
              const count = memberCountFor(role.id)
              const isOpen = expanded === role.id
              return (
                <Card key={role.id} className={cn('border-fuchsia-200', isOpen && 'ring-2 ring-fuchsia-300')}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="flex items-center gap-1.5 font-bold"><RoleName roleId={role.id} /></p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{role.description}</p>
                      </div>
                      <Badge variant="outline" className="shrink-0 border-fuchsia-300 text-[10px] text-fuchsia-600">{count} member{count === 1 ? '' : 's'}</Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {(isOpen ? role.permissions : role.permissions.slice(0, 6)).map(p => (
                        <Badge key={p} variant="secondary" className="text-[10px] font-normal">{p}</Badge>
                      ))}
                      {!isOpen && role.permissions.length > 6 && (
                        <Badge variant="secondary" className="text-[10px]">+{role.permissions.length - 6} more</Badge>
                      )}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-fuchsia-600" onClick={() => setExpanded(isOpen ? null : role.id)}>
                        {isOpen ? 'Show less' : 'View permissions'}
                      </Button>
                      {canManage && (
                        <Button size="sm" variant="outline" className="h-7" onClick={() => setEditor(role)}>Edit</Button>
                      )}
                      {canDelete && (
                        <Button size="sm" variant="ghost" className="h-7 text-rose-600" disabled={count > 0} title={count > 0 ? 'Reassign members before deleting' : undefined}
                          onClick={async () => {
                            const r = await deleteRole(workspace.id, role.id)
                            toast({ title: r.ok ? 'Role deleted' : 'Could not delete role', description: r.error === 'in_use' ? 'This role is assigned to members.' : undefined, variant: r.ok ? 'default' : 'destructive' })
                          }}>
                          Delete
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {editor && <RoleEditor editing={editor} onClose={() => setEditor(null)} />}
    </div>
  )
}
