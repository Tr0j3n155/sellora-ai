'use client'

// ─── Workspace creation: first-workspace onboarding + "new workspace" flow ────

import React, { useState } from 'react'
import { useSaas, type WorkspaceInput } from '@/lib/aim/saas'
import { useAim } from '@/lib/aim/store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

const INDUSTRIES = ['Beauty & Lifestyle', 'Fashion & Apparel', 'Marketing & Advertising', 'Food & Beverage', 'Electronics', 'Home & Decor', 'Health & Wellness', 'Other']
const COUNTRIES = ['United Arab Emirates', 'Saudi Arabia', 'Egypt', 'Qatar', 'Kuwait', 'Jordan', 'Other']
const CURRENCIES = ['AED', 'SAR', 'EGP', 'QAR', 'KWD', 'USD', 'EUR']
const TIMEZONES = ['Asia/Dubai', 'Asia/Riyadh', 'Africa/Cairo', 'Asia/Kuwait', 'Asia/Amman', 'Europe/London']

export function WorkspaceFormFields({ value, onChange, compact }: {
  value: WorkspaceInput
  onChange: (patch: Partial<WorkspaceInput>) => void
  compact?: boolean
}) {
  return (
    <div className={cn('grid gap-4', compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2')}>
      <div className="space-y-1.5">
        <Label htmlFor="ws-name">Workspace name *</Label>
        <Input id="ws-name" required placeholder="e.g. Mohamed Store" value={value.name} onChange={e => onChange({ name: e.target.value })} />
        <p className="text-[11px] text-muted-foreground">Shown in the workspace switcher.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ws-biz">Business name *</Label>
        <Input id="ws-biz" required placeholder="e.g. Luna & Bloom" value={value.businessName} onChange={e => onChange({ businessName: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label>Industry</Label>
        <Select value={value.industry} onValueChange={v => onChange({ industry: v })}>
          <SelectTrigger aria-label="Industry"><SelectValue placeholder="Select industry" /></SelectTrigger>
          <SelectContent>{INDUSTRIES.map(i => <SelectItem key={i} value={i}>{i}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Country</Label>
        <Select value={value.country} onValueChange={v => onChange({ country: v })}>
          <SelectTrigger aria-label="Country"><SelectValue placeholder="Select country" /></SelectTrigger>
          <SelectContent>{COUNTRIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Currency</Label>
        <Select value={value.currency} onValueChange={v => onChange({ currency: v })}>
          <SelectTrigger aria-label="Currency"><SelectValue placeholder="Select currency" /></SelectTrigger>
          <SelectContent>{CURRENCIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label>Timezone</Label>
        <Select value={value.timezone} onValueChange={v => onChange({ timezone: v })}>
          <SelectTrigger aria-label="Timezone"><SelectValue placeholder="Select timezone" /></SelectTrigger>
          <SelectContent>{TIMEZONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="ws-web">Website</Label>
        <Input id="ws-web" type="url" placeholder="https://yourstore.com" value={value.website} onChange={e => onChange({ website: e.target.value })} />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="ws-desc">Business description</Label>
        <Textarea id="ws-desc" rows={3} placeholder="What does your business sell, and to whom?" value={value.description} onChange={e => onChange({ description: e.target.value })} />
      </div>
    </div>
  )
}

const EMPTY_INPUT: WorkspaceInput = {
  name: '', businessName: '', industry: 'Beauty & Lifestyle', country: 'United Arab Emirates',
  currency: 'AED', timezone: 'Asia/Dubai', website: '', description: '',
}

// ─── 9-step onboarding wizard ────────────────────────────────────────────────

const STEP_LABELS = [
  'Create account', 'Create workspace', 'Business information', 'Add products',
  'Connect social accounts', 'Invite team', 'Set business goals', 'Configure AI employee', 'Finish',
]

const CONNECTABLE = [
  { id: 'facebook', label: 'Facebook', icon: 'f' },
  { id: 'instagram', label: 'Instagram', icon: 'IG' },
  { id: 'tiktok', label: 'TikTok', icon: 'TT' },
  { id: 'snapchat', label: 'Snapchat', icon: 'SC' },
  { id: 'x', label: 'X', icon: '𝕏' },
  { id: 'whatsapp', label: 'WhatsApp', icon: 'WA' },
]

interface DraftProduct { name: string; price: string; category: string }
interface DraftInvite { email: string; role: string }

/** Full-page onboarding shown when a fresh account has no workspace yet. */
export function OnboardingView() {
  const createWorkspace = useSaas(s => s.createWorkspace)
  const currentUser = useSaas(s => s.currentUser)
  const logout = useSaas(s => s.logout)
  const [input, setInput] = useState<WorkspaceInput>(EMPTY_INPUT)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)
  const [audience, setAudience] = useState('')
  const [brandVoice, setBrandVoice] = useState('')
  const [products, setProducts] = useState<DraftProduct[]>([])
  const [draftProduct, setDraftProduct] = useState<DraftProduct>({ name: '', price: '', category: 'Handbags' })
  const [socials, setSocials] = useState<string[]>(['facebook', 'instagram'])
  const [invites, setInvites] = useState<DraftInvite[]>([])
  const [draftInvite, setDraftInvite] = useState<DraftInvite>({ email: '', role: 'Sales Agent' })
  const [goals, setGoals] = useState<string[]>(['Grow social following', 'Increase WhatsApp sales'])
  const [goalDraft, setGoalDraft] = useState('')
  const [autonomy, setAutonomy] = useState<'suggest' | 'approve_first' | 'auto_pilot'>('approve_first')
  const user = currentUser()

  const finish = async () => {
    setBusy(true)
    // single server transaction: workspace + membership + products + profile + AI config + invites
    const ws = await createWorkspace(
      { ...input, name: input.name.trim() || `${user?.name.split(' ')[0] ?? 'My'} Store`, businessName: input.businessName.trim() || input.name.trim() },
      { products, profile: { targetAudience: audience, brandVoice, goals: goals.filter(Boolean) }, aiConfig: { autonomy }, invites: invites.map(i => ({ email: i.email, name: '', role: i.role })), socials },
    )
    if (ws) {
      useAim.getState().addActivity({ kind: 'system', text: `Onboarding complete — workspace "${ws.businessName}" configured with ${products.length} product(s), ${socials.length} social platform(s), ${invites.length} invite(s) and AI autonomy "${autonomy}".`, view: 'dashboard' })
    }
    setBusy(false)
  }

  const stepHeader = (i: number) => {
    const done = i < step
    const active = i === step
    return (
      <button key={i} type="button" onClick={() => i <= step && setStep(i)} disabled={i > step}
        className={cn('flex items-center gap-1.5 rounded-full px-2 py-1 text-[10px] font-bold transition',
          active ? 'bg-violet-600 text-white' : done ? 'bg-emerald-100 text-emerald-700' : 'bg-muted text-zinc-400')}>
        <span aria-hidden>{done ? '✓' : i + 1}</span>
        <span className="hidden sm:inline">{STEP_LABELS[i]}</span>
      </button>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-10">
      <div className="w-full max-w-2xl">
        <div className="mb-6 text-center">
          <span aria-hidden className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-xl font-black text-white shadow-lg shadow-violet-500/30">✦</span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-zinc-900">
            {step === 0 ? `Welcome, ${user?.name.split(' ')[0] ?? 'there'}!` : `Step ${step + 1} of 9 — ${STEP_LABELS[step]}`}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            {step === 0 ? 'Your account is live. Nine quick steps and your AI employee starts working.' : 'Everything is optional except the workspace itself — you can finish anytime and edit later.'}
          </p>
        </div>

        {/* step rail */}
        <div className="mb-5 flex flex-wrap items-center justify-center gap-1.5">{STEP_LABELS.map((_, i) => stepHeader(i))}</div>

        <div className="rounded-2xl border bg-white p-6 shadow-sm">
          {step === 0 && (
            <div className="space-y-4 text-sm">
              <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
                <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500 text-sm font-bold text-white">✓</span>
                <div>
                  <p className="font-bold text-emerald-900">Account created — {user?.email}</p>
                  <p className="text-xs text-emerald-800">Email verified · password set · session secured. You can enable 2FA later in Account Settings.</p>
                </div>
              </div>
              <p className="text-muted-foreground">Next: create a workspace — a completely isolated home for one business (products, customers, conversations, social accounts, ads, team, billing and AI configuration).</p>
            </div>
          )}

          {step === 1 && (
            <form onSubmit={e => { e.preventDefault(); setStep(2) }} className="space-y-4">
              <WorkspaceFormFields value={input} onChange={patch => setInput(v => ({ ...v, ...patch }))} />
              <div className="rounded-xl bg-violet-50 p-3.5 text-xs leading-relaxed text-violet-900 ring-1 ring-inset ring-violet-200">
                On finish, Sellora automatically prepares: <span className="font-semibold">owner role for you</span>, default AI employee configuration,
                empty catalog and CRM, clean integrations and a Starter trial subscription.
              </div>
            </form>
          )}

          {step === 2 && (
            <div className="space-y-4 text-sm">
              <p className="text-muted-foreground">Tell the AI more about your business — it uses this for every post, reply and campaign.</p>
              <div className="space-y-1.5">
                <Label>Target audience</Label>
                <Input placeholder="e.g. Women 20–40 in UAE & GCC, mid-to-premium income" value={audience} onChange={e => setAudience(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Brand voice</Label>
                <Input placeholder="e.g. Elegant, warm, confident — never pushy" value={brandVoice} onChange={e => setBrandVoice(e.target.value)} />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">Add the products your AI will learn to sell (name + price is enough for now — full knowledge base can be edited later).</p>
              {products.map((p, i) => (
                <div key={i} className="flex items-center gap-2 rounded-lg border p-2.5 text-xs">
                  <span className="font-bold">{p.name}</span>
                  <span className="text-muted-foreground">{p.category} · AED {p.price}</span>
                  <button className="ml-auto text-rose-500 hover:underline" onClick={() => setProducts(prev => prev.filter((_, x) => x !== i))}>remove</button>
                </div>
              ))}
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="Product name" value={draftProduct.name} onChange={e => setDraftProduct(p => ({ ...p, name: e.target.value }))} aria-label="Product name" />
                <Input placeholder="Price (AED)" type="number" value={draftProduct.price} onChange={e => setDraftProduct(p => ({ ...p, price: e.target.value }))} aria-label="Product price" />
                <Input placeholder="Category" value={draftProduct.category} onChange={e => setDraftProduct(p => ({ ...p, category: e.target.value }))} aria-label="Product category" />
              </div>
              <Button size="sm" variant="outline" disabled={!draftProduct.name.trim()} onClick={() => { setProducts(prev => [...prev, draftProduct]); setDraftProduct({ name: '', price: '', category: 'Handbags' }) }}>+ Add product</Button>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">Choose platforms to connect (you&apos;ll authorise each one later — nothing connects for real in this prototype).</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {CONNECTABLE.map(s => {
                  const active = socials.includes(s.id)
                  return (
                    <button key={s.id} type="button" onClick={() => setSocials(prev => active ? prev.filter(x => x !== s.id) : [...prev, s.id])}
                      className={cn('flex items-center gap-2 rounded-lg border p-3 text-left transition', active ? 'border-violet-400 bg-violet-50' : 'hover:bg-muted/50')}>
                      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-[9px] font-black text-white">{s.icon}</span>
                      <span className="text-xs font-bold">{s.label}</span>
                      {active && <span aria-hidden className="ml-auto text-violet-600">✓</span>}
                    </button>
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground">Multiple accounts per platform are supported after setup — e.g. @brand_main + @brand_store.</p>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">Invite teammates — each gets a role with granular permissions (you can customise everything later in Roles &amp; Permissions).</p>
              {invites.map((iv, i) => (
                <div key={i} className="flex items-center gap-2 rounded-lg border p-2.5 text-xs">
                  <span className="font-bold">{iv.email}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold">{iv.role}</span>
                  <button className="ml-auto text-rose-500 hover:underline" onClick={() => setInvites(prev => prev.filter((_, x) => x !== i))}>remove</button>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="teammate@company.com" type="email" value={draftInvite.email} onChange={e => setDraftInvite(p => ({ ...p, email: e.target.value }))} aria-label="Invite email" />
                <Select value={draftInvite.role} onValueChange={v => setDraftInvite(p => ({ ...p, role: v }))}>
                  <SelectTrigger aria-label="Invite role"><SelectValue /></SelectTrigger>
                  <SelectContent>{['Admin', 'Marketing Manager', 'Sales Manager', 'Sales Agent', 'Content Manager', 'Support Agent', 'Analyst'].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <Button size="sm" variant="outline" disabled={!draftInvite.email.includes('@')} onClick={() => { setInvites(prev => [...prev, draftInvite]); setDraftInvite({ email: '', role: 'Sales Agent' }) }}>+ Add invite</Button>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">Set measurable goals — your AI uses them to prioritise actions.</p>
              {goals.map((g, i) => (
                <div key={i} className="flex items-center gap-2 rounded-lg border p-2.5 text-xs">
                  <span aria-hidden className="text-violet-600">◎</span>
                  <span className="flex-1">{g}</span>
                  <button className="text-rose-500 hover:underline" onClick={() => setGoals(prev => prev.filter((_, x) => x !== i))}>remove</button>
                </div>
              ))}
              <div className="flex gap-2">
                <Input placeholder="e.g. Reach AED 50k monthly revenue" value={goalDraft} onChange={e => setGoalDraft(e.target.value)} aria-label="New goal" />
                <Button size="sm" variant="outline" disabled={!goalDraft.trim()} onClick={() => { setGoals(prev => [...prev, goalDraft.trim()]); setGoalDraft('') }}>+ Add</Button>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">How autonomous should your AI employee be? Every paid or outbound action always requires explicit approval unless you change it.</p>
              {([
                { id: 'suggest', title: 'Suggest only', desc: 'AI drafts everything; you approve every action.' },
                { id: 'approve_first', title: 'Approve first (recommended)', desc: 'AI executes safe actions, asks approval for publishing, spending and messaging.' },
                { id: 'auto_pilot', title: 'Autopilot', desc: 'AI executes everything within permissions — paid actions still require approval.' },
              ] as const).map(a => (
                <button key={a.id} type="button" onClick={() => setAutonomy(a.id)} className={cn('block w-full rounded-lg border p-3 text-left transition', autonomy === a.id ? 'border-violet-400 bg-violet-50' : 'hover:bg-muted/50')}>
                  <p className="text-sm font-bold">{a.title}</p>
                  <p className="text-xs text-muted-foreground">{a.desc}</p>
                </button>
              ))}
            </div>
          )}

          {step === 8 && (
            <div className="space-y-4 text-sm">
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-violet-700">Setup summary</p>
                <ul className="mt-2 space-y-1 text-xs text-violet-950">
                  <li>✓ Workspace: <b>{input.name || `${user?.name.split(' ')[0] ?? 'My'} Store`}</b> ({input.industry}, {input.country})</li>
                  <li>✓ {products.length} product(s) will be created: {products.map(p => p.name).join(', ') || 'none yet'}</li>
                  <li>✓ {socials.length} platform(s) ready to connect: {socials.join(', ') || 'none'}</li>
                  <li>✓ {invites.length} invite(s) queued: {invites.map(iv => iv.email).join(', ') || 'none'}</li>
                  <li>✓ {goals.length} goal(s) · AI autonomy: <b>{autonomy.replace('_', ' ')}</b></li>
                </ul>
              </div>
              <p className="text-xs text-muted-foreground">Pressing finish creates the workspace with all of the above. You can change everything in Workspace Settings later.</p>
            </div>
          )}

          <div className="mt-5 flex items-center justify-between">
            <div className="flex gap-2">
              {step > 0 && <Button type="button" variant="outline" size="sm" onClick={() => setStep(s => s - 1)}>← Back</Button>}
              <button type="button" onClick={() => logout()} className="px-2 text-xs font-medium text-zinc-500 hover:text-zinc-800">Sign out</button>
            </div>
            <div className="flex gap-2">
              {step < 8 && (
                <>
                  {step > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setStep(s => s + 1)}>Skip</Button>}
                  <Button type="button" disabled={step === 1 && (!input.name.trim() || !input.businessName.trim())} onClick={() => setStep(s => s + 1)} className="bg-violet-600 text-white hover:bg-violet-500">
                    Continue →
                  </Button>
                </>
              )}
              {step === 8 && (
                <Button type="button" onClick={finish} disabled={busy} className="bg-emerald-600 text-white hover:bg-emerald-500">
                  {busy ? 'Creating workspace…' : '✦ Finish & launch my AI employee'}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
