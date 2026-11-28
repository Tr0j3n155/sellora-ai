# Sellora AI — Production-Readiness Implementation Report

**Date:** 2026-11-27 · **Scope:** Prioritized production transformation executed from a direct repository audit. Nothing was rebuilt; every change preserves the existing adapters, OAuth flows, capability matrix, publishing pipeline, webhook service and UI. No destructive migration was executed and nothing was deployed.

---

## 1. Executive summary

The repository was audited directly (code, schema, runtime) rather than relying on the prior report. The six-platform architecture was confirmed intact, and the audit surfaced concrete gaps. Ten production-readiness areas were then triaged into a priority plan, and the safe, testable ones were implemented in this session:

| # | Area | Result |
|---|---|---|
| 1 | PostgreSQL migration | **Tooling implemented + round-trip VALIDATED** (45 models, byte-equivalent). Cutover needs a PG host — runbook ready. |
| 2 | S3 media storage | **Implemented** (SigV4 signing, zero SDK deps, env-gated) + automatic data-URL→public-URL resolution in the publish pipeline + multipart upload API. |
| 3 | Durable jobs | **Implemented + integration-tested**: DB-backed queue, retries with exponential backoff + jitter, dedupe keys, dead-letter handling, stale-claim recovery, admin requeue, cron-tick driver. |
| 4 | Live integration testing | **BLOCKED** — no developer credentials in this environment. Nothing live was claimed; exact requirements documented per platform below. |
| 5 | Approval readiness tracking | **Implemented**: `PlatformApproval` model, API, UI panel — 34 gates auto-derived from the official capability matrix. |
| 6 | Instagram carousel | **Completed**: official children-container flow (`is_carousel_item=true` → `CAROUSEL` parent), multi-image picker in Studio, payload plumbing. |
| 7 | Platform analytics | **Implemented**: `fetchInsights` on 4 adapters (FB/IG/TikTok live pulls; WhatsApp honest partial; X/Snapchat unsupported), daily pull jobs, `MetricDay.platformMetrics`, Analytics UI block. **Sandbox pulls never fabricate data.** |
| 8 | Webhook hardening | **Verified + previously repaired** (resume session): verify-first, internal-signing gate, tenant resolution by account, replay dedup — all asserted in the pipeline test. |
| 9 | Entitlements | **Implemented + tested**: starter/growth/pro limits enforced server-side at 5 call sites (connects, content, AI copy, AI images, invites), 402 + upgrade hint. Pending invites hold seats. |
| 10 | CI / backup / monitoring | **Implemented**: GitHub Actions (lint, dual-provider schema check, integration tests, build), Prometheus `/api/metrics` (50 series), backup + restore-validation script. |

## 2. Per-platform status separation

Status categories: **Implemented & sandbox-tested** · **Live API tested** · **Awaiting app review / business approval** · **Blocked by credentials or account requirements** · **Unsupported by official API**. Nothing in this session was live-tested — sandbox tests never count as live verification.

| Platform | Publishing | Messaging | Comments | Webhooks | Insights |
|---|---|---|---|---|---|
| **Facebook Pages** | Implemented & sandbox-tested · **live path awaiting app review** (`pages_manage_posts`) + Business verification | Implemented · awaiting `pages_messaging` review | Implemented · awaiting `pages_read_user_content` | Implemented & tested (hub.challenge + `X-Hub-Signature-256`; unsigned POST → 401) | **Live pull implemented** (page followers + day impressions) — **blocked by credentials** |
| **Instagram Business** | **Carousel completed** (children containers) & sandbox-tested · live awaiting `instagram_content_publish` review; needs Business account | Implemented · awaiting `instagram_manage_messages` | Implemented (webhook ingest) | Implemented & tested | **Live pull implemented** (`/{ig-id}/insights`) — **blocked by credentials + `instagram_manage_insights` approval** |
| **TikTok** | Implemented & sandbox-tested · **blocked by app audit** (unaudited apps are forced SELF_ONLY — private posts only) | **Unsupported** (no organic DM API) | Blocked (restricted Comments API access) | Implemented & tested (`TikTok-Signature`) | **Live pull implemented** (`/v2/user/info/` follower_count) — **blocked by credentials** |
| **Snapchat** | **Unsupported by official API** (no organic publishing API; Marketing API is ads-only) — refused honestly in both modes | Unsupported | Unsupported | Unsupported (organic) — receiver rejects in live mode | Unsupported (organic) |
| **X (Twitter)** | Implemented & sandbox-tested · **blocked by developer tier** (paid tier needed for realistic volume) | Implemented · **blocked below Basic tier** | Implemented (reply model) | Implemented & tested (CRC + signature; CRC gated 503 without secret) | **Unsupported at current tier** (Account Metrics is paid) |
| **WhatsApp Cloud** | **Unsupported** (messaging platform) — refused honestly | Implemented & sandbox-tested · **blocked by WABA + Business verification** | N/A | Implemented & tested (hub.challenge) | Honest partial: conversation analytics needs a linked WABA id — returns skipped, never fabricated |

**Live API tested: none.** The deployment holds no `META_APP_ID/SECRET`, `TIKTOK_*`, `SNAP_*`, `X_*` or WABA credentials, so every adapter runs in sandbox mode — clearly labelled end-to-end (UI badges, health details, webhook sandbox flags).

## 3. What was built (component map)

**Server**
- `src/server/jobs.ts` — durable queue: `enqueue` (dedupe via unique `dedupeKey`), atomic claim, exponential backoff (30 s → 30 min cap + jitter), `NonRetryableJobError` → immediate dead-letter, stale-running recovery (10 min), `requeueJob` admin action, `queueStats`.
- `src/server/job-handlers.ts` — consumers: `analytics.pull` (live-only insights → `MetricDay.platformMetrics`), `token.refresh` (proactive refresh via health check), `content.publish` (retryable cross-platform publish). `scheduleAnalyticsPulls()` enqueues one deduped pull per live account per day.
- `src/server/entitlements.ts` — `PLAN_LIMITS` (starter/growth/pro), usage counted from real rows, `assertWithinLimit` gate, 402 mapping with upgrade hint.
- `src/server/storage.ts` — S3-compatible PUT/presigned-GET with raw AWS SigV4 (node:crypto, no SDK), local `public/uploads` fallback, `MEDIA_PUBLIC_BASE_URL` override; data-URI decoding.
- `src/server/social/publish.ts` — publish-time media resolution: data URLs are uploaded to storage once and cached on `GeneratedImage.externalUrl`; carousel children resolved from `payload.carouselImages`.
- Adapters — `fetchInsights` (facebook/instagram/tiktok/whatsapp), Instagram carousel children flow.
- API routes — `POST /api/media/upload`, `GET /api/jobs` + `POST /api/jobs/[id]/requeue`, `GET/PUT /api/social/approvals`, `GET /api/metrics`.

**Schema (additive only)**
- `Job` (status/priority/attempts/maxAttempts/dedupeKey/runAt/lastError/result + indexes)
- `PlatformApproval` (unique workspaceId+platform+item)
- `MetricDay.platformMetrics Json?`, `ContentItem.payload Json?`, `MediaAsset.url String?`
- No column was dropped or retyped; no data was migrated or deleted.

**Frontend**
- Integrations view: **Approval readiness panel** (34 gates across the six core platforms, per-gate status dropdown, audit-logged).
- Studio: **carousel dialog** — pick 1–9 additional images, creates `instagram_carousel` draft with `payload.carouselImages`.
- Analytics: **Live platform insights block** — renders only when real API pulls exist; honest empty in sandbox.

**Database / scripts**
- `scripts/migrate-to-postgres/{export,import,verify}.ts` — DMMF-derived dependency order, PK handling for non-`id` primary keys, date revival markers, per-model fingerprint verification.
- `scripts/backup-db.sh` — SQLite online backup (`integrity_check` + row counts) and restore validation.
- `scripts/test-jobs.sh` (+ `test-jobs-runtime.ts`) and `scripts/test-entitlements.sh` — new integration suites.
- `.github/workflows/ci.yml` — lint, dual-provider Prisma validation, seed, server boot, all three integration suites, metrics smoke, production build; plus standalone migration-roundtrip and backup-validation jobs with a PostgreSQL 16 service.

## 4. Verification evidence (all executed 2026-11-27)

| Check | Result |
|---|---|
| `bun run lint` | clean |
| `tsc --noEmit` (src + scripts) | clean (examples/mini-services/skills excluded — separate runtimes) |
| `bun run build` (production) | succeeds; all new routes registered |
| Six-platform pipeline (`test-social-pipeline.sh`, 11 steps) | all pass — incl. signed-webhook tenant resolution, tampered-signature 401, replay dedup |
| Job queue suite | PASS: dedupe, retry×2 with backoff, success on attempt 3, non-retryable dead-letter, unknown-type dead-letter, requeue, stats; cron tick drains queue |
| Entitlements suite | PASS: 9th account → 402, seat-limit invite → 402 (pending invites counted) |
| Migration round-trip | **PASSED**: export 45 models → import into fresh DB → `verify.ts` "source and target are equivalent" |
| Backup/restore | PASS: integrity ok, 45 tables / 992 rows, restore validated |
| Metrics endpoint | 50 Prometheus series (queue, webhooks, publishing, domain counters, deployment facts) |
| Browser smoke (agent-browser) | login → Integrations (approval panel renders 34 gates) → Studio → Analytics — zero console/page errors |

## 5. Remaining blockers & exact requirements for live operation

### 5.1 Environment variables required (per platform)

| Platform | Variables | Where to obtain |
|---|---|---|
| Facebook Pages | `META_APP_ID`, `META_APP_SECRET`, `WEBHOOK_VERIFY_TOKEN` | developers.facebook.com → App → Facebook Login + Webhooks products |
| Instagram | same `META_APP_*` | + Business/Creator account linked to a Facebook Page |
| WhatsApp | same `META_APP_*` | + Embedded Signup, `WEBHOOK_VERIFY_TOKEN` |
| TikTok | `TIKTOK_APP_ID`, `TIKTOK_APP_SECRET` | developers.tiktok.com → Content Posting API product |
| Snapchat | `SNAP_CLIENT_ID`, `SNAP_CLIENT_SECRET` | kit.snapchat.com → Snap Kit app (identity scope only) |
| X | `X_API_KEY` (client id), `X_API_SECRET` | developer.x.com → project with OAuth 2.0 + user scopes |
| Infrastructure | `TOKEN_ENCRYPTION_KEY` (32-byte base64), `WEBHOOK_SECRET`, `CRON_SECRET`, `REALTIME_SECRET`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL` (or presigned GETs), `MEDIA_PUBLIC_BASE_URL` (when local storage; must be publicly reachable for platform media pulls), `METRICS_SECRET`, public HTTPS base URL for webhook callbacks | your deployment / bucket provider |

### 5.2 Platform approvals required before live verification

1. **Meta app review**: `pages_manage_posts`, `pages_read_user_content`, `pages_messaging`, `instagram_content_publish`, `instagram_manage_comments`, `instagram_manage_messages`, `instagram_manage_insights` (+ Business verification for advanced access).
2. **TikTok app audit** — without it Direct Post is forced to SELF_ONLY (private), making publishing pointless for business use.
3. **WhatsApp**: Meta Business verification → WABA creation → Embedded Signup → message-template approvals.
4. **X**: developer project with elevated access; **Basic tier or higher** for DMs and meaningful write volume; Account Activity API (webhooks) is paid-tier.
5. **Snapchat**: Snap Kit app approval — identity only; organic publishing remains unsupported by platform policy forever.

### 5.3 Open engineering follow-ups (honest gaps)

1. **Live credential testing** — the complete live-test checklist is unexercised until a single real credential set exists. The pipeline script + adapters are ready; run against one platform first (Facebook is the cheapest gate).
2. **PostgreSQL cutover** — tooling validated; needs a PG host + the runbook freeze/export/import/verify window (`scripts/migrate-to-postgres/README.md`).
3. **TikTok photo carousel** — `imageUrls` support was added to the contract and Instagram consumes it; TikTok's photo-mode init (`/v2/post/publish/content/init/`) can now be extended to pass multiple URLs when live credentials enable testing.
4. **Analytics metric depth** — pulled insights cover followers/reach/engagement; per-post insights and WhatsApp conversation analytics require WABA-linked pulls (documented, not implemented).
5. **Job-worker process isolation** — the queue is drained by the cron tick in-process; a dedicated worker process (same engine) is advisable at high volume.
6. **`next build` type gate in CI** — the full `tsc` gate runs via `bun run build` (Next's type checking); repo-wide `tsc --noEmit` remains non-blocking because mini-services/examples use separate runtimes.

## 6. Honest limitations of this report

- Every "implemented & tested" claim above refers to **sandbox-mode testing** and the automated suites; no live platform API call was made from this environment, because none can be.
- The entitlement limits are enforced server-side but the Billing UI does not yet display the usage snapshot (the data is available via `/api/workspaces/[id]/billing`; surfacing is a small UI task).
- The local storage fallback writes under `public/uploads` — fine for sandbox and single-host deployments; production should always configure S3 + CDN.

---

## 7. Session addendum (Task 10, 2026-11-27): cutover testing, S3 validation, remaining engineering gaps closed

### 7.1 What changed since the previous report

| Area | Change | Evidence |
| --- | --- | --- |
| Media permissions | `media.create` permission added (it existed in NO role — the upload route 403'd for everyone) | multipart upload succeeds; 400/413 validation intact |
| Migration verify | `verify.ts` rewritten cross-provider (bun:sqlite + postgres driver, DMMF type normalization) | SQLite→PG16 verify PASSED 45/45; SQLite→SQLite regression still passes |
| PG16 testing | Export→import→verify on fresh PG 16.4 + full app battery ON PostgreSQL | pipeline 11/11, jobs, entitlements, isolation — all green on PG |
| Cutover plan | `download/sellora-pg-cutover-plan.md` — approval-gated, rollback < 5 min | NOT executed; provider remains sqlite |
| S3 storage | Validated against a real S3 server (SeaweedFS, SigV4 enforced): PUT/presigned GET/direct public URL/multipart upload/publish-time upload + URL caching/signed ListObjects | scripts/test-s3-storage.sh PASSED |
| TikTok carousel | photo_images[] (official DIRECT_POST, ≤35) — multi-image photo posts | shape per official docs; live pending app audit |
| Per-post analytics | `fetchPostInsights` on contract + facebook/instagram/tiktok; wired into `analytics.pull` (writes destination.payload.postInsights) | honest skips in sandbox; live pending credentials |
| WhatsApp analytics | Official WABA `conversation_analytics` pull + additive `SocialAccount.wabaId` + `PATCH … {action:"set-waba"}` | honest skip without WABA id |
| Dedicated worker | `mini-services/worker` (15s) + `POST /api/jobs/tick` (cron-secret gated); existing queue untouched | live drain verified: job enqueued → drained < 15s → succeeded |
| Billing UI | Server-verified usage snapshot: new `GET /api/workspaces/[id]/billing` + BillingTab section | browser-verified rendering; per-workspace 403s intact |
| Health checks | `/api/health` now includes storage mode, queue depth/dead, webhook 24h rejected/failed, live/invalid accounts, worker lastTick | verified on boot + after cron tick |
| CI | migration-roundtrip now runs against postgres:16-alpine (cross-provider verify) in addition to the SQLite regression | ci.yml updated; YAML validated |
| PG backup | `scripts/backup-pg.sh` (dump → TOC → restore-to-scratch → 45-table row-count verify) | validated against PG16: all tables equal |
| Isolation | `scripts/test-tenant-isolation.sh` — 12-section suite | PASSED (see §7.3) |

### 7.2 Post-roundtrip database note

Schema additive changes this session (`SocialAccount.wabaId`) are already pushed to both SQLite and the local PG16 test databases; the JSONL export/import re-run remains byte-equivalent (re-verified after the schema change).

### 7.3 Verification evidence (Task 10)

- lint clean; tsc clean (src + scripts + mini-services); `bun run build` (production) SUCCEEDS
- Final boot: health healthy — deps db/llm/realtime true, storage mode reported, queue snapshot present, worker lastTick present
- `scripts/test-social-pipeline.sh` 11/11 green (incl. signed sandbox webhook full wire path, tampered 401, replay duplicate)
- `scripts/test-jobs.sh` 8 PASS; `scripts/test-entitlements.sh` PASS (Prisma seeder, provider-agnostic)
- `scripts/test-s3-storage.sh` PASSED (SeaweedFS SigV4-enforced)
- `scripts/test-tenant-isolation.sh` PASSED (12 sections)
- `scripts/test-worker-live.sh` PASSED (realtime true after first emit; worker drained an analytics.pull in <15s, honest sandbox skip)
- `scripts/backup-pg.sh` PASSED (45/45 tables row-identical after restore)
- Cross-provider verify: "PASSED: source and target are equivalent" (after schema change re-push)
- Browser: workspace → Settings → Billing shows "SERVER-VERIFIED USAGE" with real labels; zero console errors

### 7.4 What is still blocking production (unchanged in nature, sharper now)

1. **Live platform credentials + approvals** — no platform has been live-tested; see `download/sellora-live-integration-checklist.md` for the per-platform checklist, exact env vars and approval gates. Do not mark live features as working until a real API call succeeds and is verified.
2. **PostgreSQL cutover execution** — fully prepared and tested; requires the approval-gated window in `sellora-pg-cutover-plan.md`.
3. **Production configuration** — S3_* env vars on a real bucket with public-read (CDN) base URL; all infra secrets from the checklist table.
