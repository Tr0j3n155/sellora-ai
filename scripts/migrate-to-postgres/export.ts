/**
 * Export every Prisma model table from the CURRENT database to JSONL files.
 * Non-destructive: read-only. Output: <outdir>/<Model>.jsonl (one JSON row per line).
 *
 * Usage: bun scripts/migrate-to-postgres/export.ts [--out /tmp/sellora-export]
 * Table order is derived from the Prisma DMMF (parents before children).
 */
import { PrismaClient, Prisma } from '@prisma/client'
import { mkdirSync, writeFileSync } from 'fs'
import path from 'path'

const prisma = new PrismaClient()

function tableOrder(): string[] {
  const models = Prisma.dmmf.datamodel.models
  const names = models.map(m => m.name)
  const deps = new Map<string, Set<string>>()
  for (const m of models) {
    const refs = new Set<string>()
    for (const f of m.fields) {
      if (f.kind === 'object' && f.relationFromFields?.length) {
        const target = f.type
        if (names.includes(target) && target !== m.name) refs.add(target)
      }
    }
    deps.set(m.name, refs)
  }
  // Kahn topological sort
  const order: string[] = []
  const placed = new Set<string>()
  let pending = [...names]
  while (pending.length) {
    const ready = pending.filter(n => [...(deps.get(n) ?? [])].every(d => placed.has(d)))
    if (!ready.length) { order.push(...pending); break } // circular (self-refs) — append rest
    order.push(...ready.sort())
    for (const r of ready) placed.add(r)
    pending = pending.filter(n => !placed.has(n))
  }
  return order
}

async function main() {
  const outDir = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : '/tmp/sellora-export'
  mkdirSync(outDir, { recursive: true })
  const order = tableOrder()
  const manifest: { model: string; rows: number; file: string }[] = []
  for (const model of order) {
    const delegate = (prisma as unknown as Record<string, { findMany: () => Promise<Record<string, unknown>[]> }>)[model.charAt(0).toLowerCase() + model.slice(1)]
    if (!delegate) { console.error(`skip ${model} (no delegate)`); continue }
    const rows = await delegate.findMany()
    const file = path.join(outDir, `${model}.jsonl`)
    writeFileSync(file, rows.map(r => JSON.stringify(r, (_k, v) => (v instanceof Date ? { __date: v.toISOString() } : v))).join('\n') || '')
    manifest.push({ model, rows: rows.length, file })
    console.log(`exported ${model}: ${rows.length} rows`)
  }
  writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ order: manifest.map(m => m.model), generatedAt: new Date().toISOString() }, null, 2))
  const total = manifest.reduce((a, m) => a + m.rows, 0)
  console.log(`\nDONE: ${manifest.length} models, ${total} rows → ${outDir}`)
  await prisma.$disconnect()
}

main().catch(e => { console.error(e); process.exit(1) })
