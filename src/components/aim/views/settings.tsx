'use client'

import React, { useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { AiBanner, SectionTitle } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'

export function SettingsView() {
  const store = useAim()
  const { profile, aiConfig } = store
  const [form, setForm] = useState(profile)
  const [saved, setSaved] = useState(false)
  const [goalDraft, setGoalDraft] = useState('')

  const set = (patch: Partial<typeof profile>) => { setForm({ ...form, ...patch }); setSaved(false) }
  const save = () => {
    store.updateProfile(form)
    store.addActivity({ kind: 'system', text: 'Business profile updated — the AI re-learned the brand context immediately', view: 'settings' })
    setSaved(true)
  }

  return (
    <div className="space-y-6">
      <AiBanner icon="⚙" message="Everything here teaches your AI employee who it works for — it re-reads this profile before writing any content or answering any customer." action="See what it changed" onAction={() => store.setView('agent')} />

      <TabsInline />

      <div className="grid gap-6 grid-cols-1 lg:grid-cols-3">
        {/* Business profile */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2"><CardTitle className="text-base">Business profile</CardTitle></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Business name</Label><Input value={form.name} onChange={e => set({ name: e.target.value })} aria-label="Business name" /></div>
            <div className="space-y-1.5"><Label>Industry</Label><Input value={form.industry} onChange={e => set({ industry: e.target.value })} aria-label="Industry" /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label>Description</Label><Textarea value={form.description} onChange={e => set({ description: e.target.value })} className="min-h-16" aria-label="Business description" /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label>Target audience</Label><Input value={form.targetAudience} onChange={e => set({ targetAudience: e.target.value })} aria-label="Target audience" /></div>
            <div className="space-y-1.5"><Label>Location</Label><Input value={form.location} onChange={e => set({ location: e.target.value })} aria-label="Location" /></div>
            <div className="space-y-1.5"><Label>Brand voice</Label><Input value={form.brandVoice} onChange={e => set({ brandVoice: e.target.value })} aria-label="Brand voice" /></div>
            <div className="space-y-1.5"><Label>Website</Label><Input value={form.website} onChange={e => set({ website: e.target.value })} aria-label="Website" /></div>
            <div className="space-y-1.5"><Label>Contact email</Label><Input value={form.email} onChange={e => set({ email: e.target.value })} aria-label="Contact email" /></div>
            <div className="space-y-1.5"><Label>Phone</Label><Input value={form.phone} onChange={e => set({ phone: e.target.value })} aria-label="Phone" /></div>
            <div className="space-y-1.5">
              <Label>Brand colors</Label>
              <div className="flex gap-2">
                {form.brandColors.map((c, i) => (
                  <label key={i} className="relative h-9 w-9 cursor-pointer overflow-hidden rounded-lg border shadow-sm" style={{ background: c }} aria-label={`Brand color ${i + 1}`}>
                    <input type="color" value={c} onChange={e => { const next = [...form.brandColors]; next[i] = e.target.value; set({ brandColors: next }) }} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Business goals</Label>
              <div className="space-y-1.5">
                {form.goals.map((g, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input value={g} onChange={e => { const next = [...form.goals]; next[i] = e.target.value; set({ goals: next }) }} aria-label={`Goal ${i + 1}`} className="text-xs" />
                    <Button size="sm" variant="ghost" className="shrink-0 text-rose-500" onClick={() => set({ goals: form.goals.filter((_, x) => x !== i) })} aria-label="Remove goal">✕</Button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <Input value={goalDraft} onChange={e => setGoalDraft(e.target.value)} placeholder="Add a goal…" aria-label="New goal" className="text-xs" />
                  <Button size="sm" variant="outline" onClick={() => { if (goalDraft.trim()) { set({ goals: [...form.goals, goalDraft.trim()] }); setGoalDraft('') } }}>Add</Button>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Button onClick={save} className="bg-violet-600 text-white hover:bg-violet-700">Save business profile</Button>
              {saved && <span className="text-xs font-semibold text-emerald-600">✓ Saved — AI re-learned your brand</span>}
            </div>
          </CardContent>
        </Card>

        {/* AI configuration */}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">AI configuration</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1.5">
              <Label>Autonomy level</Label>
              <Select value={aiConfig.autonomy} onValueChange={v => store.updateAiConfig({ autonomy: v as typeof aiConfig.autonomy })}>
                <SelectTrigger aria-label="Autonomy"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="suggest">Suggest only — I do everything</SelectItem>
                  <SelectItem value="approve_first">Approve first — AI drafts, I approve</SelectItem>
                  <SelectItem value="auto_pilot">Autopilot — AI executes, I audit</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">Applies to content, replies and campaigns. Sensitive actions always wait for approval.</p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between"><Label>Creativity</Label><span className="text-xs font-bold text-violet-700">{aiConfig.creativity}%</span></div>
              <Slider value={[aiConfig.creativity]} onValueChange={([v]) => store.updateAiConfig({ creativity: v })} max={100} step={5} aria-label="Creativity" />
              <p className="text-[11px] text-muted-foreground">Low = safe &amp; on-brand. High = bolder hooks and trends.</p>
            </div>
            <div className="space-y-1.5">
              <Label>Working hours</Label>
              <Input value={aiConfig.workingHours} onChange={e => store.updateAiConfig({ workingHours: e.target.value })} aria-label="Working hours" />
            </div>
            <div>
              <Label className="mb-2 block">Always require my approval for</Label>
              <div className="space-y-2.5 text-sm">
                {([
                  ['approvalPublish', 'Publishing content'],
                  ['approvalBulkMessages', 'Sending bulk messages'],
                  ['approvalAds', 'Launching ads / raising budgets'],
                  ['approvalDiscounts', 'Creating discounts'],
                  ['approvalSensitive', 'Sensitive customer communications'],
                ] as const).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between gap-2">
                    <span className="text-xs">{label}</span>
                    <Switch checked={aiConfig[key]} onCheckedChange={v => store.updateAiConfig({ [key]: v })} aria-label={label} />
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <SectionTitle title="What the AI knows about the business" sub="Live summary the AI reads before acting" />
      <Card>
        <CardContent className="grid gap-3 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
          <p className="rounded-lg bg-muted/60 p-3"><span className="font-bold text-zinc-700">Brand</span><br />{form.name} · {form.industry}<br />{form.brandVoice}</p>
          <p className="rounded-lg bg-muted/60 p-3"><span className="font-bold text-zinc-700">Audience</span><br />{form.targetAudience}</p>
          <p className="rounded-lg bg-muted/60 p-3"><span className="font-bold text-zinc-700">Catalog</span><br />{store.products.length} products with full selling knowledge<br />Inventory synced</p>
          <p className="rounded-lg bg-muted/60 p-3"><span className="font-bold text-zinc-700">Goals</span><br />{form.goals.slice(0, 2).map(g => <Badge key={g} variant="secondary" className="mb-1 mr-1 text-[10px]">{g.slice(0, 34)}…</Badge>)}</p>
        </CardContent>
      </Card>
    </div>
  )
}

function TabsInline() {
  const tabs = [
    { label: 'Profile & AI', view: 'settings' as const },
    { label: 'Connected accounts', view: 'integrations' as const },
    { label: 'Product knowledge', view: 'products' as const },
  ]
  const setView = useAim(s => s.setView)
  const view = useAim(s => s.view)
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map(t => (
        <button key={t.view} onClick={() => setView(t.view)} className={cn(
          'rounded-full px-3.5 py-1.5 text-xs font-semibold transition',
          view === t.view ? 'bg-violet-600 text-white' : 'border bg-card text-zinc-600 hover:bg-muted'
        )}>{t.label}</button>
      ))}
    </div>
  )
}
