'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { timeAgo } from '@/lib/aim/engine'
import { AiBanner, SectionTitle, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

const SUGGESTED = [
  'Create 5 posts for next week',
  'Promote my new product',
  'Reply to everyone asking about the price',
  'Follow up with customers who didn\'t purchase',
  'Create an ad campaign',
  'Show me today\'s sales',
  'Which customers are ready to buy?',
  'Create a WhatsApp follow-up campaign',
  'Create a luxury promotional image for the Aurora handbag',
  'Create an Instagram campaign for the Velvet Nuit perfume',
]

const KIND_TINT: Record<string, string> = {
  content: 'bg-violet-100 text-violet-700', inbox: 'bg-emerald-100 text-emerald-700',
  sales: 'bg-amber-100 text-amber-700', ads: 'bg-rose-100 text-rose-700',
  system: 'bg-zinc-100 text-zinc-600', comment: 'bg-fuchsia-100 text-fuchsia-700',
  followup: 'bg-sky-100 text-sky-700', inventory: 'bg-teal-100 text-teal-700',
}

export function AgentView() {
  const store = useAim()
  const { tasks, activities, approvals, runCommand, advanceTask, completeTask, addActivity, profile, aiConfig } = store
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [feedFilter, setFeedFilter] = useState<'all' | 'content' | 'inbox' | 'sales' | 'ads'>('all')
  const scrollRef = useRef<HTMLDivElement>(null)

  // listen for commands dispatched from topbar
  useEffect(() => {
    const handler = (e: Event) => {
      const cmd = (e as CustomEvent).detail as string
      if (cmd) setInput('')
    }
    window.addEventListener('aim-command', handler)
    return () => window.removeEventListener('aim-command', handler)
  }, [])

  const execute = (raw?: string) => {
    const cmd = (raw ?? input).trim()
    if (!cmd) return
    setError(null)
    const parsed = runCommand(cmd)
    setInput('')
    // the AI refused the command — surface the permission explanation
    if (parsed.refused) {
      setError(parsed.refused)
      return
    }
    addActivity({ kind: 'system', text: `Command received: "${cmd}" — plan ready (${parsed.steps.length} steps${parsed.requiresApproval ? ', approval required' : ''})`, view: 'agent' })

    // simulate AI execution: auto-advance non-blocking tasks; approval-blocked tasks wait
    const taskId = useAim.getState().tasks[0].id
    if (!parsed.requiresApproval) {
      let step = 1
      const timer = setInterval(() => {
        advanceTask(taskId)
        step += 1
        if (step >= parsed.steps.length) {
          clearInterval(timer)
          completeTask(taskId, parsed.result)
          addActivity({ kind: 'system', text: `Task completed: ${parsed.summary}`, view: 'agent' })
        }
      }, 600)
    }
    scrollRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const currentTask = tasks.find(t => t.status === 'running' || t.status === 'awaiting_approval')
  const completed = tasks.filter(t => t.status === 'completed')
  const errors = tasks.filter(t => t.status === 'failed')
  const pendingApprovals = approvals.filter(a => a.status === 'pending')
  const feed = activities.filter(a => feedFilter === 'all' || a.kind === feedFilter)

  return (
    <div className="space-y-6" ref={scrollRef}>
      {/* AI employee status panel */}
      <Card className="overflow-hidden border-violet-200">
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-4">
            <span aria-hidden className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-2xl font-black text-white shadow-lg shadow-violet-200">
              ✦
              <span aria-hidden className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 animate-pulse rounded-full bg-emerald-400 ring-2 ring-white" />
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-lg font-bold">AI employee <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">online · working now</span></p>
              <p className="text-sm text-muted-foreground">Mode: {aiConfig.autonomy.replace('_', ' ')} · hours {aiConfig.workingHours} · working for {profile.name}</p>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-lg border p-2">
              <p className="text-[9px] font-bold uppercase text-muted-foreground">Active</p>
              <p className="text-lg font-bold text-violet-700">{tasks.filter(t => t.status === 'running').length}</p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[9px] font-bold uppercase text-muted-foreground">Awaiting</p>
              <p className="text-lg font-bold text-amber-600">{tasks.filter(t => t.status === 'awaiting_approval').length}</p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[9px] font-bold uppercase text-muted-foreground">Done</p>
              <p className="text-lg font-bold text-emerald-600">{completed.length}</p>
            </div>
            <div className="rounded-lg border p-2">
              <p className="text-[9px] font-bold uppercase text-muted-foreground">Approvals</p>
              <p className="text-lg font-bold text-amber-600">{pendingApprovals.length}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Command input */}
      <Card className="border-violet-200">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-500 text-sm font-bold text-white">✦</span>
            Command your AI employee
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); execute() } }}
            placeholder='e.g. "Create 5 posts for next week" or "I want to sell the Aurora handbag to women aged 20-35 in Dubai"'
            className="min-h-20 border-violet-200 focus-visible:ring-violet-300"
            aria-label="Type a command for your AI employee"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => execute()} disabled={!input.trim()} className="bg-violet-600 text-white hover:bg-violet-700">
              ✦ Execute
            </Button>
            <p className="text-xs text-muted-foreground">The AI shows its execution plan before acting. Important actions wait for your approval.</p>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {SUGGESTED.map(s => (
              <button key={s} onClick={() => execute(s)} className="rounded-full border bg-muted/60 px-3 py-1 text-xs text-zinc-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700">
                {s}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {error && <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</Card>}

      {/* Current task */}
      {currentTask && (
        <Card className="border-violet-200">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">Current task</CardTitle>
              <StatusBadge status={currentTask.status} />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">&ldquo;{currentTask.command}&rdquo;</p>
            <div className="mt-2 flex items-center gap-3">
              <Progress value={currentTask.progress} className="h-2 flex-1" />
              <span className="text-xs font-bold text-violet-700">{currentTask.progress}%</span>
            </div>
            <ol className="mt-3 space-y-2">
              {currentTask.steps.map((s, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm">
                  <span aria-hidden className={cn(
                    'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
                    s.status === 'done' ? 'bg-emerald-100 text-emerald-700' :
                    s.status === 'running' ? 'bg-violet-100 text-violet-700 animate-pulse' :
                    s.status === 'blocked' ? 'bg-amber-100 text-amber-700' : 'bg-zinc-100 text-zinc-400'
                  )}>
                    {s.status === 'done' ? '✓' : s.status === 'blocked' ? '⏸' : i + 1}
                  </span>
                  <span className={cn(s.status === 'pending' ? 'text-muted-foreground' : 'text-foreground')}>
                    {s.step}
                    {s.detail && <span className="block text-xs text-amber-700">{s.detail}</span>}
                  </span>
                </li>
              ))}
            </ol>
            {currentTask.status === 'awaiting_approval' && (
              <AiBanner icon="⏸" message="This task is waiting for your approval in the Approval Center before the AI continues." action="Open Approval Center" onAction={() => store.setView('approvals')} />
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 grid-cols-1 lg:grid-cols-2">
        {/* Completed actions */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Completed actions ({completed.length})</CardTitle></CardHeader>
          <CardContent className="max-h-80 space-y-2.5 overflow-y-auto pr-2">
            {completed.map(t => (
              <div key={t.id} className="rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-medium">&ldquo;{t.command}&rdquo;</p>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(t.createdAt)}</span>
                </div>
                {t.result && <p className="mt-1 text-xs leading-relaxed text-emerald-700">✓ {t.result}</p>}
              </div>
            ))}
            {completed.length === 0 && <p className="text-sm text-muted-foreground">Completed work will appear here.</p>}
          </CardContent>
        </Card>

        {/* Errors */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Errors &amp; blocked work</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {errors.map(t => (
              <div key={t.id} className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm">
                <p className="font-medium text-rose-800">✕ &ldquo;{t.command}&rdquo;</p>
                <p className="mt-1 text-xs text-rose-600">{t.error ?? 'Step failed — needs your attention'}</p>
              </div>
            ))}
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
              <p className="font-medium text-amber-800">⚠ TikTok token expiring</p>
              <p className="mt-1 text-xs text-amber-700">The TikTok connection token expires in 6 days. Reconnect in Integrations to keep publishing.</p>
              <Button size="sm" variant="outline" className="mt-2 border-amber-300 text-amber-800 hover:bg-amber-100" onClick={() => store.setView('integrations')}>Open Integrations</Button>
            </div>
            {errors.length === 0 && <p className="text-xs text-muted-foreground">One YouTube title generation failed earlier (channel not connected). The AI saved it as a draft instead.</p>}
          </CardContent>
        </Card>
      </div>

      {/* Activity history / AI action timeline */}
      <div>
        <SectionTitle title="AI action timeline" sub="Time · kind · action · account · result — every autonomous move, on the record" />
        <Card>
          <CardContent className="p-3">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(['all', 'content', 'inbox', 'sales', 'ads'] as const).map(f => (
                <button key={f} onClick={() => setFeedFilter(f)}
                  className={cn('rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize transition',
                    feedFilter === f ? 'border-violet-300 bg-violet-50 text-violet-800' : 'text-muted-foreground hover:bg-muted/60')}>
                  {f}
                </button>
              ))}
            </div>
            <div className="max-h-96 space-y-1 overflow-y-auto pr-1">
              {feed.map(a => (
                <button key={a.id} onClick={() => a.view && store.setView(a.view as never)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-0.5 rounded-lg border-b border-dashed p-2.5 text-left text-xs transition last:border-0 hover:bg-muted/60">
                  <span aria-hidden className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold', KIND_TINT[a.kind] ?? KIND_TINT.system)}>✦</span>
                  <span className="min-w-0 flex-1 leading-snug">{a.text}</span>
                  {a.account && <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{a.account}</span>}
                  {a.resource && <span className="text-[10px] text-muted-foreground">· {a.resource}</span>}
                  {a.result && <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold', a.result === 'success' ? 'bg-emerald-100 text-emerald-700' : a.result === 'denied' ? 'bg-rose-100 text-rose-700' : 'bg-muted text-muted-foreground')}>{a.result}</span>}
                  <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{timeAgo(a.time)}</span>
                </button>
              ))}
              {feed.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">No actions in this category yet.</p>}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
