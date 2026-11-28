#!/bin/bash
# Production backup + restore validation for PostgreSQL (Phase: backup/restore).
# Dumps the live database in custom format, verifies the archive is readable,
# restores it into a scratch database, and compares per-table row counts
# between the live and restored databases. Exit code 0 = validated.
#
# Usage: bash scripts/backup-pg.sh <postgres-url> <backup-dir> [scratch-db-name]
# Requires pg_dump/pg_restore (v16+) and psql-compatible access. The scratch
# database is created and dropped by this script — never point it at a
# database you cannot afford to have created next to.
set -u
cd "$(dirname "$0")/.."

URL="${1:?usage: backup-pg.sh <postgres-url> <backup-dir> [scratch-db]}"
DIR="${2:?usage: backup-pg.sh <postgres-url> <backup-dir> [scratch-db]}"
SCRATCH="${3:-sellora_backup_validate}"
STAMP="$(date +%Y%m%d-%H%M%S)"
DUMP="$DIR/sellora-$STAMP.dump"

mkdir -p "$DIR"
STAMP_LOG="$DIR/.stamp"

echo "=== 1. dump (custom format, compressed) ==="
pg_dump "$URL" --format=custom --no-owner --no-privileges --file "$DUMP" || { echo "FAIL: pg_dump"; exit 1; }
ls -la "$DUMP"

echo "=== 2. archive readable (table of contents) ==="
pg_restore --list "$DUMP" > "$DIR/.toc.txt" || { echo "FAIL: pg_restore --list"; exit 1; }
TOC_TABLES=$(grep -cE '; (TABLE|TABLE DATA) ' "$DIR/.toc.txt" || true)
echo "archive contains $TOC_TABLES table entries"

echo "=== 3. restore into scratch database ==="
SPLIT="${URL%/*}"
pg_drop="$SPLIT/$SCRATCH"
psql_available=0
if command -v psql >/dev/null 2>&1; then psql_available=1; fi

if [ "$psql_available" = "1" ]; then
  psql "$SPLIT/postgres" -c "DROP DATABASE IF EXISTS $SCRATCH;" -c "CREATE DATABASE $SCRATCH;" >/dev/null
else
  # psql not installed (prisma-managed environments): use prisma db execute
  echo "CREATE DATABASE $SCRATCH;" | bunx prisma db execute --url "$SPLIT/postgres" --stdin --schema prisma/schema.prisma >/dev/null 2>&1 || true
fi
pg_restore --no-owner --no-privileges --dbname "$pg_drop" "$DUMP" || { echo "FAIL: pg_restore"; exit 1; }
echo "restore ok"

echo "=== 4. row-count verification (live vs restored) ==="
bun - "$URL" "$pg_drop" <<'TS'
import postgres from 'postgres'
const [liveUrl, restUrl] = process.argv.slice(2)
const live = postgres(liveUrl, { max: 1 })
const rest = postgres(restUrl, { max: 1 })
const tables = (await live`select tablename from pg_tables where schemaname = 'public' order by tablename`).map(r => r.tablename)
let mismatch = 0
for (const t of tables) {
  const ident = live.identifier ? live.identifier(t) : postgres(t)
  const a = Number((await live`select count(*) c from ${ident}`)[0].c)
  const identR = rest.identifier ? rest.identifier(t) : postgres(t)
  const b = Number((await rest`select count(*) c from ${identR}`)[0].c)
  const ok = a === b
  if (!ok) mismatch++
  console.log(`${ok ? 'ok' : 'MISMATCH'} ${t}: ${a} → ${b}`)
}
await live.end({ timeout: 1 }); await rest.end({ timeout: 1 })
if (mismatch) { console.log(`FAILED: ${mismatch} table(s) differ`); process.exit(1) }
console.log('PASSED: restored database row counts match the live database')
TS
[ $? -ne 0 ] && { echo "FAIL: verification"; exit 1; }

echo "=== 5. cleanup scratch database ==="
if [ "$psql_available" = "1" ]; then
  psql "$SPLIT/postgres" -c "DROP DATABASE IF EXISTS $SCRATCH;" >/dev/null
else
  echo "DROP DATABASE IF EXISTS $SCRATCH;" | bunx prisma db execute --url "$SPLIT/postgres" --stdin --schema prisma/schema.prisma >/dev/null 2>&1 || true
fi

echo "PASSED: backup + restore validated ($DUMP)"
