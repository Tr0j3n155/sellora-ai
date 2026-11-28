/**
 * Seeds (or cleans) 8 fake connected SocialAccount rows for the
 * entitlements-limit test, through Prisma — so it works on whatever
 * provider DATABASE_URL points to (SQLite CI db, local SQLite, PostgreSQL).
 *
 * Usage: bun scripts/test-entitlements-seed.ts <workspaceId>   (seed 8 rows)
 *        bun scripts/test-entitlements-seed.ts <workspaceId> --cleanup
 */
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const PLATFORMS = ['facebook', 'instagram', 'tiktok', 'snapchat', 'facebook', 'instagram', 'x', 'snapchat'] // leaves whatsapp free for the 402 attempt

async function main() {
  const ws = process.argv[2]
  const cleanup = process.argv.includes('--cleanup')
  if (!ws) { console.error('usage: test-entitlements-seed.ts <workspaceId> [--cleanup]'); process.exit(1) }

  await prisma.socialAccount.deleteMany({ where: { workspaceId: ws, id: { startsWith: 'ent-fake-' } } })
  if (cleanup) { console.log('cleaned fake accounts'); return }

  const rows = PLATFORMS.map((platform, i) => ({
    id: `ent-fake-${ws}-${i}`,
    workspaceId: ws,
    platform,
    accountName: `Fake ${i}`,
    handle: `@fake${i}`,
    status: 'connected',
    permissions: [] as unknown as never,
    connectionMode: 'sandbox',
    adapter: 'test',
    lastSync: new Date('2026-01-01T00:00:00.000Z'),
    connectedAt: new Date('2026-01-01T00:00:00.000Z'),
  }))
  await prisma.socialAccount.createMany({ data: rows })
  const count = await prisma.socialAccount.count({ where: { workspaceId: ws, id: { startsWith: 'ent-fake-' } } })
  if (count !== 8) throw new Error(`expected 8 fake accounts, got ${count}`)
  console.log('seeded to 8 connected accounts')
}

main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1) }).finally(() => prisma.$disconnect())
