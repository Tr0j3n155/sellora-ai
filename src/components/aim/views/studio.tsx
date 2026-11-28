'use client'

import React, { useState } from 'react'
import { useAim } from '@/lib/aim/store'
import {
  dateOf, generateContent, generateImageSpec, variationOf,
} from '@/lib/aim/engine'
import { AiBanner, MockImage, PlatformBadge, PlatformIcon, SectionTitle, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import type { Aspect, ContentFormat, ContentItem, GeneratedImage } from '@/lib/aim/types'
import { CONTENT_FORMATS } from '@/lib/aim/types'

const OBJECTIVES = ['Product awareness', 'Launch promotion', 'Engagement', 'Drive DMs', 'Seasonal campaign', 'Gifting promotion', 'Brand authority']
const TONES = ['Elegant & warm', 'Sensual & poetic', 'Playful & energetic', 'Professional & proud', 'Authentic', 'Exciting']
const IMAGE_STYLES = ['Editorial luxury', 'Bright minimal', 'Dark glam', 'Golden hour', 'Studio product', 'Lifestyle flat-lay']
const ASPECTS: Aspect[] = ['1:1', '4:5', '9:16', '16:9']

// ─── Platform-accurate preview ───────────────────────────────────────────────

function ContentPreview({ item, image }: { item: ContentItem; image?: GeneratedImage }) {
  const profile = useAim(s => s.profile)
  const product = useAim(s => s.products.find(p => p.id === item.productId))
  const motif = product?.motif ?? '✨'
  const palette = product?.palette ?? (['#7C3AED', '#170024'] as [string, string])

  const isStory = item.format === 'instagram_story' || item.format.startsWith('tiktok')
  const aspect: Aspect = isStory ? '9:16' : item.format.startsWith('youtube') ? '16:9' : '4:5'

  const header = (
    <div className="flex items-center gap-2.5">
      <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-[11px] font-black text-white">LB</span>
      <div className="leading-tight">
        <p className="text-xs font-bold">{profile.name.toLowerCase().replace(/\s/g, '')}</p>
        <p className="text-[10px] text-zinc-500">Sponsored · {item.platform === 'linkedin' ? 'Promoted' : 'Dubai'}</p>
      </div>
    </div>
  )

  return (
    <div className="mx-auto w-full max-w-sm overflow-hidden rounded-xl border bg-white shadow-sm">
      {header}
      <div className="p-3">
        <MockImage palette={palette} motif={motif} aspect={aspect} text={image?.overlayText ?? item.headline} logo label={`Preview of ${item.title}`} src={image?.externalUrl} />
      </div>
      <div className="space-y-1.5 px-3 pb-3">
        <p className="text-xs"><span className="font-bold">{profile.name.toLowerCase().replace(/\s/g, '')}</span> <span className="whitespace-pre-line text-zinc-700">{item.caption.length > 140 ? item.caption.slice(0, 140) + '…' : item.caption}</span></p>
        <p className="text-[11px] font-medium text-sky-700">{item.hashtags.join(' ')}</p>
        <p className="pt-1 text-[11px] font-bold text-violet-700">{item.cta}</p>
        <p className="text-[10px] text-zinc-400">✦ Recommended slot: {item.recommendedTime}</p>
      </div>
    </div>
  )
}

// ─── Content generator panel ─────────────────────────────────────────────────

function GeneratorPanel({ onGenerated }: { onGenerated: (item: ContentItem) => void }) {
  const products = useAim(s => s.products)
  const integrations = useAim(s => s.integrations)
  const addContent = useAim(s => s.addContent)
  const addActivity = useAim(s => s.addActivity)
  const profile = useAim(s => s.profile)
  const [productId, setProductId] = useState(products[0]?.id ?? '')
  const [objective, setObjective] = useState(OBJECTIVES[1])
  const [format, setFormat] = useState<ContentFormat>('instagram_post')
  const [accountId, setAccountId] = useState<string>('default')
  const [audience, setAudience] = useState('Women 20–35, Dubai & GCC')
  const [tone, setTone] = useState(TONES[0])
  const [offer, setOffer] = useState('Free engraving this week')
  const [busy, setBusy] = useState(false)

  const product = products.find(p => p.id === productId)
  const fmtMeta = CONTENT_FORMATS.find(f => f.id === format)!
  const allowedFormats = CONTENT_FORMATS.filter(f => f.platform === fmtMeta.platform)
  const platformAccounts = integrations.filter(i => i.platform === fmtMeta.platform && !i.disabled)
  const effectiveAccount = accountId === 'default' ? platformAccounts.find(a => a.isDefault)?.id ?? platformAccounts[0]?.id : accountId

  const generate = async () => {
    if (!product) return
    setBusy(true)
    try {
      // real AI: the server writes the copy with the LLM (deterministic engine as fallback)
      const res = await fetch('/api/ai/generate-content', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ productId: product.id, productName: product.name, objective, platform: fmtMeta.platform, format, audience, tone, offer: offer || undefined }),
      })
      const data = await res.json()
      const drafts: ContentItem[] = data.items ?? []
      const item = drafts[0] ?? generateContent({
        productId: product.id, productName: product.name, product, objective,
        platform: fmtMeta.platform, format, audience, tone, offer: offer || undefined, createdBy: 'ai',
      })
      if (effectiveAccount) item.accountId = effectiveAccount
      addContent([item])
      addActivity({ kind: 'content', text: `Generated "${item.title}" for ${platformAccounts.find(a => a.id === effectiveAccount)?.handle ?? fmtMeta.platform} (${objective.toLowerCase()})${data.engine === 'llm' ? ' — AI-written copy' : ''}`, view: 'studio' })
      onGenerated(item)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="border-violet-200">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-500 text-sm font-bold text-white">✦</span>
          AI Content Creator
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Product</Label>
          <Select value={productId} onValueChange={setProductId}>
            <SelectTrigger aria-label="Product"><SelectValue /></SelectTrigger>
            <SelectContent>{products.map(p => <SelectItem key={p.id} value={p.id}>{p.name} — {p.category}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Objective</Label>
          <Select value={objective} onValueChange={setObjective}>
            <SelectTrigger aria-label="Objective"><SelectValue /></SelectTrigger>
            <SelectContent>{OBJECTIVES.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Platform &amp; format</Label>
          <div className="flex gap-2">
            <Select value={fmtMeta.platform} onValueChange={v => { const f = CONTENT_FORMATS.find(x => x.platform === v); if (f) setFormat(f.id) }}>
              <SelectTrigger className="w-2/5" aria-label="Platform"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[...new Set(CONTENT_FORMATS.map(f => f.platform))].map(p => (
                  <SelectItem key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={format} onValueChange={v => setFormat(v as ContentFormat)}>
              <SelectTrigger className="flex-1" aria-label="Format"><SelectValue /></SelectTrigger>
              <SelectContent>{allowedFormats.map(f => <SelectItem key={f.id} value={f.id}>{f.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Account</Label>
          <Select value={accountId} onValueChange={setAccountId} disabled={platformAccounts.length === 0}>
            <SelectTrigger aria-label="Account"><SelectValue placeholder="Connect an account first" /></SelectTrigger>
            <SelectContent>
              {platformAccounts.map(a => (
                <SelectItem key={a.id} value={a.id}>{a.handle} · {a.accountName}{a.isDefault ? ' (default)' : ''}</SelectItem>
              ))}
              {platformAccounts.length === 0 && <SelectItem value="none" disabled>No connected {fmtMeta.platform} account</SelectItem>}
            </SelectContent>
          </Select>
          <p className="text-[10px] text-muted-foreground">Multi-account supported — pick exactly where this content goes.</p>
        </div>
        <div className="space-y-1.5">
          <Label>Audience</Label>
          <Input value={audience} onChange={e => setAudience(e.target.value)} aria-label="Audience" />
        </div>
        <div className="space-y-1.5">
          <Label>Tone</Label>
          <Select value={tone} onValueChange={setTone}>
            <SelectTrigger aria-label="Tone"><SelectValue /></SelectTrigger>
            <SelectContent>{TONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Offer (optional)</Label>
          <Input value={offer} onChange={e => setOffer(e.target.value)} placeholder="e.g. 10% launch discount" aria-label="Offer" />
        </div>
        <div className="sm:col-span-2">
          <Button onClick={generate} disabled={busy || !product} className="w-full bg-violet-600 text-white hover:bg-violet-700 sm:w-auto">
            {busy ? '✦ Generating…' : '✦ Generate content'}
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">
            Brand voice applied: &ldquo;{profile.brandVoice}&rdquo; · The AI uses {product?.name ?? 'the selected product'}&rsquo;s full knowledge base (features, objections, FAQs, sales arguments).
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Image Studio ────────────────────────────────────────────────────────────

function ImageStudio() {
  const products = useAim(s => s.products)
  const images = useAim(s => s.images)
  const addImage = useAim(s => s.addImage)
  const addActivity = useAim(s => s.addActivity)
  const addContent = useAim(s => s.addContent)
  const [productId, setProductId] = useState(products[0]?.id ?? '')
  const [prompt, setPrompt] = useState('Create a luxury promotional image with golden-hour lighting and the Dubai skyline behind')
  const [style, setStyle] = useState(IMAGE_STYLES[0])
  const [aspect, setAspect] = useState<Aspect>('4:5')
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<GeneratedImage | null>(null)
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState('')
  const [useDialog, setUseDialog] = useState(false)
  const [carouselMode, setCarouselMode] = useState(false)
  const [carouselIds, setCarouselIds] = useState<string[]>([])

  const product = products.find(p => p.id === productId)

  const generate = async (variation?: GeneratedImage) => {
    setBusy(true)
    try {
      // real AI: server renders the image (falls back to a deterministic visual spec offline)
      const res = await fetch('/api/ai/generate-image', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ prompt, productId, productName: product?.name, style, aspect }),
      })
      const data = await res.json()
      const imgs: GeneratedImage[] = data.images ?? []
      if (imgs.length) {
        imgs.forEach(addImage)
        setSelected(imgs[0])
      } else {
        const img = generateImageSpec({ prompt, productId, productName: product?.name, style, product, aspect })
        addImage(img)
        setSelected(img)
      }
      addActivity({ kind: 'content', text: `Generated a marketing visual for ${product?.name ?? 'the brand'} in the Image Studio`, view: 'studio' })
    } finally {
      setBusy(false)
    }
  }

  const makeVariations = async () => {
    if (!selected) return
    setBusy(true)
    try {
      const res = await fetch('/api/ai/generate-image', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ prompt: selected.prompt, productId: selected.productId, style: selected.style, aspect: selected.aspect, count: 2 }),
      })
      const data = await res.json()
      const imgs: GeneratedImage[] = data.images ?? []
      if (imgs.length) imgs.forEach(addImage)
      else [1, 2].forEach(i => addImage(variationOf(selected, i)))
    } finally {
      setBusy(false)
    }
  }

  const attachToPost = (asAd: boolean) => {
    if (!selected || !product) return
    const item = generateContent({
      productId: product.id, productName: product.name, product,
      objective: asAd ? 'Paid campaign creative' : 'Product awareness',
      platform: 'instagram', format: 'instagram_post',
      audience: 'Women 20–35, Dubai & GCC', tone: 'Elegant & warm', createdBy: 'ai',
    })
    item.imageId = selected.id
    addContent([item])
    setUseDialog(false)
    addActivity({ kind: 'content', text: `Attached Image Studio visual to a new ${asAd ? 'ad-ready ' : ''}post draft`, view: 'studio' })
  }

  const attachAsCarousel = () => {
    if (!selected || !product) return
    if (carouselIds.length < 1) return
    // primary image + additional carousel children (Instagram allows up to 10)
    const ids = Array.from(new Set([selected.id, ...carouselIds])).slice(0, 10)
    const item = generateContent({
      productId: product.id, productName: product.name, product,
      objective: 'Product awareness', platform: 'instagram', format: 'instagram_carousel',
      audience: 'Women 20–35, Dubai & GCC', tone: 'Elegant & warm', createdBy: 'ai',
    })
    item.imageId = ids[0]
    item.payload = { carouselImages: ids.slice(1) }
    addContent([item])
    setUseDialog(false)
    setCarouselMode(false)
    setCarouselIds([])
    addActivity({ kind: 'content', text: `Created an Instagram carousel draft with ${ids.length} images (multi-image children containers on publish)`, view: 'studio' })
  }

  return (
    <div className="grid gap-6 grid-cols-1 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader className="pb-2"><CardTitle className="text-base">✦ AI Image Studio</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Product</Label>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger aria-label="Product for image"><SelectValue /></SelectTrigger>
              <SelectContent>{products.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Describe what you want</Label>
            <Textarea value={prompt} onChange={e => setPrompt(e.target.value)} className="min-h-20" aria-label="Image description" />
            <p className="text-[11px] text-muted-foreground">e.g. &ldquo;Create a luxury promotional image for this handbag&rdquo;</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Visual style</Label>
              <Select value={style} onValueChange={setStyle}>
                <SelectTrigger aria-label="Visual style"><SelectValue /></SelectTrigger>
                <SelectContent>{IMAGE_STYLES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Size</Label>
              <Select value={aspect} onValueChange={v => setAspect(v as Aspect)}>
                <SelectTrigger aria-label="Aspect ratio"><SelectValue /></SelectTrigger>
                <SelectContent>{ASPECTS.map(a => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={() => generate()} disabled={busy} className="w-full bg-violet-600 text-white hover:bg-violet-700">
            {busy ? '✦ Rendering…' : '✦ Generate image'}
          </Button>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Demo mode: renders styled placeholder creatives. The studio is API-ready — connect an image-generation provider in Integrations later and the same UI will render real images.
          </p>
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-3">
        {selected ? (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Selected creative</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <MockImage palette={selected.palette} motif={selected.motif} aspect={selected.aspect} text={selected.overlayText} logo={selected.withLogo} label="Selected AI creative" src={selected.externalUrl} />
              <div className="space-y-2.5">
                <p className="text-sm font-semibold" style={{ color: selected.palette[0] }}>{selected.style}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">&ldquo;{selected.prompt}&rdquo;</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{selected.aspect}</Badge>
                  {selected.withLogo && <Badge variant="secondary">Logo on</Badge>}
                  {selected.overlayText && <Badge variant="secondary">Text overlay</Badge>}
                  {selected.usedIn && <Badge className="bg-emerald-100 text-emerald-700">Used in {selected.usedIn}</Badge>}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => generate(selected)}>Regenerate</Button>
                  <Button size="sm" variant="outline" onClick={makeVariations} disabled={busy}>Variations</Button>
                  <Button size="sm" variant="outline" onClick={() => setEditing(e => !e)}>Add / edit text</Button>
                  <Button size="sm" variant="outline" onClick={() => { setSelected({ ...selected, withLogo: !selected.withLogo }) }}>{selected.withLogo ? 'Remove logo' : 'Add logo'}</Button>
                  <Button size="sm" variant="outline" onClick={() => { const idx = ASPECTS.indexOf(selected.aspect); setSelected({ ...selected, aspect: ASPECTS[(idx + 1) % ASPECTS.length] }) }}>Resize</Button>
                  <Button size="sm" variant="outline" onClick={() => setUseDialog(true)}>Use in post / ad</Button>
                </div>
                {editing && (
                  <div className="flex gap-2">
                    <Input value={editText} onChange={e => setEditText(e.target.value)} placeholder="Overlay text…" aria-label="Overlay text" />
                    <Button size="sm" onClick={() => { setSelected({ ...selected, overlayText: editText || selected.overlayText }); setEditing(false) }}>Apply</Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="flex h-56 items-center justify-center border-dashed">
            <p className="text-sm text-muted-foreground">Generate an image to preview it here</p>
          </Card>
        )}

        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Image library ({images.length})</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {images.map(img => (
              <button key={img.id} onClick={() => setSelected(img)} className={cn('overflow-hidden rounded-lg border-2 transition hover:shadow', selected?.id === img.id ? 'border-violet-500' : 'border-transparent')}>
                <MockImage palette={img.palette} motif={img.motif} aspect={img.aspect} text={img.overlayText} logo={img.withLogo} label={`Library image ${img.id}`} src={img.externalUrl} />
              </button>
            ))}
          </CardContent>
        </Card>
      </div>

      <Dialog open={useDialog} onOpenChange={(v) => { setUseDialog(v); if (!v) { setCarouselMode(false); setCarouselIds([]) } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{carouselMode ? 'Carousel images (pick 1–9 more)' : 'Use this creative'}</DialogTitle></DialogHeader>
          {carouselMode ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">The primary image is the selected creative. Instagram publishes up to 10 children containers — live mode requires public media URLs (handled by the publish pipeline via object storage).</p>
              <div className="grid max-h-56 grid-cols-4 gap-2 overflow-y-auto">
                {images.filter(i => i.id !== selected?.id).map(img => {
                  const picked = carouselIds.includes(img.id)
                  return (
                    <button key={img.id} type="button" aria-pressed={picked} onClick={() => setCarouselIds(prev => picked ? prev.filter(x => x !== img.id) : prev.length >= 9 ? prev : [...prev, img.id])} className={cn('rounded border-2 p-0.5', picked ? 'border-violet-500' : 'border-transparent')}>
                      <MockImage palette={img.palette} motif={img.motif} aspect={img.aspect} text={img.overlayText} logo={img.withLogo} label={`Carousel image ${img.id}`} src={img.externalUrl} className="h-16 w-full rounded" />
                    </button>
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground">{carouselIds.length} additional image{carouselIds.length === 1 ? '' : 's'} selected</p>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setCarouselMode(false)}>Back</Button>
                <Button className="bg-violet-600 text-white hover:bg-violet-700" disabled={carouselIds.length < 1} onClick={attachAsCarousel}>Create carousel draft ({carouselIds.length + 1} images)</Button>
              </DialogFooter>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">Attach &ldquo;{selected?.style}&rdquo; to a new draft. You can schedule or send it to Ads from the library.</p>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setUseDialog(false)}>Cancel</Button>
                <Button variant="outline" onClick={() => setCarouselMode(true)}>Carousel post…</Button>
                <Button variant="outline" onClick={() => attachToPost(true)}>Use in advertisement</Button>
                <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => attachToPost(false)}>Use in post</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ─── Multi-destination publish dialog ────────────────────────────────────────
// One post → many platforms. Each selected account becomes an independent
// destination with its own result. Platforms whose official API does not
// support publishing (Snapchat, WhatsApp) are shown as unavailable — they are
// never simulated as success.

function PublishDialog({ c, open, onClose }: { c: ContentItem; open: boolean; onClose: () => void }) {
  const store = useAim()
  const connected = store.integrations.filter(i => i.status === 'connected' && !i.disabled)
  const publishablePlatforms = new Set(['facebook', 'instagram', 'tiktok', 'x'])
  const selected = useState<Set<string>>(new Set(connected.filter(i => publishablePlatforms.has(i.platform) && i.isDefault).map(i => i.id)))[0]
  const [, force] = useState(0)

  const toggle = (id: string) => {
    if (selected.has(id)) selected.delete(id)
    else selected.add(id)
    force(n => n + 1)
  }

  const publish = () => {
    store.publishContent(c.id, [...selected].map(accountId => ({ accountId })))
    store.addActivity({ kind: 'content', text: `Published "${c.title}" to ${selected.size} destination${selected.size === 1 ? '' : 's'}`, view: 'social' })
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Publish &ldquo;{c.title}&rdquo;</DialogTitle>
          <p className="text-xs text-muted-foreground">Select destination accounts. Every destination gets an independent result — one platform failing never marks the whole post failed.</p>
        </DialogHeader>
        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {connected.map(i => {
            const canPost = publishablePlatforms.has(i.platform)
            const isSelected = selected.has(i.id)
            return (
              <label key={i.id} className={cn(
                'flex items-center gap-3 rounded-lg border p-3 text-sm transition',
                isSelected && 'border-violet-400 bg-violet-50',
                !canPost && 'opacity-60'
              )}>
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-violet-600"
                  disabled={!canPost}
                  checked={isSelected}
                  onChange={() => toggle(i.id)}
                  aria-label={`Publish to ${i.platform} · ${i.handle}`}
                />
                <span aria-hidden className="scale-90"><PlatformIcon platform={i.platform} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{i.accountName} <span className="text-muted-foreground">{i.handle}</span></p>
                  {!canPost && (
                    <p className="text-[11px] font-medium text-zinc-500">
                      {i.platform === 'snapchat'
                        ? 'Unavailable — Snapchat has no official organic publishing API'
                        : i.platform === 'whatsapp'
                          ? 'Unavailable — WhatsApp is a messaging platform (use conversations instead)'
                          : 'Publishing unavailable via the official API'}
                    </p>
                  )}
                  {i.connectionMode === 'sandbox' && canPost && (
                    <p className="text-[11px] text-amber-600">Sandbox mode — result will be labelled simulated</p>
                  )}
                </div>
                {i.isDefault && canPost && <Badge variant="secondary" className="text-[10px]">default</Badge>}
              </label>
            )
          })}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-violet-600 text-white hover:bg-violet-700" disabled={selected.size === 0} onClick={publish}>
            Publish to {selected.size} destination{selected.size === 1 ? '' : 's'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ─── Library item editor ─────────────────────────────────────────────────────

function LibraryItem({ c, onSelect, selected }: { c: ContentItem; onSelect: () => void; selected: boolean }) {
  const store = useAim()
  const [schedOpen, setSchedOpen] = useState(false)
  const [pubOpen, setPubOpen] = useState(false)
  const [schedDate, setSchedDate] = useState(new Date(Date.now() + 864e5).toISOString().slice(0, 10))
  const [schedTime, setSchedTime] = useState('19:30')
  const [editing, setEditing] = useState(false)
  const [caption, setCaption] = useState(c.caption)

  return (
    <Card className={cn('overflow-hidden transition', selected && 'ring-2 ring-violet-400')}>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-start gap-3">
          <div className="w-24 shrink-0">
            <MockImage palette={store.products.find(p => p.id === c.productId)?.palette ?? ['#7C3AED', '#170024']} motif={store.products.find(p => p.id === c.productId)?.motif} aspect="1:1" text={c.headline} label={`Creative for ${c.title}`} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={onSelect} className="truncate text-sm font-bold hover:text-violet-700">{c.title}</button>
              <PlatformBadge platform={c.platform} />
              <StatusBadge status={c.status} />
              {c.createdBy === 'ai' && <Badge variant="outline" className="text-[10px] text-violet-600">✦ AI</Badge>}
            </div>
            {editing ? (
              <div className="mt-2 space-y-2">
                <Textarea value={caption} onChange={e => setCaption(e.target.value)} className="min-h-24" aria-label="Edit caption" />
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => { store.updateContent(c.id, { caption }); setEditing(false) }}>Save</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
                </div>
              </div>
            ) : (
              <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-zinc-600">{c.caption.slice(0, 160)}{c.caption.length > 160 ? '…' : ''}</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
              <span>Headline: <span className="font-semibold text-zinc-700">{c.headline}</span></span>
              <span>CTA: <span className="font-semibold text-zinc-700">{c.cta}</span></span>
              <span>Slot: <span className="font-semibold text-zinc-700">{c.scheduledAt ? `${dateOf(c.scheduledAt)} ${new Date(c.scheduledAt).getHours()}:00` : c.recommendedTime}</span></span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {c.hashtags.slice(0, 4).map(h => <Badge key={h} variant="secondary" className="text-[10px]">{h}</Badge>)}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(e => !e)}>Edit</Button>
              <Button size="sm" variant="outline" onClick={() => { const item = generateContent({ productId: c.productId, productName: store.products.find(p => p.id === c.productId)?.name ?? 'Product', objective: c.objective, platform: c.platform, format: c.format, audience: c.audience, tone: c.tone, offer: c.offer }); store.addContent([item]); store.addActivity({ kind: 'content', text: `Regenerated "${c.title}" with a fresh angle`, view: 'studio' }) }}>✦ Regenerate</Button>
              <Button size="sm" variant="outline" onClick={() => store.duplicateContent(c.id)}>Duplicate</Button>
              <Button size="sm" variant="outline" onClick={() => setSchedOpen(true)}>Schedule</Button>
              {c.status !== 'published' && c.status !== 'partial' && (
                <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => setPubOpen(true)}>Publish…</Button>
              )}
              {c.status === 'partial' && (
                <Button size="sm" className="bg-amber-500 text-white hover:bg-amber-600" onClick={() => store.publishContent(c.id)}>Retry failed destinations</Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => store.deleteContent(c.id)} className="text-rose-600 hover:text-rose-700">Delete</Button>
            </div>
          </div>
        </div>
      </CardContent>

      <Dialog open={schedOpen} onOpenChange={setSchedOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Schedule &ldquo;{c.title}&rdquo;</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Platform account</Label>
              <Select defaultValue={c.platform}>
                <SelectTrigger aria-label="Account"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {store.integrations.filter(i => i.platform === c.platform && i.status !== 'disconnected').map(i => (
                    <SelectItem key={i.id} value={i.id}>{i.accountName} · {i.handle}</SelectItem>
                  ))}
                  {store.integrations.filter(i => i.platform === c.platform && i.status !== 'disconnected').length === 0 && (
                    <SelectItem value="none">No connected account</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input type="date" value={schedDate} onChange={e => setSchedDate(e.target.value)} aria-label="Schedule date" />
            </div>
            <div className="space-y-1.5">
              <Label>Time (GST)</Label>
              <Input type="time" value={schedTime} onChange={e => setSchedTime(e.target.value)} aria-label="Schedule time" />
            </div>
            <div className="flex items-end">
              <p className="text-[11px] text-muted-foreground">✦ AI suggests: {c.recommendedTime}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSchedOpen(false)}>Cancel</Button>
            <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => {
              const when = new Date(`${schedDate}T${schedTime}:00`).toISOString()
              store.scheduleContent(c.id, when)
              store.addActivity({ kind: 'content', text: `Scheduled "${c.title}" for ${dateOf(when)} ${schedTime} GST`, view: 'social' })
              setSchedOpen(false)
            }}>Schedule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PublishDialog c={c} open={pubOpen} onClose={() => setPubOpen(false)} />
    </Card>
  )
}

// ─── Main studio view ────────────────────────────────────────────────────────

export function StudioView() {
  const content = useAim(s => s.content)
  const [selectedItem, setSelectedItem] = useState<string | null>(null)
  const [tab, setTab] = useState('library')
  const [filter, setFilter] = useState<'all' | 'drafts' | 'scheduled' | 'published' | 'archived'>('all')
  const drafts = content.filter(c => c.status === 'draft')
  const scheduled = content.filter(c => c.status === 'scheduled')
  const published = content.filter(c => c.status === 'published')
  const failed = content.filter(c => c.status === 'failed')
  const archived = content.filter(c => c.status === 'archived')

  const shown = filter === 'all' ? content.filter(c => c.status !== 'archived')
    : filter === 'drafts' ? [...drafts, ...failed]
    : filter === 'scheduled' ? scheduled
    : filter === 'published' ? published
    : archived

  return (
    <div className="space-y-6">
      <AiBanner icon="◐" message={`Your AI wrote ${content.length} pieces this month and picked ${scheduled.length} publishing slots inside the 19:00–21:00 engagement window. New formats: Reels concepts, ad creatives, educational, engagement and promotional campaigns.`} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="library">Content Library</TabsTrigger>
          <TabsTrigger value="create">✦ Create</TabsTrigger>
          <TabsTrigger value="image">✦ Image Studio</TabsTrigger>
        </TabsList>

        <TabsContent value="create" className="mt-4 space-y-4">
          <GeneratorPanel onGenerated={(item) => { setSelectedItem(item.id); setTab('library') }} />
        </TabsContent>

        <TabsContent value="image" className="mt-4">
          <ImageStudio />
        </TabsContent>

        <TabsContent value="library" className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'drafts', 'scheduled', 'published', 'archived'] as const).map(f => {
              const n = f === 'all' ? content.filter(c => c.status !== 'archived').length : f === 'drafts' ? drafts.length + failed.length : f === 'scheduled' ? scheduled.length : f === 'published' ? published.length : archived.length
              return (
                <button key={f} onClick={() => setFilter(f)}
                  className={cn('rounded-full border px-3 py-1 text-xs font-semibold capitalize transition',
                    filter === f ? 'border-violet-300 bg-violet-50 text-violet-800' : 'bg-card text-muted-foreground hover:bg-muted/60')}>
                  {f} · {n}
                </button>
              )
            })}
          </div>
          <div className="grid gap-4">
            {shown.map(c => (
              <LibraryItem key={c.id} c={c} selected={selectedItem === c.id} onSelect={() => setSelectedItem(c.id === selectedItem ? null : c.id)} />
            ))}
            {shown.length === 0 && (
              <div className="rounded-xl border border-dashed p-8 text-center">
                <p className="text-sm font-semibold">Nothing here yet</p>
                <p className="mt-1 text-xs text-muted-foreground">Create content with the AI, or clear the filter.</p>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <SectionTitle title="Publishing workflow" sub="Draft → Scheduled → Published → Archived · failures are retried by the AI and flagged to you" />
      <div className="grid gap-4 sm:grid-cols-5">
        {[
          { label: 'Drafts', n: drafts.length + failed.length, tint: 'text-zinc-600', icon: '✎' },
          { label: 'Scheduled', n: scheduled.length, tint: 'text-violet-700', icon: '⏱' },
          { label: 'Published', n: published.length, tint: 'text-emerald-600', icon: '✓' },
          { label: 'Failed (auto-retrying)', n: failed.length, tint: 'text-rose-600', icon: '!' },
          { label: 'Archived', n: archived.length, tint: 'text-zinc-500', icon: '🗄' },
        ].map(s => (
          <Card key={s.label} className="p-4">
            <p className={cn('text-sm font-semibold', s.tint)}><span aria-hidden>{s.icon}</span> {s.label}</p>
            <p className="mt-1 text-3xl font-bold">{s.n}</p>
          </Card>
        ))}
      </div>
    </div>
  )
}
