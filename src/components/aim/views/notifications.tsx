'use client'

// ─── Notifications center · bell popover with filters & read state ──────────

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { timeAgo } from '@/lib/aim/engine'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { NotificationKind } from '@/lib/aim/types'

const KIND_META: Record<NotificationKind, { icon: string; tint: string; label: string }> = {
  new_lead: { icon: '⬡', tint: 'bg-violet-100 text-violet-700', label: 'New lead' },
  high_value_lead: { icon: '★', tint: 'bg-amber-100 text-amber-700', label: 'High-value lead' },
  new_order: { icon: '▤', tint: 'bg-emerald-100 text-emerald-700', label: 'New order' },
  low_stock: { icon: '⚠', tint: 'bg-amber-100 text-amber-700', label: 'Low stock' },
  out_of_stock: { icon: '✕', tint: 'bg-rose-100 text-rose-700', label: 'Out of stock' },
  ai_approval: { icon: '✦', tint: 'bg-violet-100 text-violet-700', label: 'AI approval' },
  campaign_issue: { icon: '◎', tint: 'bg-rose-100 text-rose-700', label: 'Campaign issue' },
  escalation: { icon: '❗', tint: 'bg-rose-100 text-rose-700', label: 'Escalation' },
  integration_issue: { icon: '⧉', tint: 'bg-sky-100 text-sky-700', label: 'Integration' },
  new_message: { icon: '✉', tint: 'bg-emerald-100 text-emerald-700', label: 'New message' },
  new_comment: { icon: '❞', tint: 'bg-sky-100 text-sky-700', label: 'New comment' },
  content_published: { icon: '▲', tint: 'bg-emerald-100 text-emerald-700', label: 'Published' },
  followup_sent: { icon: '↻', tint: 'bg-amber-100 text-amber-700', label: 'Follow-up' },
}

export function NotificationBell() {
  const store = useAim()
  const notifications = useAim(s => s.notifications)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread' | 'ai_approval' | 'stock'>('all')

  const unread = notifications.filter(n => !n.read).length
  const list = useMemo(() => notifications.filter(n => {
    if (filter === 'unread') return !n.read
    if (filter === 'ai_approval') return n.kind === 'ai_approval'
    if (filter === 'stock') return n.kind === 'low_stock' || n.kind === 'out_of_stock'
    return true
  }), [notifications, filter])

  const openNotification = (view: string | undefined, id: string) => {
    store.markNotificationRead(id)
    if (view) store.setView(view as never)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          className="relative rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition hover:bg-muted/60"
          aria-label={`Notifications (${unread} unread)`}
        >
          🔔
          {unread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold leading-none text-white">{unread}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2.5">
          <p className="text-sm font-bold">Notifications</p>
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => store.markAllNotificationsRead()}>Mark all read</Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1 border-b px-3 py-2">
          {(['all', 'unread', 'ai_approval', 'stock'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={cn('rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize transition',
                filter === f ? 'border-violet-300 bg-violet-50 text-violet-800' : 'text-muted-foreground hover:bg-muted/60')}>
              {f === 'ai_approval' ? 'AI approvals' : f === 'stock' ? 'Stock alerts' : f}
            </button>
          ))}
        </div>
        <div className="max-h-96 overflow-y-auto">
          {list.map(n => {
            const meta = KIND_META[n.kind]
            return (
              <button
                key={n.id}
                onClick={() => openNotification(n.view, n.id)}
                className={cn('flex w-full items-start gap-2.5 border-b p-3 text-left transition last:border-0 hover:bg-muted/50', !n.read && 'bg-violet-50/40')}
              >
                <span aria-hidden className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold', meta.tint)}>{meta.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-xs font-bold">{n.title}</span>
                    {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{n.body}</span>
                  <span className="mt-1 flex items-center gap-2">
                    <Badge variant="secondary" className="text-[9px]">{meta.label}</Badge>
                    <span className="text-[10px] text-muted-foreground">{timeAgo(n.at)}</span>
                  </span>
                </span>
              </button>
            )
          })}
          {list.length === 0 && (
            <div className="p-8 text-center">
              <p aria-hidden className="text-2xl">🎉</p>
              <p className="mt-1 text-sm font-semibold">All caught up</p>
              <p className="text-xs text-muted-foreground">No notifications match this filter.</p>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
