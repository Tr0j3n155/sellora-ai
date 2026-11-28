'use client'

// ─── Inventory Center · stock health across products, variants, warehouses ───

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { fmtAed, fmtNum, timeAgo } from '@/lib/aim/engine'
import { AiBanner, StatCard, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { useSaas } from '@/lib/aim/saas'
import type { InventoryRecord } from '@/lib/aim/types'

function stockStatus(r: InventoryRecord): 'available' | 'low' | 'out' {
  if (r.available === 0) return 'out'
  if (r.available <= r.lowStockThreshold) return 'low'
  return 'available'
}

export function InventoryView() {
  const store = useAim()
  const { inventory, products, variants, warehouses } = store
  const canAdjust = useSaas(s => s.can('inventory.update'))
  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [warehouseFilter, setWarehouseFilter] = useState('all')
  const [adjust, setAdjust] = useState<{ record: InventoryRecord; delta: number } | null>(null)

  const rows = useMemo(() => inventory.map(r => ({
    record: r,
    product: products.find(p => p.id === r.productId),
    variant: variants.find(v => v.id === r.variantId),
    warehouse: warehouses.find(w => w.id === r.warehouseId),
  })).filter(row => {
    if (!row.product) return false
    if (q && !row.product.name.toLowerCase().includes(q.toLowerCase()) && !row.record.sku.toLowerCase().includes(q.toLowerCase())) return false
    if (statusFilter !== 'all' && stockStatus(row.record) !== statusFilter) return false
    if (warehouseFilter !== 'all' && row.record.warehouseId !== warehouseFilter) return false
    return true
  }), [inventory, products, variants, warehouses, q, statusFilter, warehouseFilter])

  const totals = {
    units: inventory.reduce((s, r) => s + r.available + r.reserved, 0),
    available: inventory.reduce((s, r) => s + r.available, 0),
    reserved: inventory.reduce((s, r) => s + r.reserved, 0),
    low: inventory.filter(r => stockStatus(r) === 'low').length,
    out: inventory.filter(r => stockStatus(r) === 'out').length,
    value: inventory.reduce((s, r) => {
      const p = products.find(x => x.id === r.productId)
      const v = variants.find(x => x.id === r.variantId)
      const price = (p?.price ?? 0) + (v?.priceDelta ?? 0)
      return s + price * (r.available + r.reserved)
    }, 0),
  }

  const confirmAdjust = () => {
    if (adjust) {
      store.adjustInventory(adjust.record.id, adjust.delta)
      store.addActivity({
        kind: 'inventory',
        text: `Stock ${adjust.delta > 0 ? 'restocked' : 'reduced'}: ${adjust.record.sku} ${adjust.delta > 0 ? '+' : ''}${adjust.delta} units`,
        view: 'inventory',
      })
    }
    setAdjust(null)
  }

  return (
    <div className="space-y-5">
      <AiBanner
        icon="▣"
        message={`Your AI watches every SKU — ${totals.low} low-stock and ${totals.out} out-of-stock records right now. When a customer asks "do you have the black large?", the AI checks these numbers before answering.`}
        action="Review alerts"
        onAction={() => setStatusFilter('low')}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-7">
        <StatCard label="Products" value={fmtNum(products.length)} sub="active catalog" />
        <StatCard label="Total units" value={fmtNum(totals.units)} sub="all warehouses" />
        <StatCard label="Available" value={fmtNum(totals.available)} sub="sellable now" />
        <StatCard label="Reserved" value={fmtNum(totals.reserved)} sub="pending orders" />
        <StatCard label="Low stock" value={fmtNum(totals.low)} sub="below threshold" />
        <StatCard label="Out of stock" value={fmtNum(totals.out)} sub="needs restock" />
        <StatCard label="Inventory value" value={fmtAed(totals.value)} sub="at retail price" />
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Stock ledger</CardTitle>
          <p className="text-xs text-muted-foreground">Product · SKU · Variant · Warehouse · Available · Reserved · Status</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search product or SKU…" className="h-9 w-full sm:w-60" aria-label="Search inventory" />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-9 w-[130px] bg-card" aria-label="Stock status filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="available">Available</SelectItem>
                <SelectItem value="low">Low stock</SelectItem>
                <SelectItem value="out">Out of stock</SelectItem>
              </SelectContent>
            </Select>
            <Select value={warehouseFilter} onValueChange={setWarehouseFilter}>
              <SelectTrigger className="h-9 w-[180px] bg-card" aria-label="Warehouse filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All warehouses</SelectItem>
                {warehouses.map(w => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="px-3 py-2 font-semibold">Product</th>
                  <th className="px-3 py-2 font-semibold">SKU</th>
                  <th className="px-3 py-2 font-semibold">Variant</th>
                  <th className="px-3 py-2 font-semibold">Warehouse</th>
                  <th className="px-3 py-2 text-right font-semibold">Available</th>
                  <th className="px-3 py-2 text-right font-semibold">Reserved</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ record: r, product, variant, warehouse }) => {
                  const st = stockStatus(r)
                  return (
                    <tr key={r.id} className="border-b last:border-0 transition hover:bg-muted/30">
                      <td className="px-3 py-2.5">
                        <button onClick={() => { store.selectProduct(product!.id); store.setView('products') }} className="text-left">
                          <span className="block font-semibold hover:text-violet-700">{product!.name}</span>
                          <span className="text-[10px] text-muted-foreground">threshold {r.lowStockThreshold} · updated {timeAgo(r.updatedAt)}</span>
                        </button>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs">{r.sku}</td>
                      <td className="px-3 py-2.5">{variant ? (
                        <span className="flex items-center gap-1.5">
                          <span className="h-3 w-3 rounded-full border" style={{ background: `linear-gradient(135deg, ${variant.palette[0]}, ${variant.palette[1]})` }} />
                          {variant.name}
                        </span>
                      ) : <span className="text-muted-foreground">—</span>}</td>
                      <td className="px-3 py-2.5 text-xs">{warehouse?.name ?? '—'}</td>
                      <td className="px-3 py-2.5 text-right font-bold tabular-nums">{r.available}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{r.reserved}</td>
                      <td className="px-3 py-2.5"><StatusBadge status={st} /></td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="outline" size="sm" className="h-7 px-2 text-xs" disabled={!canAdjust}
                            onClick={() => setAdjust({ record: r, delta: 10 })}
                            aria-label={`Restock ${r.sku}`}
                          >
                            +10
                          </Button>
                          <Button
                            variant="outline" size="sm" className="h-7 px-2 text-xs" disabled={!canAdjust || r.available === 0}
                            onClick={() => setAdjust({ record: r, delta: -1 })}
                            aria-label={`Write off one unit of ${r.sku}`}
                          >
                            −1
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {rows.length === 0 && (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <p className="text-sm font-semibold">No stock records match</p>
              <p className="mt-1 text-xs text-muted-foreground">Clear the filters, or add inventory when you create the product in a real backend.</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> available — above threshold</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" /> low — at or below threshold</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" /> out — zero units</span>
            {!canAdjust && <Badge variant="outline" className="ml-auto text-[10px]">read-only — inventory.update required</Badge>}
          </div>
        </CardContent>
      </Card>

      {/* adjust confirmation */}
      <Dialog open={!!adjust} onOpenChange={v => !v && setAdjust(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{adjust && adjust.delta > 0 ? `Restock ${adjust.record.sku}` : `Write off 1 unit of ${adjust?.record.sku}`}</DialogTitle>
            <DialogDescription>
              {adjust?.delta && adjust.delta > 0
                ? `Add ${adjust.delta} units to ${adjust.record.sku} — available goes from ${adjust.record.available} to ${adjust.record.available + (adjust?.delta ?? 0)}.`
                : `Reduce available stock by 1 (e.g. damaged unit). This is logged in the audit trail.`}
            </DialogDescription>
          </DialogHeader>
          {adjust?.delta !== undefined && adjust.delta > 0 && (
            <Select value={String(adjust.delta)} onValueChange={v => setAdjust({ ...adjust, delta: parseInt(v) })}>
              <SelectTrigger className="h-9" aria-label="Restock quantity"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[5, 10, 20, 50].map(n => <SelectItem key={n} value={String(n)}>+{n} units</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdjust(null)}>Cancel</Button>
            <Button className={cn('text-white', adjust && adjust.delta > 0 ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700')} onClick={confirmAdjust}>
              Confirm {adjust && adjust.delta > 0 ? 'restock' : 'write-off'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
