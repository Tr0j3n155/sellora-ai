'use client'

import React, { useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { useSaas } from '@/lib/aim/saas'
import { AD_PLATFORM_LABEL, campaignKpis, fmtAed, fmtNum, generateCampaign, uid, nowIso } from '@/lib/aim/engine'
import { AiBanner, MockImage, PlatformIcon, SectionTitle, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import type { AdCampaign, AdCreative, AdPlatform } from '@/lib/aim/types'

function KpiCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border bg-card p-3.5 shadow-sm">
      <p className="truncate text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  )
}

function CampaignCard({ campaign, onPreview }: { campaign: AdCampaign; onPreview: () => void }) {
  const store = useAim()
  const k = campaignKpis(campaign)
  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <PlatformIcon platform={campaign.platform} />
          <div className="min-w-0 flex-1">
            <CardTitle className="truncate text-sm">{campaign.name}</CardTitle>
            <p className="text-[11px] text-muted-foreground">{AD_PLATFORM_LABEL[campaign.platform]} · {campaign.objective} · {campaign.createdBy === 'ai' ? '✦ planned by AI' : 'manual'}</p>
          </div>
          <StatusBadge status={campaign.status} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <KpiCard label="Spend" value={fmtAed(campaign.spend)} />
          <KpiCard label="CTR" value={`${k.ctr.toFixed(2)}%`} />
          <KpiCard label="Purchases" value={fmtNum(campaign.purchases)} />
          <KpiCard label="ROAS" value={`${k.roas.toFixed(1)}×`} sub={k.roas >= 4 ? 'above target' : 'below 4.0 target'} />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Daily budget {fmtAed(campaign.dailyBudget)}</span>
            <span>Reach {fmtNum(campaign.reach)}</span>
          </div>
          <Progress value={campaign.status === 'active' ? 68 : campaign.status === 'paused' ? 30 : 0} className="h-1.5" />
        </div>
        <p className="text-xs text-muted-foreground">Audience: {campaign.audience.gender ? `${campaign.audience.gender} ` : ''}{campaign.audience.ageMin}–{campaign.audience.ageMax} · {campaign.audience.location} · {campaign.audience.interests.join(', ')}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={onPreview}>Preview campaign</Button>
          {campaign.status === 'active' && <Button size="sm" variant="outline" onClick={() => store.updateCampaign(campaign.id, { status: 'paused' })}>Pause</Button>}
          {campaign.status === 'paused' && <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" onClick={() => store.updateCampaign(campaign.id, { status: 'active' })}>Resume</Button>}
        </div>
      </CardContent>
    </Card>
  )
}

export function AdsView() {
  const store = useAim()
  const { campaigns, products } = store
  const [preview, setPreview] = useState<AdCampaign | null>(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [wizardOpen, setWizardOpen] = useState(false)

  const active = campaigns.filter(c => c.status === 'active')
  const agg = active.reduce((a, c) => ({
    spend: a.spend + c.spend, impressions: a.impressions + c.impressions, reach: a.reach + c.reach,
    clicks: a.clicks + c.clicks, leads: a.leads + c.leads, purchases: a.purchases + c.purchases, revenue: a.revenue + c.revenue,
  }), { spend: 0, impressions: 0, reach: 0, clicks: 0, leads: 0, purchases: 0, revenue: 0 })
  const ctr = agg.impressions ? (agg.clicks / agg.impressions) * 100 : 0
  const cpc = agg.clicks ? agg.spend / agg.clicks : 0
  const cpm = agg.impressions ? (agg.spend / agg.impressions) * 1000 : 0
  const cpa = agg.purchases ? agg.spend / agg.purchases : 0
  const roas = agg.spend ? agg.revenue / agg.spend : 0

  return (
    <div className="space-y-6">
      <AiBanner icon="◎" message={`Your AI detected that "Aurora Launch — UAE Women" is generating more conversions at lower CPA than yesterday — it requested a 25% budget increase (waiting for your approval). The "Waterproof Test" creative was paused automatically for wasting spend.`} action="Open Approval Center" onAction={() => store.setView('approvals')} />

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <KpiCard label="Ad spend" value={fmtAed(agg.spend)} sub="last 7 days" />
        <KpiCard label="Impressions" value={fmtNum(agg.impressions)} />
        <KpiCard label="Reach" value={fmtNum(agg.reach)} />
        <KpiCard label="Clicks" value={fmtNum(agg.clicks)} />
        <KpiCard label="CTR" value={`${ctr.toFixed(2)}%`} />
        <KpiCard label="CPC" value={fmtAed(cpc)} />
        <KpiCard label="CPM" value={fmtAed(cpm)} />
        <KpiCard label="Leads" value={fmtNum(agg.leads)} />
        <KpiCard label="Purchases" value={fmtNum(agg.purchases)} />
        <KpiCard label="CPA" value={fmtAed(cpa)} />
        <KpiCard label="Revenue" value={fmtAed(agg.revenue)} sub="attributed" />
        <KpiCard label="ROAS" value={`${roas.toFixed(1)}×`} sub="target ≥ 4.0×" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle title="Campaigns · Ad sets · Ads · Audiences" sub="Nothing launches or spends without your explicit approval — mock activation only" />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setWizardOpen(true)}>8-step campaign builder</Button>
          <Button onClick={() => setCreateOpen(true)} className="bg-violet-600 text-white hover:bg-violet-700">✦ New AI campaign</Button>
        </div>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
        {campaigns.map(c => <CampaignCard key={c.id} campaign={c} onPreview={() => setPreview(c)} />)}
      </div>

      <CampaignPreviewDialog campaign={preview} onClose={() => setPreview(null)} />
      <CampaignCreator open={createOpen} onClose={() => setCreateOpen(false)} />
      <CampaignWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />
    </div>
  )
}

// ─── Campaign preview ────────────────────────────────────────────────────────

function CampaignPreviewDialog({ campaign, onClose }: { campaign: AdCampaign | null; onClose: () => void }) {
  const store = useAim()
  if (!campaign) return null
  const k = campaignKpis(campaign)
  return (
    <Dialog open={!!campaign} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{campaign.name} — full preview</DialogTitle></DialogHeader>
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-3 rounded-lg border p-3 text-xs sm:grid-cols-4">
            <div><p className="text-muted-foreground">Objective</p><p className="font-bold">{campaign.objective}</p></div>
            <div><p className="text-muted-foreground">Budget</p><p className="font-bold">{fmtAed(campaign.dailyBudget)}/day</p></div>
            <div><p className="text-muted-foreground">Structure</p><p className="font-bold">{campaign.structure.adSets} ad sets × {campaign.structure.adsPerSet} ads</p></div>
            <div><p className="text-muted-foreground">Status</p><StatusBadge status={campaign.status} /></div>
          </div>
          <div className="rounded-lg border p-3 text-xs">
            <p className="font-semibold">Target audience</p>
            <p className="mt-1 text-muted-foreground">{campaign.audience.gender ? `${campaign.audience.gender}, ` : ''}{campaign.audience.ageMin}–{campaign.audience.ageMax} · {campaign.audience.location} · interests: {campaign.audience.interests.join(', ')}</p>
            {campaign.status !== 'draft' && <p className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground"><span>ROAS {k.roas.toFixed(1)}×</span><span>CPA {fmtAed(k.cpa)}</span><span>CTR {k.ctr.toFixed(2)}%</span></p>}
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold">Ad sets &amp; audiences</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(campaign.adSetsDetail ?? Array.from({ length: campaign.structure.adSets }, (_, i) => ({
                id: `${campaign.id}-set-${i}`, name: `Ad set ${i + 1}`, audience: `${campaign.audience.gender ?? 'All'} ${campaign.audience.ageMin}–${campaign.audience.ageMax} · ${campaign.audience.location}`,
                dailyBudget: Math.round(campaign.dailyBudget / campaign.structure.adSets), ads: campaign.structure.adsPerSet,
              }))).map(s => (
                <div key={s.id} className="rounded-lg border p-2.5 text-xs">
                  <div className="flex items-center justify-between"><p className="font-bold">◎ {s.name}</p><Badge variant="secondary" className="text-[10px]">{fmtAed(s.dailyBudget)}/day</Badge></div>
                  <p className="mt-1 text-muted-foreground">Audience: {s.audience}</p>
                  <p className="text-muted-foreground">{s.ads} ads · optimized for {campaign.objective.toLowerCase()}</p>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 flex items-center justify-between text-xs font-semibold">
              <span>A/B/C creatives {campaign.creatives.length > 1 && <span className="ml-2 font-normal text-muted-foreground">(side-by-side comparison)</span>}</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {campaign.creatives.map(cr => {
                const ctrV = cr.metrics.impressions ? (cr.metrics.clicks / cr.metrics.impressions) * 100 : 0
                const cpaV = cr.metrics.conversions ? campaign.spend / Math.max(1, campaign.creatives.length) / cr.metrics.conversions : 0
                const best = campaign.creatives.length > 1 && campaign.creatives.every(x => x.metrics.impressions > 0) &&
                  campaign.creatives.reduce((best, x) => (x.metrics.clicks / x.metrics.impressions > best.metrics.clicks / best.metrics.impressions ? x : best), campaign.creatives[0]).id === cr.id
                return (
                  <div key={cr.id} className={cn('overflow-hidden rounded-lg border', best && 'ring-2 ring-emerald-400')}>
                    <MockImage palette={cr.palette} motif={cr.motif} aspect="4:5" text={cr.headline} logo label={`Ad creative ${cr.variant}`} />
                    <div className="space-y-1.5 p-2.5">
                      <div className="flex items-center justify-between">
                        <Badge variant="secondary" className="text-[10px]">Variant {cr.variant}</Badge>
                        {best && <Badge className="bg-emerald-100 text-[9px] font-bold text-emerald-700">winner</Badge>}
                      </div>
                      <p className="text-[11px] font-bold leading-snug">{cr.headline}</p>
                      <p className="text-[11px] leading-snug text-muted-foreground">{cr.primaryText}</p>
                      <p className="text-[10px] text-muted-foreground">CTA: {cr.cta} · {cr.audience}</p>
                      {cr.metrics.impressions > 0 && (
                        <div className="grid grid-cols-3 gap-1 border-t pt-1.5 text-center text-[10px]">
                          <span><b className="block">{fmtNum(cr.metrics.impressions)}</b>impr.</span>
                          <span><b className="block text-violet-700">{ctrV.toFixed(2)}%</b>CTR</span>
                          <span><b className="block">{fmtNum(cr.metrics.conversions)}</b>conv.</span>
                        </div>
                      )}
                      {cpaV > 0 && cr.metrics.conversions > 0 && <p className="text-center text-[10px] text-muted-foreground">CPA ≈ {fmtAed(cpaV)}</p>}
                    </div>
                  </div>
                )
              })}
              {campaign.creatives.length === 0 && <p className="text-xs text-muted-foreground">Creatives will be generated by the AI before launch.</p>}
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Close</Button>
          {campaign.status === 'draft' && (
            <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => {
              store.updateCampaign(campaign.id, { status: 'pending_approval' })
              store.addApproval({
                id: `apr-${Date.now()}`, type: 'launch_ads', action: `Launch ad campaign "${campaign.name}"`,
                reasoning: 'Campaign plan validated against your ROAS target and audience history. Explicit approval required before any spend.',
                target: `${AD_PLATFORM_LABEL[campaign.platform]} · ${campaign.audience.gender ?? 'All'} ${campaign.audience.ageMin}–${campaign.audience.ageMax} · ${campaign.audience.location}`,
                preview: `${campaign.structure.adSets} ad sets × ${campaign.structure.adsPerSet} ads · ${fmtAed(campaign.dailyBudget)}/day · ${campaign.creatives.length} creatives`,
                expectedResult: 'Projected ROAS 3.8–4.6 based on comparable campaigns',
                status: 'pending', createdAt: new Date().toISOString(),
              })
              store.addActivity({ kind: 'ads', text: `Campaign "${campaign.name}" submitted for approval — no spend until approved`, view: 'approvals' })
              onClose()
            }}>Submit for approval</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── AI campaign creator ─────────────────────────────────────────────────────

function CampaignCreator({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useAim()
  const { products } = store
  const [instruction, setInstruction] = useState('I want to sell the Aurora handbag to women aged 20-35 in Dubai')
  const [platform, setPlatform] = useState<AdPlatform>('meta_ads')
  const [plan, setPlan] = useState<AdCampaign | null>(null)

  const create = () => {
    const product = products.find(p => instruction.toLowerCase().includes(p.name.split(' ')[0].toLowerCase()))
    const campaign = generateCampaign({
      instruction, productName: product?.name ?? products[0].name, product,
      audience: extractAudience(instruction), platform,
    })
    store.addCampaign(campaign)
    store.addApproval({
      id: `apr-${Date.now()}`, type: 'launch_ads',
      action: `Launch ad campaign "${campaign.name}"`,
      reasoning: `You said: "${instruction}". I built the audience from your instruction, matched ${product?.name ?? 'the product'}'s best sales arguments, and generated ${campaign.creatives.length} creatives for A/B testing. No money is spent until you approve.`,
      target: `${AD_PLATFORM_LABEL[platform]} · ${campaign.audience.gender ?? ''} ${campaign.audience.ageMin}–${campaign.audience.ageMax} · ${campaign.audience.location}`,
      preview: `Daily budget ${fmtAed(campaign.dailyBudget)} · ${campaign.structure.adSets} ad sets · creatives: ${campaign.creatives.map(c => `"${c.headline}"`).join(' / ')}`,
      expectedResult: 'Estimated ROAS 3.8–4.6× based on your Aurora campaign baseline (7.2×).',
      status: 'pending', createdAt: new Date().toISOString(),
    })
    store.addActivity({ kind: 'ads', text: `Generated campaign plan for "${instruction}" — awaiting approval before launch`, view: 'ads' })
    setPlan(campaign)
  }

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) { setPlan(null); onClose() } }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>✦ AI Campaign Creator</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Tell the AI what you want to sell and to whom</Label>
            <Textarea value={instruction} onChange={e => setInstruction(e.target.value)} className="min-h-16" aria-label="Campaign instruction" />
            <p className="text-[11px] text-muted-foreground">e.g. &ldquo;I want to sell Product X to women aged 20-35 in Dubai&rdquo;</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Platform</Label>
              <Select value={platform} onValueChange={v => setPlatform(v as AdPlatform)}>
                <SelectTrigger aria-label="Ad platform"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(AD_PLATFORM_LABEL) as AdPlatform[]).map(p => <SelectItem key={p} value={p}>{AD_PLATFORM_LABEL[p]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button onClick={create} className="w-full bg-violet-600 text-white hover:bg-violet-700">✦ Generate campaign plan</Button>
            </div>
          </div>

          {plan && (
            <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/60 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="bg-violet-600 text-white">Campaign plan ready</Badge>
                <StatusBadge status={plan.status} />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div><p className="text-muted-foreground">Objective</p><p className="font-bold">{plan.objective}</p></div>
                <div><p className="text-muted-foreground">Audience</p><p className="font-bold">{plan.audience.gender} {plan.audience.ageMin}–{plan.audience.ageMax}</p></div>
                <div><p className="text-muted-foreground">Location</p><p className="font-bold">{plan.audience.location}</p></div>
                <div><p className="text-muted-foreground">Budget</p><p className="font-bold">{fmtAed(plan.dailyBudget)}/day</p></div>
              </div>
              <p className="text-[11px] text-muted-foreground">Interests: {plan.audience.interests.join(', ')} · Structure: {plan.structure.adSets} ad sets × {plan.structure.adsPerSet} ads</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {plan.creatives.map(cr => (
                  <div key={cr.id} className="rounded-lg border bg-white p-2.5">
                    <MockImage palette={cr.palette} motif={cr.motif} aspect="4:5" text={cr.headline} logo label={`Generated ad creative ${cr.variant}`} />
                    <p className="mt-1.5 text-[11px] font-bold leading-snug">{cr.headline}</p>
                    <p className="text-[10px] text-muted-foreground">{cr.primaryText}</p>
                    <Badge variant="secondary" className="mt-1 text-[10px]">Variant {cr.variant} · {cr.cta}</Badge>
                  </div>
                ))}
              </div>
              <p className="rounded-lg bg-amber-50 p-2.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                ⚠ Nothing is spent yet. The plan is waiting in your Approval Center — launch happens only after you explicitly approve.
              </p>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { setPlan(null); onClose() }}>Done</Button>
          {plan && <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => { store.setView('approvals'); setPlan(null); onClose() }}>Review in Approval Center →</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function extractAudience(t: string): string | undefined {
  const g = t.match(/women|men|female|male/i)?.[0]
  const age = t.match(/(\d{2})\s*-\s*(\d{2})/)
  const loc = t.match(/in\s+([a-z\s]+)$/i)?.[1]?.trim()
  const parts: string[] = []
  if (g) parts.push(g[0].toUpperCase() + g.slice(1))
  if (age) parts.push(`Ages ${age[1]}–${age[2]}`)
  if (loc) parts.push(loc.replace(/\b\w/g, c => c.toUpperCase()))
  return parts.length ? parts.join(' · ') : undefined
}

// ─── 8-step campaign builder (mock activation — nothing real launches) ──────

const WIZARD_STEPS = ['Objective', 'Product', 'Audience', 'Platform', 'Creative', 'Budget', 'Review', 'Approval'] as const

function CampaignWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const store = useAim()
  const can = useSaas(s => s.can('ads.create'))
  const { products } = store
  const [step, setStep] = useState(0)
  const [objective, setObjective] = useState('Conversions (Purchases)')
  const [productId, setProductId] = useState(products[0]?.id ?? '')
  const [gender, setGender] = useState('Women')
  const [ageMin, setAgeMin] = useState(22)
  const [ageMax, setAgeMax] = useState(38)
  const [location, setLocation] = useState('Dubai, Abu Dhabi')
  const [interests, setInterests] = useState('Luxury fashion, Online shopping')
  const [platform, setPlatform] = useState<AdPlatform>('meta_ads')
  const [dailyBudget, setDailyBudget] = useState(150)
  const [creativeCount, setCreativeCount] = useState(2)
  const [draft, setDraft] = useState<AdCampaign | null>(null)

  const product = products.find(p => p.id === productId)
  const audienceLabel = `${gender} ${ageMin}–${ageMax} · ${location}`

  const build = (): AdCampaign => {
    const palette = product?.palette ?? (['#7C3AED', '#170024'] as [string, string])
    const creatives: AdCreative[] = Array.from({ length: creativeCount }, (_, i) => ({
      id: uid('acr'), name: `${product?.name ?? 'Product'} · Variant ${'ABC'[i]}`, variant: 'ABC'[i] as AdCreative['variant'],
      palette, motif: product?.motif ?? '✨',
      headline: [`${product?.name ?? 'This'} — Made for You`, `The ${product?.name ?? 'piece'} Everyone Is Asking About`, `"Where is that ${product?.category.toLowerCase() ?? 'piece'} from?"`][i % 3],
      primaryText: product ? `${product.benefits[0]}. ${fmtAed(product.price)} — free UAE delivery.` : 'Limited launch offer.',
      cta: 'Shop Now', audience: audienceLabel, metrics: { impressions: 0, clicks: 0, conversions: 0 },
    }))
    return {
      id: uid('ad'), name: `${product?.name ?? 'New'} — ${location.split(',')[0]}`, platform, objective,
      status: 'draft', audience: { gender, ageMin, ageMax, location, interests: interests.split(',').map(s => s.trim()).filter(Boolean) },
      dailyBudget, spend: 0, impressions: 0, reach: 0, clicks: 0, leads: 0, purchases: 0, revenue: 0,
      startDate: nowIso(), structure: { adSets: 2, adsPerSet: creativeCount },
      adSetsDetail: [
        { id: 'w-set-1', name: 'Ad set 1 · Broad', audience: audienceLabel, dailyBudget: Math.round(dailyBudget / 2), ads: creativeCount },
        { id: 'w-set-2', name: 'Ad set 2 · Lookalike', audience: `Lookalike of purchasers · ${location}`, dailyBudget: Math.round(dailyBudget / 2), ads: creativeCount },
      ],
      creatives, createdBy: 'owner',
    }
  }

  const submit = () => {
    if (!draft) return
    store.addCampaign({ ...draft, status: 'pending_approval' })
    store.addApproval({
      id: `apr-${Date.now()}`, type: 'launch_ads', action: `Launch ad campaign "${draft.name}"`,
      reasoning: `Built with the 8-step builder: ${objective} on ${AD_PLATFORM_LABEL[platform]}, ${audienceLabel}, ${fmtAed(dailyBudget)}/day, ${draft.creatives.length} creatives. Explicit approval is required before any spend.`,
      target: `${AD_PLATFORM_LABEL[platform]} · ${audienceLabel}`,
      preview: `2 ad sets · ${draft.creatives.length} creatives · ${fmtAed(dailyBudget)}/day · headlines: ${draft.creatives.map(c => `"${c.headline}"`).join(' / ')}`,
      expectedResult: 'Projected ROAS 3.5–4.5× based on comparable campaigns (mock estimate)',
      status: 'pending', createdAt: nowIso(),
    })
    store.addActivity({ kind: 'ads', text: `8-step builder: campaign "${draft.name}" submitted for approval`, view: 'ads' })
    setDraft(null); setStep(0); onClose()
  }

  const stepBtn = (i: number) => (
    <button key={i} onClick={() => setStep(i)} aria-label={`Go to step ${i + 1}`}
      className={cn('h-1.5 flex-1 rounded-full transition', i <= step ? 'bg-violet-600' : 'bg-muted')} />
  )

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) { setDraft(null); setStep(0); onClose() } }}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Campaign builder</DialogTitle>
          <DialogDescription>Step {step + 1} of 8 — {WIZARD_STEPS[step]}. Launch is always gated by approval.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-1">{WIZARD_STEPS.map((_, i) => stepBtn(i))}</div>
        <div className="min-h-52 space-y-3 py-1 text-sm">
          {step === 0 && (
            <>
              <Label>Campaign objective</Label>
              {['Conversions (Purchases)', 'Traffic', 'Leads', 'Catalog Sales', 'Awareness'].map(o => (
                <button key={o} onClick={() => setObjective(o)} className={cn('block w-full rounded-lg border p-2.5 text-left transition', objective === o ? 'border-violet-400 bg-violet-50' : 'hover:bg-muted/50')}>
                  <span className="text-sm font-semibold">{o}</span>
                  {o === 'Conversions (Purchases)' && <span className="ml-2 text-[10px] text-muted-foreground">recommended — matches your sales goal</span>}
                </button>
              ))}
            </>
          )}
          {step === 1 && (
            <>
              <Label>Promoted product</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {products.map(p => (
                  <button key={p.id} onClick={() => setProductId(p.id)} className={cn('flex items-center gap-2 rounded-lg border p-2.5 text-left transition', productId === p.id ? 'border-violet-400 bg-violet-50' : 'hover:bg-muted/50')}>
                    <span className="text-lg">{p.motif}</span>
                    <span className="min-w-0"><span className="block truncate text-xs font-bold">{p.name}</span><span className="text-[10px] text-muted-foreground">{fmtAed(p.price)} · {p.inventory} in stock</span></span>
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 2 && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Gender</Label>
                <Select value={gender} onValueChange={setGender}><SelectTrigger aria-label="Gender"><SelectValue /></SelectTrigger><SelectContent>{['Women', 'Men', 'All'].map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="space-y-1.5"><Label>Location</Label><Input value={location} onChange={e => setLocation(e.target.value)} aria-label="Location" /></div>
              <div className="space-y-1.5"><Label>Age min</Label><Input type="number" value={ageMin} onChange={e => setAgeMin(parseInt(e.target.value) || 18)} aria-label="Minimum age" /></div>
              <div className="space-y-1.5"><Label>Age max</Label><Input type="number" value={ageMax} onChange={e => setAgeMax(parseInt(e.target.value) || 65)} aria-label="Maximum age" /></div>
              <div className="col-span-2 space-y-1.5"><Label>Interests (comma separated)</Label><Input value={interests} onChange={e => setInterests(e.target.value)} aria-label="Interests" /></div>
            </div>
          )}
          {step === 3 && (
            <>
              <Label>Platform</Label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(AD_PLATFORM_LABEL) as AdPlatform[]).map(p => (
                  <button key={p} onClick={() => setPlatform(p)} className={cn('flex items-center gap-2 rounded-lg border p-2.5 transition', platform === p ? 'border-violet-400 bg-violet-50' : 'hover:bg-muted/50')}>
                    <PlatformIcon platform={p} size="sm" /><span className="text-xs font-semibold">{AD_PLATFORM_LABEL[p]}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 4 && (
            <>
              <Label>Creative variations for A/B testing</Label>
              <div className="flex gap-2">
                {[1, 2, 3].map(n => (
                  <button key={n} onClick={() => setCreativeCount(n)} className={cn('flex-1 rounded-lg border p-3 text-center transition', creativeCount === n ? 'border-violet-400 bg-violet-50' : 'hover:bg-muted/50')}>
                    <span className="block text-xl font-black">{n}</span><span className="text-[10px] text-muted-foreground">variant{n > 1 ? 's' : ''}</span>
                  </button>
                ))}
              </div>
              {product && <p className="text-xs text-muted-foreground">Headlines will be generated from {product.name}&apos;s best sales arguments — editable after creation.</p>}
            </>
          )}
          {step === 5 && (
            <>
              <Label>Daily budget (AED)</Label>
              <Input type="number" value={dailyBudget} onChange={e => setDailyBudget(Math.max(20, parseInt(e.target.value) || 20))} aria-label="Daily budget" />
              <div className="flex flex-wrap gap-1.5">{[80, 150, 300, 500].map(b => <Button key={b} size="sm" variant="outline" onClick={() => setDailyBudget(b)}>{fmtAed(b)}</Button>)}</div>
              <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800 ring-1 ring-inset ring-amber-200">Budget changes require the ads.budget permission — the AI cannot alter spend without approval.</p>
            </>
          )}
          {step === 6 && (
            <div className="space-y-2">
              {(() => {
                const d = draft ?? build()
                if (!draft) setDraft(d)
                return (
                  <>
                    <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 text-xs">
                      <div><p className="text-muted-foreground">Campaign</p><p className="font-bold">{d.name}</p></div>
                      <div><p className="text-muted-foreground">Objective</p><p className="font-bold">{d.objective}</p></div>
                      <div><p className="text-muted-foreground">Audience</p><p className="font-bold">{audienceLabel}</p></div>
                      <div><p className="text-muted-foreground">Platform</p><p className="font-bold">{AD_PLATFORM_LABEL[platform]}</p></div>
                      <div><p className="text-muted-foreground">Budget</p><p className="font-bold">{fmtAed(dailyBudget)}/day</p></div>
                      <div><p className="text-muted-foreground">Structure</p><p className="font-bold">2 ad sets × {creativeCount} ads</p></div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {d.creatives.map(cr => <MockImage key={cr.id} palette={cr.palette} motif={cr.motif} aspect="4:5" text={cr.headline} label={`Preview ${cr.variant}`} />)}
                    </div>
                  </>
                )
              })()}
            </div>
          )}
          {step === 7 && (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-bold">⚠ Approval gate — the last step</p>
                <p className="mt-1">Submitting sends this campaign to the Approval Center as <b>pending</b>. No budget is spent, no ads are live — the campaign activates in mock mode only after explicit approval.</p>
              </div>
              {can ? (
                <p className="text-xs text-muted-foreground">You have the ads.create permission, so you can submit this campaign for approval.</p>
              ) : (
                <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-800 ring-1 ring-inset ring-rose-200">Your role is missing ads.create — ask an admin to submit, or try the AI route with permission.</p>
              )}
            </div>
          )}
        </div>
        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={step === 0} onClick={() => setStep(s => s - 1)}>← Back</Button>
          {step < 7
            ? <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => { if (step === 6 && !draft) setDraft(build()); setStep(s => s + 1) }}>Next: {WIZARD_STEPS[step + 1]} →</Button>
            : <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={!can || !draft} onClick={submit}>Submit for approval</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
