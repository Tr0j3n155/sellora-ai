# Sellora AI — SQLite → PostgreSQL migration runbook

Status: **validated against a real PostgreSQL 16 database** (2026-11-27): export from SQLite → import into a fresh PostgreSQL 16.4 → cross-provider content-hash verification passed (45/45 models equivalent), and the full application battery (publishing pipeline, durable jobs, entitlements, tenant isolation, webhooks) ran green ON PostgreSQL. The SQLite→SQLite round-trip remains a CI regression check. The actual production cutover has NOT been executed — see download/sellora-pg-cutover-plan.md (approval-gated).

## 0. Principles

- **Non-destructive:** the source SQLite database is never modified. Export is read-only; import writes only to the new PostgreSQL database.
- **Idempotent:** import upserts by primary key (derived from the Prisma DMMF — `id`, or `workspaceId` for Subscription/BusinessProfile/AiWorkspaceConfig). Re-running a failed import is safe.
- **Verifiable:** `verify.ts` compares per-model row counts AND a sampled content hash; exit code 1 on any mismatch.

## 1. Freeze writes (cutover window)

Stop the app and the cron mini-service so no writes land in SQLite during export:

```bash
# in the deployment environment
pm2 stop sellora-app cron-service   # or your process manager equivalent
```

## 2. Export from SQLite (read-only)

```bash
bun scripts/migrate-to-postgres/export.ts --out /tmp/sellora-export
# → 45 model files + manifest.json with dependency-safe import order
```

## 3. Provision PostgreSQL and switch the Prisma schema

```bash
# Create the database (adjust to your provider):
psql -c "CREATE DATABASE sellora;" -c "CREATE USER sellora WITH PASSWORD '<strong-password>';"
psql -c "GRANT ALL PRIVILEGES ON DATABASE sellora TO sellora;"

# Switch the Prisma provider:
#   prisma/schema.prisma → provider = "postgresql"
#   .env                 → DATABASE_URL="postgresql://sellora:<password>@<host>:5432/sellora"
bunx prisma db push     # creates the full schema in PostgreSQL
```

## 4. Import

```bash
bun scripts/migrate-to-postgres/import.ts --dir /tmp/sellora-export
```

## 5. Verify

```bash
bun scripts/migrate-to-postgres/verify.ts \
  --source "file:db/custom.db" \
  --target "postgresql://sellora:<password>@<host>:5432/sellora"
# → "PASSED: source and target are equivalent" or exit 1 with per-model diffs
```

## 6. Smoke test before declaring success

```bash
bun run dev                     # or your production build
curl -s localhost:3000/api/health | jq .dependencies   # database: true
# log in → dashboard loads with real counts → workspace switch → AI command → publish test
```

## 7. Rollback

- The source SQLite file was never touched: point `DATABASE_URL` back to `file:db/custom.db`, restart. Nothing else to undo.
- Keep `/tmp/sellora-export/` for 7 days as an extra safety net.

## Connection pooling (production)

Add to `DATABASE_URL` for a pooled production deployment: `?connection_limit=10&pool_timeout=20` (PgBouncer users: add `?pgbouncer=true&connection_limit=5` and keep `prisma db push` on a direct connection).

## Cross-provider verification

`verify.ts` works across providers in one invocation (SQLite `file:` URL vs `postgresql://` URL): it reads raw rows through bun:sqlite / the postgres driver and normalizes types via the Prisma DMMF (epoch-ms dates, 0/1 booleans, key-sorted JSON) so identical logical data hashes identically on both engines. Any schema change requires re-running `prisma db push` on BOTH test databases before verification.

## PostgreSQL backup / restore validation

`bash scripts/backup-pg.sh <postgres-url> <backup-dir> [scratch-db]` — dumps in custom format (compressed), verifies the archive TOC, restores into a scratch database, compares per-table row counts (all 45 tables must match), then drops the scratch database. Run it on every production backup schedule and before the cutover (step 1 of the runbook already produces a SQLite backup; this script is the PostgreSQL-side equivalent after cutover).

## What this does NOT cover

- JSONL export stores dates as `{ "__date": "ISO" }` markers — revive happens in import.ts. Raw JSONL is not directly psql-loadable.
- Binary columns do not exist in the schema (images are data: URLs / object storage), so no BLOB handling is needed.
- If you add new Prisma models later, re-run export/import — table order and PK handling are derived automatically from the current schema.
