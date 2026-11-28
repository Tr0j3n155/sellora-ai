import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * GET /api/images/[id] — serve a real AI-generated image from its stored data URI.
 * Falls back to 404 when the image has no bitmap (spec-only mock render).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const img = await db.generatedImage.findUnique({ where: { id } })
  const dataUrl = img?.dataUrl
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    return NextResponse.json({ error: 'no_bitmap' }, { status: 404 })
  }
  const [meta, b64] = dataUrl.split(',')
  const mime = meta.slice(5).split(';')[0] || 'image/png'
  const bytes = Buffer.from(b64, 'base64')
  return new NextResponse(new Uint8Array(bytes), {
    headers: { 'content-type': mime, 'cache-control': 'public, max-age=31536000, immutable' },
  })
}
