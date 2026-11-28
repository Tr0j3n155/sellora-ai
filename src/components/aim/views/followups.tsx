'use client'

import React, { useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { dateOf, fmtAed } from '@/lib/aim/engine'
import { AiBanner, AvatarDot, PlatformIcon, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { FollowUpSequence } from '@/lib/aim/types'

const ENROLL_STATUS_TINT: Record<string, string> = {
  waiting: 'bg-zinc-100 text-zinc-600',
  messaged: 'bg-violet-100 text-violet-700',
  responded: 'bg-emerald-100 text-emerald-700',
  purchased: 'bg-emerald-100 text-emerald-700',
  stopped: 'bg-rose-100 text-rose-600',
}

export function FollowUpsView() {
  const store = useAim()
  const { sequences, enrollments, customers, orders } = store
  const [editing, setEditing] = useState<FollowUpSequence | null>(null)

  const active = sequences.filter(s => s.active).length
  const enrolled = enrollments.length
  const purchased = orders.length

  return (
    <div className="space-y-6">
      <AiBanner icon="↻" message={`Your AI is running ${active} follow-up sequences: ${enrolled} customers enrolled, ${enrollments.filter(e => e.status === 'purchased').length} converted after follow-ups, ${enrollments.filter(e => e.status === 'stopped').length} stopped by conditions. Every purchase automatically stops the sequence.`} action="AI Command Center" onAction={() => store.setView('agent')} />

      {/* Flow explainer */}
      <Card className="border-violet-200 bg-gradient-to-r from-violet-50 to-fuchsia-50/50">
        <CardHeader className="pb-2"><CardTitle className="text-sm">How the engine works</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-violet-900">
            {['Customer asks about product', 'Doesn\'t purchase', 'AI waits your delay', 'AI sends follow-up', 'Customer responds', 'AI continues conversation', 'Customer purchases', 'Automation stops ✓'].map((s, i, arr) => (
              <React.Fragment key={s}>
                <span className="rounded-full bg-white px-2.5 py-1 shadow-sm ring-1 ring-violet-200">{s}</span>
                {i < arr.length - 1 && <span aria-hidden className="text-violet-400">→</span>}
              </React.Fragment>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Sequences */}
      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        {sequences.map(seq => (
          <Card key={seq.id} className={seq.active ? '' : 'opacity-75'}>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-sm">{seq.name}</CardTitle>
                <PlatformIcon platform={seq.channel} size="sm" />
                <span className="ml-auto flex items-center gap-1.5">
                  <Switch checked={seq.active} onCheckedChange={() => store.toggleSequence(seq.id)} aria-label={`Toggle ${seq.name}`} />
                  <span className="text-xs text-muted-foreground">{seq.active ? 'Active' : 'Off'}</span>
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <p className="text-xs text-muted-foreground"><span className="font-semibold text-zinc-600">Trigger:</span> {seq.trigger}</p>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="text-[10px]">⏱ waits {seq.delayHours}h</Badge>
                <Badge variant="secondary" className="text-[10px]">↻ max {seq.maxFollowUps} follow-ups</Badge>
                {seq.conditions.map(c => <Badge key={c} variant="outline" className="text-[10px]">if: {c}</Badge>)}
              </div>
              <p className="rounded-lg bg-muted/60 p-2.5 text-xs leading-relaxed text-zinc-700">&ldquo;{seq.message}&rdquo;</p>
              <p className="text-xs text-muted-foreground"><span className="font-semibold text-zinc-600">Stops when:</span> {seq.stopConditions.join(' · ')}</p>
              <Button size="sm" variant="outline" onClick={() => setEditing(seq)}>Configure</Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Live enrollments */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Active enrollments</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {enrollments.map(e => {
            const cust = customers.find(c => c.id === e.customerId)
            const seq = sequences.find(s => s.id === e.sequenceId)
            if (!cust || !seq) return null
            return (
              <div key={e.id} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
                <AvatarDot name={cust.name} color={cust.avatarColor} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{cust.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{seq.name} · step {e.step}/{seq.maxFollowUps} · next {dateOf(e.nextActionAt)} · score {cust.leadScore}</p>
                </div>
                <StatusBadge status={e.status === 'waiting' ? 'pending' : e.status === 'messaged' ? 'running' : e.status} label={e.status} />
                <span className="hidden text-xs text-muted-foreground sm:inline">{cust.productsDiscussed.length ? store.products.find(p => p.id === cust.productsDiscussed[0])?.name : ''}</span>
                <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => store.updateSequence(seq.id, { active: false })}>Stop</Button>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4"><p className="text-xs text-muted-foreground">Follow-ups sent (7d)</p><p className="mt-1 text-2xl font-bold">36</p><p className="mt-0.5 text-xs text-emerald-600">+11 responses</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Converted after follow-up</p><p className="mt-1 text-2xl font-bold text-emerald-600">7</p><p className="mt-0.5 text-xs text-muted-foreground">{fmtAed(3480)} attributed revenue</p></Card>
        <Card className="p-4"><p className="text-xs text-muted-foreground">Opt-outs</p><p className="mt-1 text-2xl font-bold">0</p><p className="mt-0.5 text-xs text-muted-foreground">stop conditions respected</p></Card>
      </div>

      <EditSequence seq={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function EditSequence({ seq, onClose }: { seq: FollowUpSequence | null; onClose: () => void }) {
  const store = useAim()
  const [delay, setDelay] = useState('24')
  const [max, setMax] = useState('2')
  const [message, setMessage] = useState('')
  const [condition, setCondition] = useState('')
  const [stop, setStop] = useState('')
  const [loadedId, setLoadedId] = useState<string | null>(null)

  if (seq && loadedId !== seq.id) {
    setLoadedId(seq.id)
    setDelay(String(seq.delayHours))
    setMax(String(seq.maxFollowUps))
    setMessage(seq.message)
    setCondition(seq.conditions.join('; '))
    setStop(seq.stopConditions.join('; '))
  }
  if (!seq) return null

  return (
    <Dialog open={!!seq} onOpenChange={o => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Configure &ldquo;{seq.name}&rdquo;</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Delay before first follow-up (hours)</Label><Input value={delay} onChange={e => setDelay(e.target.value)} aria-label="Delay hours" /></div>
          <div className="space-y-1.5"><Label>Maximum follow-ups</Label><Input value={max} onChange={e => setMax(e.target.value)} aria-label="Max follow-ups" /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Message template</Label><Textarea value={message} onChange={e => setMessage(e.target.value)} className="min-h-20" aria-label="Message" /><p className="text-[11px] text-muted-foreground">Variables: {'{name}'} {'{product}'} {'{offer}'}</p></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Conditions to enroll (separate with ;)</Label><Input value={condition} onChange={e => setCondition(e.target.value)} aria-label="Conditions" /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Stop conditions (separate with ;)</Label><Input value={stop} onChange={e => setStop(e.target.value)} aria-label="Stop conditions" /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => {
            store.updateSequence(seq.id, {
              delayHours: parseInt(delay) || 24,
              maxFollowUps: parseInt(max) || 2,
              message,
              conditions: condition.split(';').map(s => s.trim()).filter(Boolean),
              stopConditions: stop.split(';').map(s => s.trim()).filter(Boolean),
            })
            store.addActivity({ kind: 'followup', text: `Follow-up sequence "${seq.name}" reconfigured`, view: 'followups' })
            onClose()
          }}>Save configuration</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
