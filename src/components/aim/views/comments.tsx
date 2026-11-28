'use client'

import React, { useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { suggestReplyFor, timeAgo } from '@/lib/aim/engine'
import { AiBanner, AvatarDot, PlatformIcon, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const INTENT_TINT: Record<string, string> = {
  'price inquiry': 'bg-amber-100 text-amber-700',
  'product question': 'bg-sky-100 text-sky-700',
  'purchase intent': 'bg-emerald-100 text-emerald-700',
  'complaint': 'bg-rose-100 text-rose-700',
  'praise': 'bg-violet-100 text-violet-700',
  'objection': 'bg-orange-100 text-orange-700',
}

function CommentCard({ id, selected, onToggle }: { id: string; selected?: boolean; onToggle?: (id: string, on: boolean) => void }) {
  const store = useAim()
  const c = store.comments.find(x => x.id === id)!
  const post = store.content.find(p => p.id === c.postId)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(c.suggestedReply)

  const regenerate = () => {
    const reply = suggestReplyFor(c, store.products)
    store.updateComment(c.id, { suggestedReply: reply })
    setDraft(reply)
  }

  return (
    <Card className={cn('overflow-hidden', c.status === 'pending' && 'border-l-4 border-l-amber-400', c.status === 'escalated' && 'border-l-4 border-l-rose-400', selected && 'ring-2 ring-violet-300')}>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-start gap-3">
          {onToggle && (
            <input
              type="checkbox"
              checked={!!selected}
              onChange={e => onToggle(c.id, e.target.checked)}
              aria-label={`Select comment from ${c.customerName}`}
              className="mt-1.5 h-4 w-4 accent-violet-600"
            />
          )}
          <AvatarDot name={c.customerName} color={c.avatarColor} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold">{c.customerName}</span>
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><PlatformIcon platform={c.platform} size="sm" /> {timeAgo(c.time)}</span>
              <Badge className={cn('text-[10px]', INTENT_TINT[c.intent])}>{c.intent}</Badge>
              <StatusBadge status={c.sentiment} />
              <StatusBadge status={c.status} />
              <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-zinc-600">intent {c.intentScore}</span>
            </div>

            <p className="mt-1 text-xs text-muted-foreground">on <span className="font-medium text-zinc-600">{post?.title ?? 'a post'}</span></p>
            <p className="mt-1.5 rounded-lg bg-muted/50 p-2.5 text-sm leading-relaxed text-zinc-800">&ldquo;{c.text}&rdquo;</p>

            {/* AI suggested reply */}
            <div className="mt-3 rounded-lg border border-violet-200 bg-violet-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-violet-700">✦ AI suggested reply — handles pricing, info, objections &amp; purchase intent</p>
                <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px] text-violet-700" onClick={regenerate}>↻ Regenerate</Button>
              </div>
              {editing ? (
                <div className="mt-2 space-y-2">
                  <Textarea value={draft} onChange={e => setDraft(e.target.value)} className="min-h-20 bg-white" aria-label="Edit reply" />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => { store.updateComment(c.id, { suggestedReply: draft }); setEditing(false) }}>Save</Button>
                    <Button size="sm" variant="ghost" onClick={() => { setDraft(c.suggestedReply); setEditing(false) }}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-sm leading-relaxed text-zinc-800">{c.suggestedReply}</p>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {!editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}>Edit</Button>}
              {c.status !== 'replied' && (
                <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => {
                  store.setCommentStatus(c.id, 'replied')
                  store.addActivity({ kind: 'comment', text: `Replied to ${c.customerName} on ${c.platform}: "${c.text.slice(0, 40)}…"`, view: 'comments' })
                }}>Approve &amp; send</Button>
              )}
              <Button size="sm" variant="outline" onClick={() => store.setCommentStatus(c.id, 'approved')}>Approve only</Button>
              <Button size="sm" variant="ghost" onClick={() => store.setCommentStatus(c.id, 'ignored')} className="text-zinc-500">Ignore</Button>
              <Button size="sm" variant="ghost" onClick={() => { store.setCommentStatus(c.id, 'escalated'); store.addActivity({ kind: 'comment', text: `Escalated ${c.customerName}'s comment to a human`, view: 'comments' }) }} className="text-rose-600">Escalate to human</Button>
              <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Switch
                  id={`auto-${c.id}`}
                  checked={c.status === 'replied'}
                  onCheckedChange={(v) => v && store.setCommentStatus(c.id, 'replied')}
                />
                <Label htmlFor={`auto-${c.id}`} className="text-[11px] font-normal">Auto reply on</Label>
              </span>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function CommentsView() {
  const store = useAim()
  const comments = useAim(s => s.comments)
  const [tab, setTab] = useState('pending')
  const [selected, setSelected] = useState<string[]>([])
  const pending = comments.filter(c => c.status === 'pending')
  const handled = comments.filter(c => c.status === 'replied' || c.status === 'approved')
  const escalated = comments.filter(c => c.status === 'escalated' || c.status === 'ignored')
  const highIntent = comments.filter(c => c.intentScore >= 70)
  const list = tab === 'pending' ? pending : tab === 'handled' ? handled : tab === 'escalated' ? escalated : highIntent

  const toggle = (id: string, on: boolean) => setSelected(prev => on ? [...prev, id] : prev.filter(x => x !== id))
  const bulk = (status: 'replied' | 'approved' | 'ignored' | 'escalated') => {
    selected.forEach(id => store.setCommentStatus(id, status))
    store.addActivity({ kind: 'comment', text: `Bulk review: ${selected.length} comment(s) marked "${status}"`, view: 'comments' })
    setSelected([])
  }

  return (
    <div className="space-y-6">
      <AiBanner icon="❝" message={`Your AI triaged ${comments.length} comments across Instagram, Facebook & TikTok — drafted replies for all, sent ${handled.length}, escalated ${escalated.filter(c => c.status === 'escalated').length}, and detected ${highIntent.length} with purchase intent (moved to DMs).`} action="AI Command Center" onAction={() => useAim.getState().setView('agent')} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="handled">Handled ({handled.length})</TabsTrigger>
          <TabsTrigger value="escalated">Escalated / ignored ({escalated.length})</TabsTrigger>
          <TabsTrigger value="intent">🔥 Purchase intent ({highIntent.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* bulk review bar */}
      <Card className={cn('transition', selected.length ? 'border-violet-300 bg-violet-50/60' : 'bg-muted/30 opacity-70')}>
        <CardContent className="flex flex-wrap items-center gap-2 p-3">
          <span className="text-xs font-bold">Bulk review</span>
          <Button size="sm" variant="outline" disabled={list.length === 0 || selected.length === list.length} onClick={() => setSelected(list.map(c => c.id))}>Select all {list.length}</Button>
          <Button size="sm" variant="outline" disabled={!selected.length} onClick={() => setSelected([])}>Clear ({selected.length})</Button>
          <span className="mx-1 h-5 w-px bg-border" />
          <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-700" disabled={!selected.length} onClick={() => bulk('replied')}>✓ Approve &amp; send replies</Button>
          <Button size="sm" variant="outline" disabled={!selected.length} onClick={() => bulk('approved')}>Approve only</Button>
          <Button size="sm" variant="outline" disabled={!selected.length} onClick={() => bulk('escalated')} className="text-rose-600">Mark as spam / escalate</Button>
          <Button size="sm" variant="ghost" disabled={!selected.length} onClick={() => bulk('ignored')}>Move to DM &amp; ignore here</Button>
          <span className="ml-auto text-[11px] text-muted-foreground">{selected.length} selected · actions respect your conversations.reply permission</span>
        </CardContent>
      </Card>

      <div className="grid gap-4">
        {list.map(c => (
          <CommentCard key={c.id} id={c.id} selected={selected.includes(c.id)} onToggle={toggle} />
        ))}
      </div>

      <Card className="bg-muted/40">
        <CardHeader className="pb-2"><CardTitle className="text-sm">How the AI handles comments</CardTitle></CardHeader>
        <CardContent className="grid gap-2 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
          <p>① <span className="font-semibold text-zinc-700">Answer product questions</span> — uses each product&rsquo;s FAQ and features from the knowledge base.</p>
          <p>② <span className="font-semibold text-zinc-700">Provide pricing</span> — always current price, offer and cost-per-wear framing.</p>
          <p>③ <span className="font-semibold text-zinc-700">Handle objections</span> — matches the objection library and responds with proof.</p>
          <p>④ <span className="font-semibold text-zinc-700">Detect purchase intent</span> — scores every comment and moves hot ones toward DMs.</p>
          <p>⑤ <span className="font-semibold text-zinc-700">Escalate when needed</span> — complaints and sensitive cases go to a human instantly.</p>
          <p>⑥ <span className="font-semibold text-zinc-700">Never posts without rules</span> — replies respect brand voice and approval settings.</p>
        </CardContent>
      </Card>
    </div>
  )
}
