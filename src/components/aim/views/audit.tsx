'use client'

// ─── Organization-wide audit log: every human + AI action, filterable ────────

import React, { useMemo, useState } from 'react'
import { useSaas } from '@/lib/aim/saas'
import type { AuditCategory } from '@/lib/aim/saas-types'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { timeAgo } from '@/lib/aim/engine'
import { cn } from '@/lib/utils'

const CATEGORIES: (AuditCategory | 'all')[] = [
  'all', 'ai', 'auth', 'members', 'roles', 'products', 'orders', 'content', 'ads',
  'integrations', 'api_keys', 'billing', 'workspace', 'security',
]

const CAT_TINT: Record<string, string> = {
  ai: 'bg-violet-100 text-violet-700',
  auth: 'bg-zinc-200 text-zinc-700',
  members: 'bg-sky-100 text-sky-700',
  roles: 'bg-fuchsia-100 text-fuchsia-700',
  products: 'bg-amber-100 text-amber-700',
  orders: 'bg-emerald-100 text-emerald-700',
  content: 'bg-rose-100 text-rose-700',
  ads: 'bg-orange-100 text-orange-700',
  integrations: 'bg-teal-100 text-teal-700',
  api_keys: 'bg-lime-100 text-lime-700',
  billing: 'bg-yellow-100 text-yellow-800',
  workspace: 'bg-indigo-100 text-indigo-700',
  security: 'bg-red-100 text-red-700',
}

export function AuditView() {
  const allAudit = useSaas(s => s.audit)
  const wsId = useSaas(s => s.currentWorkspaceId)
  const audit = useMemo(() => allAudit.filter(a => a.workspaceId === wsId), [allAudit, wsId])
  const [category, setCategory] = useState<AuditCategory | 'all'>('all')
  const [result, setResult] = useState<'all' | 'success' | 'denied' | 'failure'>('all')
  const [actor, setActor] = useState<'all' | 'user' | 'ai'>('all')
  const [q, setQ] = useState('')

  const filtered = useMemo(() => audit.filter(e =>
    (category === 'all' || e.category === category) &&
    (result === 'all' || e.result === result) &&
    (actor === 'all' || e.actorType === actor) &&
    (!q.trim() || `${e.action} ${e.resource} ${e.actorName} ${e.detail ?? ''}`.toLowerCase().includes(q.toLowerCase())),
  ), [audit, category, result, actor, q])

  const aiCount = audit.filter(a => a.actorType === 'ai').length
  const deniedCount = audit.filter(a => a.result === 'denied').length

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-2xl font-black">{audit.length}</p><p className="text-xs text-muted-foreground">Events recorded in this workspace</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-2xl font-black text-violet-600">{aiCount}</p><p className="text-xs text-muted-foreground">AI actions — every one attributable</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-2xl font-black text-rose-600">{deniedCount}</p><p className="text-xs text-muted-foreground">Denied actions — permissions enforced</p></CardContent></Card>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search actions, resources, people…" className="h-9 max-w-xs" aria-label="Search audit log" />
            <Select value={category} onValueChange={v => setCategory(v as AuditCategory | 'all')}>
              <SelectTrigger className="h-9 w-40" aria-label="Category"><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{c === 'all' ? 'All categories' : c.replace('_', ' ')}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={actor} onValueChange={v => setActor(v as 'all' | 'user' | 'ai')}>
              <SelectTrigger className="h-9 w-36" aria-label="Actor"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All actors</SelectItem>
                <SelectItem value="user">People</SelectItem>
                <SelectItem value="ai">AI employee</SelectItem>
              </SelectContent>
            </Select>
            <Select value={result} onValueChange={v => setResult(v as 'all' | 'success' | 'denied' | 'failure')}>
              <SelectTrigger className="h-9 w-36" aria-label="Result"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All results</SelectItem>
                <SelectItem value="success">Success</SelectItem>
                <SelectItem value="denied">Denied</SelectItem>
                <SelectItem value="failure">Failure</SelectItem>
              </SelectContent>
            </Select>
            <span className="ml-auto text-xs text-muted-foreground">{filtered.length} events</span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wider text-zinc-400">
                  <th className="px-2 py-2 font-semibold">When</th>
                  <th className="px-2 py-2 font-semibold">Actor</th>
                  <th className="px-2 py-2 font-semibold">Action</th>
                  <th className="px-2 py-2 font-semibold">Resource</th>
                  <th className="hidden px-2 py-2 font-semibold lg:table-cell">Detail</th>
                  <th className="hidden px-2 py-2 font-semibold xl:table-cell">Device / IP</th>
                  <th className="px-2 py-2 font-semibold">Result</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 80).map(e => (
                  <tr key={e.id} className="border-b align-top last:border-0 hover:bg-zinc-50">
                    <td className="whitespace-nowrap px-2 py-2.5 text-xs text-muted-foreground" title={new Date(e.timestamp).toLocaleString()}>{timeAgo(e.timestamp)}</td>
                    <td className="px-2 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold text-white', e.actorType === 'ai' ? 'bg-gradient-to-br from-violet-500 to-fuchsia-500' : 'bg-zinc-400')}>
                          {e.actorType === 'ai' ? '✦' : e.actorName.split(' ').map(p => p[0]).slice(0, 1).join('')}
                        </span>
                        <span className="text-xs font-medium">{e.actorName}</span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      <Badge className={cn('text-[10px]', CAT_TINT[e.category] ?? 'bg-zinc-100')}>{e.category}</Badge>
                      <span className="ml-1.5 text-xs">{e.action}</span>
                    </td>
                    <td className="px-2 py-2.5 text-xs font-medium">{e.resource}</td>
                    <td className="hidden max-w-44 truncate px-2 py-2.5 text-xs text-muted-foreground lg:table-cell" title={e.detail}>{e.detail ?? '—'}</td>
                    <td className="hidden px-2 py-2.5 text-[11px] text-muted-foreground xl:table-cell">{e.device}{e.ip ? ` · ${e.ip}` : ''}</td>
                    <td className="px-2 py-2.5">
                      {e.result === 'success' && <Badge className="bg-emerald-100 text-[10px] text-emerald-700 hover:bg-emerald-100">success</Badge>}
                      {e.result === 'denied' && <Badge className="bg-rose-100 text-[10px] text-rose-700 hover:bg-rose-100">denied</Badge>}
                      {e.result === 'failure' && <Badge className="bg-amber-100 text-[10px] text-amber-700 hover:bg-amber-100">failure</Badge>}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={7} className="px-2 py-8 text-center text-sm text-muted-foreground">No events match these filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">
        ✦ Every AI action is recorded with workspace, user, agent, action, resource and timestamp — e.g. &ldquo;AI created order #10482 for Ahmed at 19:42&rdquo;. In production this ledger is append-only.
      </p>
    </div>
  )
}
