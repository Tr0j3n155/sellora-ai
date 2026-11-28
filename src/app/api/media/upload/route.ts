import { guard, ok, fail } from '@/server/guard'
import { db } from '@/lib/db'
import { mapMediaAsset } from '@/server/serialize'
import { putMedia, storageMode } from '@/server/storage'
import { uid } from '@/lib/aim/engine'
import type { Aspect } from '@/lib/aim/types'

// POST /api/media/upload — multipart upload into object storage (media.create)
// Returns a real MediaAsset row with a public storage URL. Storage mode
// ('s3' | 'local') is reported so the UI can be honest about hosting.

const MAX_BYTES = 8 * 1024 * 1024
const ALLOWED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']

export async function POST(req: Request) {
  const g = await guard(req, 'media.create')
  if ('response' in g) return g.response

  let form: FormData
  try { form = await req.formData() } catch { return fail(400, 'expected multipart/form-data') }
  const file = form.get('file')
  if (!(file instanceof File)) return fail(400, 'missing file field')
  if (!ALLOWED.includes(file.type)) return fail(400, `unsupported content type ${file.type} — allowed: ${ALLOWED.join(', ')}`)
  if (file.size > MAX_BYTES) return fail(413, `file exceeds ${Math.round(MAX_BYTES / 1024 / 1024)} MB limit`)

  const name = String(form.get('name') ?? file.name ?? 'uploaded asset').slice(0, 80)
  const aspect = (String(form.get('aspect') ?? '1:1') || '1:1') as Aspect

  const buffer = Buffer.from(await file.arrayBuffer())
  const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'png'
  let target
  try {
    target = await putMedia(g.ctx.workspaceId, `upload-${Date.now().toString(36)}.${ext}`, buffer, file.type)
  } catch (e) {
    return fail(502, `storage upload failed: ${e instanceof Error ? e.message : 'unknown error'}`)
  }

  const asset = await db.mediaAsset.create({ data: {
    id: uid('md'), workspaceId: g.ctx.workspaceId,
    name, kind: 'image', tags: [], palette: ['#7C3AED', '#170024'], motif: '✦',
    aspect, sizeKb: Math.max(1, Math.round(buffer.byteLength / 1024)),
    url: target.url,
  } })

  await import('@/server/guard').then(({ writeAudit }) => writeAudit({
    workspaceId: g.ctx.workspaceId, actorId: g.ctx.user.id, actorName: g.ctx.user.name,
    category: 'media', action: 'Uploaded media', resource: name, req,
  }).catch(() => {}))

  return ok({ asset: mapMediaAsset(asset), storage: { mode: storageMode(), url: target.url } })
}
