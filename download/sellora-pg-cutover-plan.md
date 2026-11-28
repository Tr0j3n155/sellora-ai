# Sellora AI — PostgreSQL 16 Production Cutover Plan

Status: **READY — awaiting explicit approval to execute.** Nothing in this plan has been executed against any production database. The active sandbox database is still SQLite (`db/custom.db`), untouched. All steps below were validated in this session against a fresh PostgreSQL 16.4 database (`sellora_cutover` / `sellora_app` on localhost:5433): export → import → cross-provider content-hash verification → full application test battery (publishing pipeline, durable jobs, entitlements, tenant isolation, webhooks) all passed.

## Verified facts (this session)

| Check | Result |
| --- | --- |
| Export from SQLite (read-only JSONL) | 45 models, 1,185 rows, manifest with dependency-safe order |
| `prisma db push` on PostgreSQL 16.4 | clean schema creation |
| Import into PostgreSQL 16.4 | clean, idempotent (re-run produced no errors, no duplicates) |
| Cross-provider verification (`scripts/migrate-to-postgres/verify.ts`) | **PASSED: source and target are equivalent** (per-model row counts + canonical content hashes, 45/45 models) |
| Application on PostgreSQL 16.4 | server boots, health `database: true`; 11-step six-platform pipeline PASSED; durable-jobs suite PASSED (dedupe/retry/backoff/DLQ/requeue/stats with real PG queries); entitlements 402 gates PASSED; tenant-isolation checks PASSED (no cross-workspace account leak; cross-user workspace data access → 403); webhook handshake/signature/replay checks PASSED |
| Rollback safety | the SQLite source file is never modified by any step |

## Prerequisites (production host)

1. PostgreSQL 16 server reachable from the app (TLS for non-local connections).
2. `DATABASE_URL` secret material: `postgresql://<user>:<strong-password>@<host>:5432/sellora?connection_limit=10&pool_timeout=20`.
3. App secrets unchanged: `CRON_SECRET`, `WEBHOOK_SECRET`, `WEBHOOK_VERIFY_TOKEN`, `REALTIME_SECRET`, `TOKEN_ENCRYPTION_KEY` (token ciphertexts in the migrated rows decrypt with the SAME `TOKEN_ENCRYPTION_KEY` — do not rotate it during cutover), `SESSION_HMAC_SECRET` if sessions must survive the switch.
4. A filesystem or object-storage backup of the SQLite file taken before the window.

## Cutover window procedure (estimated 20–35 min)

1. **Announce + backup (T-10 min).** `bash scripts/backup-db.sh <backup-dir>` (online backup + integrity check + restore validation). Verify the backup file exists and the restore row-count report passes.
2. **Freeze writes (T-0).** Stop app servers and the cron mini-service (`pm2 stop …` or process-manager equivalent). Verify no writer holds `db/custom.db` (`lsof db/custom.db` empty). The database is now frozen; SQLite is never touched again by this procedure.
3. **Export (≈1 min).** `bun scripts/migrate-to-postgres/export.ts --out /tmp/sellora-export` → 45 JSONL files + manifest.
4. **Provision PostgreSQL schema (≈2 min).** Create database + user; set `prisma/schema.prisma` → `provider = "postgresql"`; `DATABASE_URL` → the postgres URL; `bunx prisma generate`; `bunx prisma db push --skip-generate`.
5. **Import (≈2–5 min at current volume; scales linearly).** `bun scripts/migrate-to-postgres/import.ts --dir /tmp/sellora-export` — idempotent upserts by primary key; safe to re-run on any failure.
6. **Verify (≈1 min).** `bun scripts/migrate-to-postgres/verify.ts --source "file:db/custom.db" --target "$DATABASE_URL"` — must print `PASSED: source and target are equivalent`. **This is the go/no-go gate. On any mismatch, execute rollback immediately.**
7. **Smoke (≈5 min).** Start app + cron on PostgreSQL. Check `/api/health` (`database: true`), log in with a real account, confirm dashboard counts match pre-cutover numbers, switch workspaces, submit an AI command, connect-check the Social view, publish one sandbox post, confirm a cron tick drains (`POST /api/cron/tick` returns `queue` stats).
8. **Post-cutover monitoring (first 24 h).** Watch `/api/metrics` (queue depth, dead-letter counter, webhook 24 h series) and error logs. Keep the SQLite file and export directory for 7 days.

## Rollback (any failure before or during smoke)

- The SQLite file was never written by the cutover procedure: point `DATABASE_URL` back to `file:db/custom.db`, set `prisma/schema.prisma` provider back to `sqlite`, `bunx prisma generate`, restart. Total rollback time < 5 minutes.
- If the failure is discovered AFTER users have written data to PostgreSQL (post-cutover), rollback requires a reverse export/import (supported by the same tooling: export from PostgreSQL, import into a fresh SQLite database) — treat as a new cutover with its own freeze window. This is why the verification gate (step 6) exists.

## Explicitly NOT done (awaiting approval)

- No production database was created, written, or destroyed.
- `prisma/schema.prisma` remains `provider = "sqlite"` in the repository; the switch happens only inside the cutover window.
- No `.env` in any deployment was changed.

## Approval checklist

- [ ] Production PostgreSQL 16 host + credentials provisioned
- [ ] Maintenance window scheduled
- [ ] Backup directory verified writable
- [ ] `TOKEN_ENCRYPTION_KEY` confirmed identical in the new deployment environment
- [ ] Explicit go-ahead received
