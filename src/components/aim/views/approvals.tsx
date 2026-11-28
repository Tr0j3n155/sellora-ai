'use client'

import React, { useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { APPROVAL_LABEL, timeAgo } from '@/lib/aim/engine'
import { AiBanner, SectionTitle, StatusBadge } from '../platform'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export function ApprovalsView() {
  const store = useAim()
  const { approvals } = store
  const [editing, setEditing] = useState<string | null>(null)
  const [editText, setEditText] = useState('')

  const pending = approvals.filter(a => a.status === 'pending')
  const resolved = approvals.filter(a => a.status !== 'pending')

  const resolve = (id: string, decision: 'approved' | 'rejected', preview?: string) => {
    const a = approvals.find(x => x.id === id)
    if (!a) return
    // the server executes the real side effects (creating posts, launching ads,
    // raising budgets) and records them in the audit trail — the client just reflects it
    store.resolveApproval(id, decision, preview)
    store.addActivity({
      kind: 'system',
      text: decision === 'approved'
        ? `Owner approved: ${a.action} — AI is executing now`
        : `Owner rejected: ${a.action} — AI saved the context for later`,
      view: 'approvals',
    })
  }

  return (
    <div className="space-y-6">
      <AiBanner icon="✓" message={`${pending.length} actions are waiting for your decision. The AI never publishes content, bulk-messages customers, launches ads, raises budgets or creates discounts without your explicit approval.`} />

      <SectionTitle title={`Pending decisions (${pending.length})`} sub="Action · AI reasoning · Target · Preview · Expected result" />

      <div className="grid gap-4">
        {pending.map(a => (
          <Card key={a.id} className="border-l-4 border-l-amber-400">
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-amber-100 text-amber-800 ring-1 ring-inset ring-amber-200">{APPROVAL_LABEL[a.type]}</Badge>
                <h3 className="text-sm font-bold">{a.action}</h3>
                <span className="ml-auto text-xs text-muted-foreground">{timeAgo(a.createdAt)}</span>
              </div>
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-lg border border-violet-200 bg-violet-50 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-violet-700">✦ AI reasoning</p>
                  <p className="mt-1 text-xs leading-relaxed text-violet-950">{a.reasoning}</p>
                </div>
                <div className="space-y-2">
                  <div className="rounded-lg bg-muted/60 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Target</p>
                    <p className="mt-0.5 text-xs">{a.target}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 p-3 ring-1 ring-inset ring-emerald-100">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Expected result</p>
                    <p className="mt-0.5 text-xs text-emerald-900">{a.expectedResult}</p>
                  </div>
                </div>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Preview</p>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-700">{a.preview}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => resolve(a.id, 'approved')}>✓ Approve</Button>
                <Button size="sm" variant="outline" onClick={() => { setEditing(a.id); setEditText(a.preview) }}>Edit</Button>
                <Button size="sm" variant="outline" className="border-rose-200 text-rose-600 hover:bg-rose-50" onClick={() => resolve(a.id, 'rejected')}>✕ Reject</Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {pending.length === 0 && (
          <Card className="border-dashed"><CardContent className="p-8 text-center text-sm text-muted-foreground">Nothing pending. The AI is executing approved work — new requests will appear here instantly.</CardContent></Card>
        )}
      </div>

      {resolved.length > 0 && (
        <>
          <SectionTitle title="Decision history" />
          <div className="space-y-2">
            {resolved.map(a => (
              <div key={a.id} className={cn('flex flex-wrap items-center gap-3 rounded-lg border p-3', a.status === 'rejected' && 'opacity-70')}>
                <StatusBadge status={a.status} />
                <p className="min-w-0 flex-1 truncate text-sm">{a.action}</p>
                <span className="text-xs text-muted-foreground">{timeAgo(a.createdAt)}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <Dialog open={!!editing} onOpenChange={o => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit before approving</DialogTitle></DialogHeader>
          <Textarea value={editText} onChange={e => setEditText(e.target.value)} className="min-h-28" aria-label="Edit action preview" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => {
              if (editing) {
                store.updateApproval(editing, { preview: editText })
                store.resolveApproval(editing, 'approved', editText)
              }
              setEditing(null)
            }}>Save &amp; approve</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
