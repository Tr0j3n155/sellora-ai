'use client'

// ─── Media Library · search / filters / folders / tags / preview / actions ───

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { useSaas } from '@/lib/aim/saas'
import { fmtNum, uid, nowIso } from '@/lib/aim/engine'
import { AiBanner, MockImage, StatCard } from '../platform'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import type { MediaAsset } from '@/lib/aim/types'

const KIND_LABEL: Record<string, string> = {
  image: 'Image', video: 'Video', generated: 'Generated', product: 'Product', logo: 'Logo', brand: 'Brand asset',
}
const KIND_ICON: Record<string, string> = {
  image: '🖼', video: '🎬', generated: '✦', product: '📦', logo: '◆', brand: '🎨',
}

export function MediaView() {
  const store = useAim()
  const { media, mediaFolders, products } = store
  const can = useSaas(s => s.can('content.create'))
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('all')
  const [folder, setFolder] = useState<string>('all')
  const [tag, setTag] = useState<string>('all')
  const [preview, setPreview] = useState<MediaAsset | null>(null)
  const [renaming, setRenaming] = useState<MediaAsset | null>(null)
  const [renameValue, setRenameValue] = useState('')

  const allTags = useMemo(() => Array.from(new Set(media.flatMap(m => m.tags))).sort(), [media])
  const filtered = useMemo(() => media.filter(m => {
    if (q && !m.name.toLowerCase().includes(q.toLowerCase()) && !m.tags.some(t => t.includes(q.toLowerCase()))) return false
    if (kind !== 'all' && m.kind !== kind) return false
    if (folder === 'none' && m.folderId !== null) return false
    if (folder !== 'all' && folder !== 'none' && m.folderId !== folder) return false
    if (tag !== 'all' && !m.tags.includes(tag)) return false
    return true
  }), [media, q, kind, folder, tag])

  const stats = {
    total: media.length,
    generated: media.filter(m => m.kind === 'generated').length,
    videos: media.filter(m => m.kind === 'video').length,
    sizeMb: Math.round(media.reduce((s, m) => s + m.sizeKb, 0) / 1024),
  }

  const doRename = () => {
    if (renaming && renameValue.trim()) {
      store.updateMedia(renaming.id, { name: renameValue.trim() })
      store.addActivity({ kind: 'content', text: `Renamed media asset to "${renameValue.trim()}"`, view: 'media' })
    }
    setRenaming(null)
  }

  const duplicate = (m: MediaAsset) => {
    if (!can) return
    store.addMedia({ ...m, id: uid('md'), name: `${m.name} (copy)`, createdAt: nowIso(), usedIn: undefined })
  }

  return (
    <div className="space-y-5">
      <AiBanner
        icon="◐"
        message={`${stats.total} assets organised in ${mediaFolders.length} folders — AI-generated creatives, product shots, brand assets and UGC, all reusable in content and ads.`}
        action="Generate new creative"
        onAction={() => store.setView('studio')}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total assets" value={fmtNum(stats.total)} sub="in this workspace" />
        <StatCard label="AI generated" value={fmtNum(stats.generated)} sub="ready to reuse" />
        <StatCard label="Videos" value={fmtNum(stats.videos)} sub="reels & teasers" />
        <StatCard label="Storage" value={`${stats.sizeMb} MB`} sub="demo quota: 5 GB" />
      </div>

      {/* toolbar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name or tag…" className="h-9 w-full sm:w-64" aria-label="Search media" />
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger className="h-9 w-[150px] bg-card" aria-label="Type filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {Object.keys(KIND_LABEL).map(k => <SelectItem key={k} value={k}>{KIND_LABEL[k]}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={tag} onValueChange={setTag}>
              <SelectTrigger className="h-9 w-[140px] bg-card" aria-label="Tag filter"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All tags</SelectItem>
                {allTags.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
            <Badge variant="outline" className="text-[10px]">{filtered.length} shown</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setFolder('all')}
              className={cn('rounded-full border px-3 py-1 text-xs font-semibold transition',
                folder === 'all' ? 'border-violet-300 bg-violet-50 text-violet-800' : 'bg-card text-muted-foreground hover:bg-muted/60')}
            >
              All folders
            </button>
            {mediaFolders.map(f => (
              <button
                key={f.id}
                onClick={() => setFolder(f.id)}
                className={cn('flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition',
                  folder === f.id ? 'border-violet-300 bg-violet-50 text-violet-800' : 'bg-card text-muted-foreground hover:bg-muted/60')}
              >
                <span className="h-2 w-2 rounded-sm" style={{ background: f.color }} />
                {f.name}
                <span className="text-[10px] font-normal">({media.filter(m => m.folderId === f.id).length})</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p aria-hidden className="text-3xl">🗂</p>
          <p className="mt-2 text-sm font-semibold">No assets match these filters</p>
          <p className="mt-1 text-xs text-muted-foreground">Try clearing the search, or generate a fresh creative in the Studio.</p>
          <Button size="sm" className="mt-3 bg-violet-600 text-white hover:bg-violet-700" onClick={() => store.setView('studio')}>Open Image Studio</Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map(m => (
            <div key={m.id} className="group overflow-hidden rounded-xl border bg-card transition hover:shadow-md">
              <button onClick={() => setPreview(m)} className="block w-full" aria-label={`Preview ${m.name}`}>
                <MockImage palette={m.palette} motif={m.motif} aspect={m.aspect} label={`${KIND_LABEL[m.kind]}: ${m.name}`} className="rounded-b-none border-0" />
              </button>
              <div className="p-2.5">
                <p className="truncate text-xs font-bold" title={m.name}>{m.name}</p>
                <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                  <span>{KIND_ICON[m.kind]} {KIND_LABEL[m.kind]}</span>·<span>{Math.round(m.sizeKb / 102.4) / 10} MB</span>
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {m.tags.slice(0, 2).map(t => <Badge key={t} variant="secondary" className="px-1.5 text-[9px]">{t}</Badge>)}
                </div>
                <div className="mt-2 flex gap-1 opacity-0 transition group-hover:opacity-100">
                  <Button variant="outline" size="sm" className="h-7 flex-1 px-1 text-[10px]" onClick={() => setPreview(m)}>Open</Button>
                  <Button variant="outline" size="sm" className="h-7 flex-1 px-1 text-[10px]" onClick={() => { setRenaming(m); setRenameValue(m.name) }}>Rename</Button>
                  <Button
                    variant="outline" size="sm" className="h-7 px-1.5 text-[10px] text-rose-600 hover:text-rose-700"
                    aria-label={`Delete ${m.name}`}
                    onClick={() => { store.deleteMedia(m.id); store.addActivity({ kind: 'content', text: `Deleted media asset "${m.name}"`, view: 'media' }) }}
                  >
                    ✕
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* preview dialog */}
      <Dialog open={!!preview} onOpenChange={v => !v && setPreview(null)}>
        <DialogContent className="max-w-md">
          {preview && (
            <>
              <DialogHeader>
                <DialogTitle className="truncate">{preview.name}</DialogTitle>
                <DialogDescription>
                  {KIND_LABEL[preview.kind]} · {preview.aspect} · added {new Date(preview.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  {preview.usedIn?.length ? ` · used in ${preview.usedIn.length} item(s)` : ' · not used yet'}
                </DialogDescription>
              </DialogHeader>
              <MockImage palette={preview.palette} motif={preview.motif} aspect={preview.aspect} label={preview.name} />
              <div className="flex flex-wrap gap-1">
                {preview.tags.map(t => (
                  <Badge key={t} variant="secondary" className="cursor-pointer text-[10px]" onClick={() => { setTag(t); setPreview(null) }}>{t} ✕?</Badge>
                ))}
              </div>
              {(() => {
                const p = products.find(x => x.id === preview.productId)
                return p ? <p className="text-xs text-muted-foreground">Linked product: <span className="font-semibold">{p.name}</span></p> : null
              })()}
              <DialogFooter className="flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => duplicate(preview)}>Duplicate</Button>
                <Button variant="outline" size="sm" onClick={() => { setRenaming(preview); setRenameValue(preview.name); setPreview(null) }}>Rename</Button>
                <Button variant="outline" size="sm" onClick={() => { setPreview(null); store.setView('studio') }}>Use in content</Button>
                <Button variant="outline" size="sm" onClick={() => { setPreview(null); store.setView('ads') }}>Use in ad</Button>
                <Button
                  size="sm" className="bg-rose-600 text-white hover:bg-rose-700"
                  onClick={() => { store.deleteMedia(preview.id); store.addActivity({ kind: 'content', text: `Deleted media asset "${preview.name}"`, view: 'media' }); setPreview(null) }}
                >
                  Delete
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* rename dialog */}
      <Dialog open={!!renaming} onOpenChange={v => !v && setRenaming(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename asset</DialogTitle>
            <DialogDescription>Pick a clear name — searches match on it.</DialogDescription>
          </DialogHeader>
          <Input value={renameValue} onChange={e => setRenameValue(e.target.value)} aria-label="New asset name" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(null)}>Cancel</Button>
            <Button className="bg-violet-600 text-white hover:bg-violet-700" onClick={doRename}>Save name</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
