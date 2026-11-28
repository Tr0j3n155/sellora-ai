/**
 * Cross-provider migration verification: compares SOURCE and TARGET databases
 * per model with row counts + a canonical content hash. Works across providers
 * (SQLite file: URL vs postgresql:// URL) because it talks raw SQL through
 * bun:sqlite and the postgres driver instead of a provider-bound PrismaClient.
 * Type normalization is driven by the Prisma DMMF so identical logical data
 * hashes identically on both providers (epoch-ms dates, 0/1 booleans,
 * key-sorted JSON, numbers). Exit code 1 on any mismatch.
 *
 * Usage: bun scripts/migrate-to-postgres/verify.ts --source file:db/custom.db --target postgresql://user:pass@host:5432/db
 */
import { Prisma } from '@prisma/client'
import { createHash } from 'crypto'
import { Database } from 'bun:sqlite'
import postgres from 'postgres'
import path from 'path'

interface ColumnSpec { name: string; type: string }
interface ModelSpec { columns: ColumnSpec[]; pk: string[] }

const SQLITE_URL_PREFIX = 'file:'

function modelSpecs(): Record<string, ModelSpec> {
  const out: Record<string, ModelSpec> = {}
  for (const m of Prisma.dmmf.datamodel.models) {
    const columns: ColumnSpec[] = []
    for (const f of m.fields) {
      if (f.kind === 'object') continue // relation, no own column
      columns.push({ name: f.name, type: f.type })
    }
    const pk: string[] = [...(m.primaryKey?.fields ?? m.fields.filter(f => f.isId && f.kind !== 'object').map(f => f.name))]
    out[m.name] = { columns, pk: pk.length ? pk : ['id'] }
  }
  return out
}

function stableStringify(v: unknown): string {
  if (v === null || v === undefined) return 'null'
  if (typeof v !== 'object') return JSON.stringify(v)
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']'
  const keys = Object.keys(v as Record<string, unknown>).sort()
  return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify((v as Record<string, unknown>)[k])).join(',') + '}'
}

function toMs(value: unknown): number {
  if (typeof value === 'number') return value
  if (value instanceof Date) return value.getTime()
  const s = String(value).replace(' ', 'T')
  const ms = Date.parse(/[zZ]|[+-]\d\d(:?\d\d)?$/.test(s) ? s : s + 'Z')
  if (Number.isNaN(ms)) throw new Error(`unparseable date: ${String(value).slice(0, 40)}`)
  return ms
}

function normalize(value: unknown, type: string): unknown {
  if (value === null || value === undefined) return null
  switch (type) {
    case 'DateTime': return toMs(value)
    case 'Boolean': return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0
    case 'Json': return stableStringify(typeof value === 'string' ? JSON.parse(value) : value)
    case 'Int': case 'Float': case 'Decimal': case 'BigInt': return Number(value)
    default: return value
  }
}

function quoteIdent(name: string): string {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error(`suspicious identifier: ${name}`)
  return `"${name}"`
}

interface Fingerprint { rows: number; hash: string }

async function fingerprintSqlite(file: string, spec: Record<string, ModelSpec>): Promise<Record<string, Fingerprint>> {
  const db = new Database(file, { readonly: true })
  const out: Record<string, Fingerprint> = {}
  for (const [model, s] of Object.entries(spec)) {
    const cols = s.columns.map(c => quoteIdent(c.name)).join(', ')
    const order = s.pk.map(p => quoteIdent(p)).join(', ')
    const raw = db.query(`SELECT ${cols} FROM ${quoteIdent(model)} ORDER BY ${order}`).all() as Record<string, unknown>[]
    const canonical = raw.map(row => stableStringify(s.columns.map(c => normalize(row[c.name], c.type)))).join('\n')
    out[model] = { rows: raw.length, hash: createHash('sha256').update(canonical).digest('hex').slice(0, 16) }
  }
  db.close()
  return out
}

async function fingerprintPostgres(url: string, spec: Record<string, ModelSpec>): Promise<Record<string, Fingerprint>> {
  const sql = postgres(url, {
    max: 1,
    prepare: false,
    types: {
      timestamp: { to: 1114, from: [1114], serialize: (x: unknown) => String(x), parse: (x: unknown) => String(x) },
      timestamptz: { to: 1184, from: [1184], serialize: (x: unknown) => String(x), parse: (x: unknown) => String(x) },
      date: { to: 1082, from: [1082], serialize: (x: unknown) => String(x), parse: (x: unknown) => String(x) },
      int8: { to: 20, from: [20], serialize: (x: unknown) => String(x), parse: (x: unknown) => Number(x) },
    },
  })
  try {
    const out: Record<string, Fingerprint> = {}
    for (const [model, s] of Object.entries(spec)) {
      const cols = s.columns.map(c => quoteIdent(c.name)).join(', ')
      const order = s.pk.map(p => quoteIdent(p)).join(', ')
      const raw = (await sql.unsafe(`SELECT ${cols} FROM ${quoteIdent(model)} ORDER BY ${order}`)) as Record<string, unknown>[]
      const canonical = raw.map(row => stableStringify(s.columns.map(c => normalize(row[c.name], c.type)))).join('\n')
      out[model] = { rows: raw.length, hash: createHash('sha256').update(canonical).digest('hex').slice(0, 16) }
    }
    return out
  } finally {
    await sql.end({ timeout: 1 })
  }
}

function sqliteFileFromUrl(url: string): string {
  const p = url.startsWith(SQLITE_URL_PREFIX) ? url.slice(SQLITE_URL_PREFIX.length) : url
  return path.isAbsolute(p) ? p : path.resolve(process.cwd(), p)
}

async function main() {
  const si = process.argv.indexOf('--source')
  const ti = process.argv.indexOf('--target')
  if (si === -1 || ti === -1) { console.error('usage: verify.ts --source <sqlite-url> --target <postgres-url>  (or both reversed)'); process.exit(1) }
  const sourceUrl = process.argv[si + 1]
  const targetUrl = process.argv[ti + 1]
  const isPg = (u: string) => u.startsWith('postgres')
  const spec = modelSpecs()

  let src: Record<string, Fingerprint>
  let dst: Record<string, Fingerprint>
  try {
    const jobs: Promise<Record<string, Fingerprint>>[] = []
    if (isPg(sourceUrl)) jobs.push(fingerprintPostgres(sourceUrl, spec))
    else jobs.push(fingerprintSqlite(sqliteFileFromUrl(sourceUrl), spec))
    if (isPg(targetUrl)) jobs.push(fingerprintPostgres(targetUrl, spec))
    else jobs.push(fingerprintSqlite(sqliteFileFromUrl(targetUrl), spec))
    ;[src, dst] = await Promise.all(jobs)
  } catch (e) {
    console.error(`verify could not read databases: ${(e as Error).message}`)
    process.exit(1)
  }

  let mismatches = 0
  for (const [model, s] of Object.entries(src)) {
    const d = dst[model]
    if (!d) { console.log(`MISSING in target: ${model}`); mismatches++; continue }
    if (s.rows !== d.rows || (s.rows > 0 && s.hash !== d.hash)) {
      console.log(`MISMATCH ${model}: rows ${s.rows}→${d.rows}, hash ${s.hash}→${d.hash}`)
      mismatches++
    } else {
      console.log(`ok ${model}: ${s.rows} rows · ${s.hash}`)
    }
  }
  for (const model of Object.keys(dst)) {
    if (!src[model]) { console.log(`EXTRA in target: ${model}`); mismatches++ }
  }
  if (mismatches) { console.log(`\nFAILED: ${mismatches} model(s) differ`); process.exit(1) }
  console.log('\nPASSED: source and target are equivalent')
}

main().catch(e => { console.error(e); process.exit(1) })
