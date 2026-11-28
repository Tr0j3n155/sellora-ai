'use client'

import React, { useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { fmtAed, stockCheckFor } from '@/lib/aim/engine'
import { AiBanner, MockImage, SectionTitle, StatusBadge } from '../platform'
import { ProductDetailDialog } from './product-detail'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type { Product } from '@/lib/aim/types'

export function ProductsView() {
  const products = useAim(s => s.products)
  const inventory = useAim(s => s.inventory)
  const updateProduct = useAim(s => s.updateProduct)
  const setView = useAim(s => s.setView)
  const addActivity = useAim(s => s.addActivity)
  const [editing, setEditing] = useState<Product | null>(null)
  const [detail, setDetail] = useState<Product | null>(null)

  return (
    <div className="space-y-6">
      <AiBanner icon="▣" message={`Your AI has complete selling knowledge for all ${products.length} products — features, benefits, FAQs, objection responses and sales arguments — and uses them in every reply, post and campaign. Click a product to open its full record.`} action="Test the AI" onAction={() => setView('agent')} />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {products.map(p => {
          const stock = stockCheckFor(p.id, null, inventory)
          return (
            <Card key={p.id} className="group flex cursor-pointer flex-col overflow-hidden transition hover:shadow-lg" onClick={() => setDetail(p)}>
              <div className="relative">
                <MockImage palette={p.palette} motif={p.motif} aspect="16:9" text={p.name} label={`${p.name} product visual`} className="rounded-none border-0" />
                <span className="absolute right-2 top-2"><StatusBadge status={stock.status} /></span>
              </div>
              <CardContent className="flex-1 space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold group-hover:text-violet-700">{p.name}</h3>
                    <p className="text-xs text-muted-foreground">{p.category}{p.sku ? ` · ${p.sku}` : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-violet-700">{fmtAed(p.price)}</p>
                    {p.compareAtPrice && <p className="text-xs text-zinc-400 line-through">{fmtAed(p.compareAtPrice)}</p>}
                  </div>
                </div>
                <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{p.description}</p>
                <div className="flex flex-wrap gap-1">
                  <Badge variant="secondary" className="text-[10px]">{p.features.length} features</Badge>
                  <Badge variant="secondary" className="text-[10px]">{p.benefits.length} benefits</Badge>
                  <Badge variant="secondary" className="text-[10px]">{p.faqs.length} FAQs</Badge>
                  <Badge variant="secondary" className="text-[10px]">{p.objections.length} objections</Badge>
                  {p.options?.map(o => <Badge key={o.name} variant="outline" className="text-[10px]">{o.values.length} {o.name.toLowerCase()}s</Badge>)}
                  <Badge variant={stock.status === 'out' ? 'outline' : 'secondary'} className={cn('text-[10px]', stock.status !== 'out' && stock.status !== 'available' && 'border-amber-300 text-amber-700')}>{stock.total} in stock</Badge>
                </div>
                <div className="mt-auto flex gap-2 pt-1">
                  <Button size="sm" variant="outline" className="flex-1" onClick={e => { e.stopPropagation(); setEditing(p) }}>Edit knowledge</Button>
                  <Button size="sm" variant="ghost" className="flex-1 text-violet-700" onClick={e => { e.stopPropagation(); setView('studio') }}>✦ Create content</Button>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {products.length === 0 && (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p aria-hidden className="text-3xl">▣</p>
          <p className="mt-2 text-sm font-semibold">No products yet</p>
          <p className="mt-1 text-xs text-muted-foreground">Add your first product from the Business Setup page — the AI learns everything you enter.</p>
          <Button size="sm" className="mt-3 bg-violet-600 text-white hover:bg-violet-700" onClick={() => setView('settings')}>Add a product</Button>
        </div>
      )}

      <SectionTitle title="Product knowledge base" sub="Everything the AI reads before it writes, replies or sells" />
      <Card>
        <CardContent className="p-4">
          <div className="grid gap-3 text-xs leading-relaxed text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
            <p className="rounded-lg bg-muted/60 p-3">① <span className="font-semibold text-zinc-700">Core info</span> — name, description, price, images, inventory, URLs, shipping &amp; returns.</p>
            <p className="rounded-lg bg-muted/60 p-3">② <span className="font-semibold text-zinc-700">Selling angles</span> — features mapped to customer benefits plus ready-to-use sales arguments.</p>
            <p className="rounded-lg bg-muted/60 p-3">③ <span className="font-semibold text-zinc-700">Objection handling</span> — pre-written responses to &ldquo;too expensive&rdquo;, &ldquo;too small&rdquo; and friends.</p>
            <p className="rounded-lg bg-muted/60 p-3">④ <span className="font-semibold text-zinc-700">FAQs</span> — the AI answers instantly from this list, in your brand voice.</p>
          </div>
        </CardContent>
      </Card>

      <EditDialog product={editing} onClose={() => setEditing(null)} onSave={(patch) => {
        if (editing) {
          updateProduct(editing.id, patch)
          addActivity({ kind: 'system', text: `Product knowledge updated for "${editing.name}" — the AI will use it immediately`, view: 'products' })
        }
        setEditing(null)
      }} />

      <ProductDetailDialog product={detail} onClose={() => setDetail(null)} />
    </div>
  )
}

function EditDialog({ product, onClose, onSave }: {
  product: Product | null; onClose: () => void; onSave: (patch: Partial<Product>) => void
}) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [inventory, setInventory] = useState('')
  const [description, setDescription] = useState('')
  const [shipping, setShipping] = useState('')
  const [returns, setReturns] = useState('')
  const [features, setFeatures] = useState('')
  const [benefits, setBenefits] = useState('')
  const [arguments_, setArguments] = useState('')
  const [loadedId, setLoadedId] = useState<string | null>(null)

  // sync local fields when a new product is opened
  if (product && loadedId !== product.id) {
    setLoadedId(product.id)
    setName(product.name)
    setPrice(String(product.price))
    setInventory(String(product.inventory))
    setDescription(product.description)
    setShipping(product.shipping)
    setReturns(product.returns)
    setFeatures(product.features.join('\n'))
    setBenefits(product.benefits.join('\n'))
    setArguments(product.salesArguments.join('\n'))
  }
  if (!product) return null

  const lines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean)

  return (
    <Dialog open={!!product} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Product knowledge — {product.name}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Name</Label><Input value={name} onChange={e => setName(e.target.value)} aria-label="Product name" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5"><Label>Price (AED)</Label><Input value={price} onChange={e => setPrice(e.target.value)} aria-label="Price" /></div>
            <div className="space-y-1.5"><Label>Inventory</Label><Input value={inventory} onChange={e => setInventory(e.target.value)} aria-label="Inventory" /></div>
          </div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Description</Label><Textarea value={description} onChange={e => setDescription(e.target.value)} className="min-h-16" aria-label="Description" /></div>
          <div className="space-y-1.5"><Label>Shipping</Label><Input value={shipping} onChange={e => setShipping(e.target.value)} aria-label="Shipping" /></div>
          <div className="space-y-1.5"><Label>Returns</Label><Input value={returns} onChange={e => setReturns(e.target.value)} aria-label="Returns" /></div>
          <div className="space-y-1.5"><Label>Features (one per line)</Label><Textarea value={features} onChange={e => setFeatures(e.target.value)} className="min-h-20" aria-label="Features" /></div>
          <div className="space-y-1.5"><Label>Benefits (one per line)</Label><Textarea value={benefits} onChange={e => setBenefits(e.target.value)} className="min-h-20" aria-label="Benefits" /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Sales arguments (one per line)</Label><Textarea value={arguments_} onChange={e => setArguments(e.target.value)} className="min-h-20" aria-label="Sales arguments" /></div>
          <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-xs leading-relaxed text-violet-800 sm:col-span-2">
            ✦ Also stored for this product: {product.faqs.length} FAQs, {product.objections.length} objection responses, product URL, purchase URL. The AI quotes these verbatim when answering customers.
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={() => onSave({
            name, description, shipping, returns,
            price: parseFloat(price) || product.price,
            inventory: parseInt(inventory) || product.inventory,
            features: lines(features), benefits: lines(benefits), salesArguments: lines(arguments_),
          })}>Save knowledge</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
