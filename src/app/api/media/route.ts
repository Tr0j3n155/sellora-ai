import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { guard, ok, fail, readJson, str, num } from '@/server/guard'
import { mapMediaAsset, mapMediaFolder } from '@/server/serialize'

/** POST /api/media — create asset or folder {asset|folder}. */
export async function POST(req: Request) {
  const g = await guard(req, 'content.create')
  if ('response' in g) return g.response
  const b = await readJson<Record<string, unknown>>(req)

  if (b.folder && typeof b.folder === 'object') {
    const f = (b.folder) as Record<string, unknown>
    const row = await db.mediaFolder.create({ data: {
      id: `fld-${Math.random().toString(36).slice(2, 8)}`, workspaceId: g.ctx.workspaceId,
      name: str(f.name, 'New folder'), color: str(f.color, '#8b5cf6'),
    } })
    return ok({ folder: mapMediaFolder(row) })
  }

  const asset = (b.asset ?? b) as Record<string, unknown>
  const m = await db.mediaAsset.create({ data: {
    id: `md-${Math.random().toString(36).slice(2, 10)}`, workspaceId: g.ctx.workspaceId,
    name: str(asset.name, 'Untitled asset'), kind: str(asset.kind, 'image'),
    folderId: asset.folderId != null ? String(asset.folderId) : null,
    tags: Array.isArray(asset.tags) ? asset.tags : [],
    palette: Array.isArray(asset.palette) ? asset.palette : ['#7C3AED', '#170024'],
    motif: str(asset.motif, '✦'), aspect: str(asset.aspect, '1:1'),
    sizeKb: num(asset.sizeKb, 120), productId: asset.productId != null ? String(asset.productId) : null,
    usedIn: Array.isArray(asset.usedIn) ? asset.usedIn : undefined,
  } })
  return ok({ asset: mapMediaAsset(m) })
}
