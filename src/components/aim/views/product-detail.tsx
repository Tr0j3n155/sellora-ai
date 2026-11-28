'use client'

// ─── Product Detail · 7-tab drill-down from the catalog ──────────────────────

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { fmtAed, fmtNum, stockCheckFor } from '@/lib/aim/engine'
import { AvatarDot, MockImage, PlatformIcon, StatCard, StatusBadge } from '../platform'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import type { Product } from '@/lib/aim/types'

export function ProductDetailDialog({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const store = useAim()
  const { variants, inventory, warehouses, orders, customers, content, campaigns, comments } = store
  if (!product) return null

  const pVariants = variants.filter(v => v.productId === product.id)
  const pInventory = inventory.filter(i => i.productId === product.id)
  const pOrders = orders.filter(o => o.items.some(it => it.productId === product.id))
  const pCustomers = customers.filter(c => c.productsDiscussed.includes(product.id))
  const pContent = content.filter(c => c.productId === product.id)
  const pCampaigns = campaigns.filter(c => c.creatives.length > 0 && c.name.toLowerCase().includes(product.name.split(' ')[0].toLowerCase()))
  const pComments = comments.filter(c => c.text.toLowerCase().includes(product.name.split(' ')[0].toLowerCase()))
  const revenue = pOrders.filter(o => !['cancelled', 'refunded'].includes(o.status)).reduce((s, o) => s + o.items.filter(it => it.productId === product.id).reduce((x, it) => x + it.price * it.qty, 0), 0)
  const stock = stockCheckFor(product.id, null, inventory)

  return (
    <Dialog open={!!product} onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span aria-hidden className="text-xl">{product.motif}</span> {product.name}
            <StatusBadge status={stock.status} />
          </DialogTitle>
          <DialogDescription>{product.category} · {product.sku ?? 'no SKU'} · full product record across sales, stock and marketing</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="overview">
          <TabsList className="flex-wrap">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="variants">Variants ({pVariants.length})</TabsTrigger>
            <TabsTrigger value="inventory">Inventory</TabsTrigger>
            <TabsTrigger value="orders">Orders ({pOrders.length})</TabsTrigger>
            <TabsTrigger value="customers">Customers ({pCustomers.length})</TabsTrigger>
            <TabsTrigger value="marketing">Marketing</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
              <MockImage palette={product.palette} motif={product.motif} aspect="1:1" label={`${product.name} product image`} />
              <div className="space-y-2 text-sm">
                <div className="flex items-baseline gap-2">
                  <p className="text-2xl font-black text-violet-700">{fmtAed(product.price)}</p>
                  {product.compareAtPrice && <p className="text-sm text-zinc-400 line-through">{fmtAed(product.compareAtPrice)}</p>}
                </div>
                <p className="leading-relaxed text-muted-foreground">{product.description}</p>
                <div className="flex flex-wrap gap-1 pt-1">
                  {product.options?.map(o => (
                    <Badge key={o.name} variant="outline" className="text-[10px]">{o.name}: {o.values.join(' / ')}</Badge>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border p-3">
                <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Features</p>
                <ul className="space-y-0.5 text-xs">{product.features.map(f => <li key={f}>• {f}</li>)}</ul>
              </div>
              <div className="rounded-lg border p-3">
                <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Benefits</p>
                <ul className="space-y-0.5 text-xs">{product.benefits.map(b => <li key={b}>• {b}</li>)}</ul>
              </div>
              <div className="rounded-lg border p-3">
                <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Sales arguments</p>
                <ul className="space-y-0.5 text-xs">{product.salesArguments.map(a => <li key={a}>• {a}</li>)}</ul>
              </div>
              <div className="rounded-lg border p-3">
                <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Objection handling</p>
                <ul className="space-y-1 text-xs">{product.objections.map(o => <li key={o.objection}><span className="font-semibold">&ldquo;{o.objection}&rdquo;</span> → {o.response}</li>)}</ul>
              </div>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-xs">
              <span className="font-semibold">Shipping:</span> {product.shipping} · <span className="font-semibold">Returns:</span> {product.returns}
            </div>
          </TabsContent>

          <TabsContent value="variants" className="mt-4">
            {pVariants.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No variants — this product sells as a single SKU.</p>
            ) : (
              <div className="space-y-2">
                {pVariants.map(v => {
                  const vStock = stockCheckFor(product.id, v.id, inventory)
                  return (
                    <div key={v.id} className="flex items-center gap-3 rounded-lg border p-3">
                      <span className="h-8 w-8 rounded-lg border shadow-inner" style={{ background: `linear-gradient(135deg, ${v.palette[0]}, ${v.palette[1]})` }} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold">{v.name}</p>
                        <p className="font-mono text-[10px] text-muted-foreground">{v.sku}</p>
                      </div>
                      <p className="text-xs">{product.price + v.priceDelta > product.price ? `+${fmtAed(v.priceDelta)}` : fmtAed(product.price + v.priceDelta)}</p>
                      <StatusBadge status={vStock.status} />
                      <p className="text-right text-xs font-bold">{vStock.total} units</p>
                    </div>
                  )
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="inventory" className="mt-4 space-y-2">
            {pInventory.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No stock records — service product or empty workspace.</p>
            ) : pInventory.map(r => {
              const wh = warehouses.find(w => w.id === r.warehouseId)
              const st = r.available === 0 ? 'out' : r.available <= r.lowStockThreshold ? 'low' : 'available'
              return (
                <div key={r.id} className="flex items-center gap-3 rounded-lg border p-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{wh?.name ?? r.warehouseId}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">{r.sku}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-muted-foreground">Available</p>
                    <p className="font-bold">{r.available}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase text-muted-foreground">Reserved</p>
                    <p className="font-bold">{r.reserved}</p>
                  </div>
                  <StatusBadge status={st} />
                </div>
              )
            })}
          </TabsContent>

          <TabsContent value="orders" className="mt-4 space-y-2">
            {pOrders.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No orders contain this product yet.</p>
            ) : pOrders.map(o => (
              <div key={o.id} className="flex items-center gap-3 rounded-lg border p-3 text-sm">
                <span className="font-mono text-xs font-bold">{o.id}</span>
                <span className="flex-1 truncate text-xs">{store.customers.find(c => c.id === o.customerId)?.name}</span>
                <p className="font-bold">{fmtAed(o.total)}</p>
                <StatusBadge status={o.status} />
              </div>
            ))}
            {pOrders.length > 0 && (
              <p className="pt-1 text-right text-xs text-muted-foreground">Revenue from this product: <span className="font-bold text-emerald-700">{fmtAed(revenue)}</span></p>
            )}
          </TabsContent>

          <TabsContent value="customers" className="mt-4 space-y-2">
            {pCustomers.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No customers have discussed this product yet.</p>
            ) : pCustomers.map(c => (
              <button key={c.id} onClick={() => { store.selectCustomer(c.id); store.setView('customers'); onClose() }} className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition hover:bg-muted/40">
                <AvatarDot name={c.name} color={c.avatarColor} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{c.name}</p>
                  <p className="text-[10px] text-muted-foreground">{c.location ?? '—'} · {c.stage}</p>
                </div>
                <Badge variant="secondary" className="text-[10px]">score {c.leadScore}</Badge>
              </button>
            ))}
          </TabsContent>

          <TabsContent value="marketing" className="mt-4 space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Content using this product ({pContent.length})</p>
              <div className="space-y-1.5">
                {pContent.map(c => (
                  <div key={c.id} className="flex items-center gap-2 rounded-lg border p-2.5 text-xs">
                    <PlatformIcon platform={c.platform} size="sm" />
                    <span className="flex-1 truncate font-medium">{c.title}</span>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
                {pContent.length === 0 && <p className="text-xs text-muted-foreground">No content created for this product yet — ask the AI.</p>}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Campaigns mentioning this product ({pCampaigns.length})</p>
              <div className="space-y-1.5">
                {pCampaigns.map(c => (
                  <div key={c.id} className="flex items-center gap-2 rounded-lg border p-2.5 text-xs">
                    <PlatformIcon platform={c.platform} size="sm" />
                    <span className="flex-1 truncate font-medium">{c.name}</span>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
                {pCampaigns.length === 0 && <p className="text-xs text-muted-foreground">No campaigns reference this product yet.</p>}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Customer questions in comments ({pComments.length})</p>
              <div className="space-y-1.5">
                {pComments.slice(0, 4).map(c => (
                  <div key={c.id} className="rounded-lg border p-2.5 text-xs">
                    <p className="font-semibold">{c.customerName} <span className="font-normal text-muted-foreground">asked:</span> &ldquo;{c.text}&rdquo;</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">{c.intent} · {c.status}</p>
                  </div>
                ))}
                {pComments.length === 0 && <p className="text-xs text-muted-foreground">No comments mention this product yet.</p>}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="analytics" className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Units in stock" value={fmtNum(stock.total)} sub={stock.status} />
              <StatCard label="Orders" value={String(pOrders.length)} sub="lifetime" />
              <StatCard label="Revenue" value={fmtAed(revenue)} sub="from this product" />
              <StatCard label="Interested leads" value={String(pCustomers.filter(c => c.intent === 'high').length)} sub="high intent" />
            </div>
            <div className="rounded-lg border p-4">
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Engagement share (7-day, demo)</p>
              {[
                { label: 'Product inquiries', value: 41 },
                { label: 'Save rate on posts', value: 27 },
                { label: 'Conversion vs catalog avg', value: 62 },
                { label: 'Repeat purchase rate', value: 18 },
              ].map(row => (
                <div key={row.label} className="mb-2.5 last:mb-0">
                  <div className="flex justify-between text-xs"><span>{row.label}</span><span className="font-bold">{row.value}%</span></div>
                  <Progress value={row.value} className="mt-1 h-1.5" />
                </div>
              ))}
            </div>
            <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-950">
              <p className="text-xs font-bold uppercase tracking-wide text-violet-700">✦ AI read on this product</p>
              <p className="mt-1 text-xs leading-relaxed">
                {stock.status === 'out' ? 'Out of stock is costing you leads — 4 customers asked this week. Restock or pause promotion.'
                  : stock.status === 'low' ? 'Stock is below threshold — the AI is easing promotional push and warning chat replies with urgency.'
                  : 'Healthy stock and strong engagement. The AI keeps it in rotation for content and recommends a boost campaign when ROAS headroom exists.'}
              </p>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex-wrap gap-2">
          <Button variant="outline" onClick={() => { store.selectProduct(product.id); store.setView('studio') }}>✦ Create content</Button>
          <Button variant="outline" onClick={() => { store.setView('inventory'); onClose() }}>Open Inventory Center</Button>
          <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
