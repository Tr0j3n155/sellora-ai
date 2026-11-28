/**
 * Import JSONL exports into the TARGET database (Prisma DATABASE_URL).
 * Preserves every primary key. Upserts by id; import order = manifest order
 * (parents before children). Date values revive from { __date } markers.
 *
 * Usage: bun scripts/migrate-to-postgres/import.ts --dir /tmp/sellora-export [--model X]
 * The Prisma client must be generated against the TARGET provider first
 * (for PostgreSQL: set DATABASE_URL to postgres://… and regenerate the client).
 */
import { PrismaClient, Prisma } from '@prisma/client'
import { readFileSync, existsSync } from 'fs'
import path from 'path'

const prisma = new PrismaClient()

function revive(v: unknown): unknown {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const rec = v as Record<string, unknown>
    if ('__date' in rec && typeof rec.__date === 'string') return new Date(rec.__date)
    for (const [k, val] of Object.entries(rec)) rec[k] = revive(val)
    return rec
  }
  if (Array.isArray(v)) return v.map(revive)
  return v
}

async function main() {
  const dirIdx = process.argv.indexOf('--dir')
  if (dirIdx === -1) { console.error('usage: import.ts --dir <export-dir> [--model X]'); process.exit(1) }
  const dir = process.argv[dirIdx + 1]
  const onlyModel = process.argv.includes('--model') ? process.argv[process.argv.indexOf('--model') + 1] : null
  const manifest = JSON.parse(readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as { order: string[] }
  const totals: Record<string, number> = {}

  for (const model of manifest.order) {
    if (onlyModel && model !== onlyModel) continue
    const file = path.join(dir, `${model}.jsonl`)
    if (!existsSync(file)) { console.log(`skip ${model} (no file)`); continue }
    const delegate = (prisma as unknown as Record<string, { upsert: (a: unknown) => Promise<unknown>; count: () => Promise<number> }>)[model.charAt(0).toLowerCase() + model.slice(1)]
    if (!delegate) { console.error(`skip ${model} (no delegate)`); continue }
    // derive the model's primary-key field name(s) from the DMMF (most models
    // use `id`, but Subscription/BusinessProfile/AiWorkspaceConfig use workspaceId)
    const dm = Prisma.dmmf.datamodel.models.find(m => m.name === model)
    const pkFields = dm?.primaryKey?.fields ?? dm?.fields.filter(f => f.isId).map(f => f.name) ?? ['id']
    const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean)
    let ok = 0
    for (const line of lines) {
      const row = revive(JSON.parse(line)) as Record<string, unknown>
      if (pkFields.some(k => row[k] == null)) { console.error(`  ${model}: row missing pk ${pkFields.join(',')} skipped`); continue }
      const where = pkFields.length === 1 ? { [pkFields[0]]: row[pkFields[0]] } : Object.fromEntries(pkFields.map(k => [k, row[k]]))
      try {
        await delegate.upsert({
          where: where as never,
          create: row,
          update: row,
        })
        ok++
      } catch (e) {
        console.error(`  ${model}/${JSON.stringify(where)}: ${(e as Error).message.slice(0, 160)}`)
      }
    }
    totals[model] = ok
    console.log(`imported ${model}: ${ok}/${lines.length}`)
  }
  console.log('\nDONE', totals)
  await prisma.$disconnect()
}

main().catch(e => { console.error(e); process.exit(1) })
