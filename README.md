# Sellora AI

AI sales agent application with multi-platform social media publishing, built for SaaS workspaces.

## Features

- **Six-platform social publishing** via a modular adapter architecture: Facebook Pages, Instagram Business, TikTok, Snapchat, X, and WhatsApp Business Cloud API
- **Unified adapter contract**: OAuth flows, AES-256-GCM token encryption, publishing and scheduling, media handling, messaging, comments, webhooks, analytics, rate limiting, and idempotency
- **Per-destination publish outcomes**: each destination in a multi-account publish reports its own result
- **Signed webhooks**: HMAC-SHA256 (`x-sellora-signature`) with `unique(platform, externalEventId)` deduplication, plus Meta `hub.verify_token` handshake
- **Durable jobs queue** with worker tick authentication and retry semantics
- **Realtime events** (port 3003) and cron scheduling (port 3020) mini-services
- **Workspace isolation** with permission-gated realtime and AI context
- **Sandbox integration mode** for end-to-end pipeline testing without live platform credentials

## Stack

- Runtime: Bun
- Framework: Next.js (App Router) + TypeScript
- Database: Prisma ORM; SQLite for development, PostgreSQL 16 migration tooling included (`scripts/migrate-to-postgres/`)
- Storage: S3-compatible media storage
- Styling: Tailwind CSS

## Getting started

```bash
bun install
bunx prisma generate
bun run dev
```

Copy `.env.example` if present or create `.env` with the required variables (see `download/sellora-live-integration-checklist.md` for the full production list):

- `DATABASE_URL`
- `CRON_SECRET`
- `WEBHOOK_SECRET`
- `WEBHOOK_VERIFY_TOKEN`
- `REALTIME_SECRET`
- `TOKEN_ENCRYPTION_KEY`

## Testing

`scripts/test-social-pipeline.sh` runs an 11-step end-to-end pipeline covering account connection, publishing, signed webhook delivery, and replay deduplication. Tenant isolation is covered by `scripts/test-tenant-isolation.sh`.

## Status

All integrations are sandbox-tested only. No live platform API testing has been performed; platform credentials and app review approvals are required before live enablement. See `download/sellora-live-integration-checklist.md`.
