# Sellora AI — Technical Audit Report

**Date:** 2026-11-27 · **Scope:** Static, read-only inspection of the repository at `/home/z/my-project` (no files modified, no packages installed, no migrations run, no services restarted, no secrets exposed).
**Purpose:** Evidence base for an external senior architect designing: Prototype/Existing Backend → Secure, Scalable, Multi-Tenant Production SaaS.

**Evidence conventions used in this report**

- **Verified** — read directly in source; file path + function + line numbers given.
- **Inferred** — deduced from verified code behavior; explicitly labeled.
- **Missing** — searched for and not found; the search is described.
- **Unverified claim** — a claim found in code comments/README but not backed by implementation.

Line numbers refer to the current working tree and were read directly from the files cited.

---

## 1. Executive Summary

Sellora AI is a single-repo Next.js application: one client-side SPA ("Aimee — AI Marketing, Social Media & Sales Employee") with ~27 in-app views, a Next.js Route Handler API (59 route files), a Prisma/SQLite database (41 tables), a Bun socket.io realtime mini-service, and a Bun cron mini-service that pokes the API into performing background work every minute.

**The most important finding: this codebase is far beyond a UI mock.** A real multi-tenant backend exists and is wired end-to-end: scrypt password hashing, DB-backed sessions, real TOTP 2FA, a 5-layer server-side authorization chain (session → membership → role → permission → resource scope) in `src/server/guard.ts`, `workspace_id` scoping on all 30+ domain tables, a server-side audit trail, API keys with scopes, a real background worker with follow-up sequence stop conditions, a signed webhook ingest pipeline, LLM-backed AI features with permission gates and human approval gates, and a Stripe Checkout path. This matches the "stage 4" hardening described in `worklog.md`.

**However, it is not production-grade, and several outward-facing claims are only partially true:**

1. **All platform "publishing/sending" is simulated.** The worker "publishes" a post by flipping a status in the DB (`src/app/api/cron/tick/route.ts:43-70`); no Instagram/Facebook/WhatsApp/TikTok API is ever called to deliver content or messages. Comment replies and conversation replies are stored locally only. Bulk-message and discount approval executions are log-only no-ops (`src/app/api/approvals/[id]/resolve/route.ts:89-93`).
2. **OAuth tokens are never persisted.** The Meta OAuth callback exchanges the code and then throws the access token away — `SocialAccount` has no token column (`src/app/api/integrations/oauth/[platform]/callback/route.ts:53-75`, `prisma/schema.prisma:257-281`). TikTok/X/LinkedIn/WhatsApp have authorize URLs but no token-exchange implementation. Live integrations therefore cannot actually act on the platforms.
3. **Webhook tenant resolution is caller-supplied** (`workspaceId` comes from the POST body, not from an account→workspace mapping — `src/app/api/webhooks/[platform]/route.ts:58-61`), signature verification is a custom `x-sellora-signature` scheme rather than platform-native signatures (Meta `X-Hub-Signature-256` etc.), and there is no event-id idempotency or replay protection.
4. **Billing is incomplete:** only `checkout.session.completed` is handled; no renewals, cancellations, payment-failure states; plan usage/seats/AI limits are defined (`PLANS`) but never enforced server-side; usage counters are never incremented.
5. **No tests exist** (no test runner, zero test files), TypeScript errors are ignored at build (`next.config.ts:6-8`), and there is no CI, Docker, backups, or monitoring beyond two `/health` endpoints.
6. **Confirmed security defects** include a cross-tenant mutation in the notifications route, an unauthenticated image-serving endpoint, a privilege-escalation path via `members.update` → self-assign preset `owner` role, reflected HTML injection in the OAuth callback error page, hardcoded HMAC fallback secrets, `secure:false` session cookies, and demo credentials shipped in the client bundle.

**Multi-tenancy status:** real and mostly enforced (workspace-scoped tables, guarded API routes, membership-checked socket rooms), with specific exceptions listed in §8 (webhook workspaceId, assigned-only scoping gaps on mutations and on non-conversation collections, the notifications cross-write bug).

**Bottom line:** preserve the architecture (guard chain, ingest engine, audit, worker logic, approval flow) and upgrade outward-facing layers: Postgres, token vault, platform-native webhook adapters, a real outbound publishing/sending layer, billing lifecycle, queue-backed workers, pagination, tests, and CI. A detailed migration sequence is in §23.

---

## 2. Verified Technology Stack

All items below were verified in manifests and/or imported source code.

| Layer | Technology | Version | Evidence |
|---|---|---|---|
| Frontend framework | Next.js (App Router) | `^16.1.1` | `package.json:60`; `next.config.ts` |
| UI library | React | `^19.0.0` | `package.json:65` |
| Language | TypeScript | `^5` | `package.json:93`; `tsconfig.json` |
| Styling | Tailwind CSS 4 + `tw-animate-css`, shadcn/ui (Radix primitives) | 4 / mixed | `package.json:85-88`, `components.json`, `src/components/ui/*` (44 files) |
| State | Zustand | `^5.0.6` | `package.json:82`; `src/lib/aim/store.ts:3`, `src/lib/aim/saas.ts:12` |
| Client data fetch | plain `fetch` wrapper (`src/lib/aim/api.ts`) — **not** react-query | — | `src/lib/aim/api.ts:19-45` |
| Forms | react-hook-form + @hookform/resolvers | 7.60 | `package.json:68-69` |
| Charts | recharts | `^2.15.4` | `package.json:72` |
| Drag & drop | @dnd-kit | 6.3.1/10.0.0 | `package.json:16-18` |
| Realtime client | socket.io-client | `^4.8.4` | `package.json:74`; `src/lib/aim/realtime.ts:4` |
| ORM | Prisma | `^6.11.1` | `package.json:21,64`; `src/lib/db.ts` |
| Database | SQLite (single file `db/custom.db`) | — | `prisma/schema.prisma:5-8` (`provider = "sqlite"`), `db/custom.db` (823 KB, 41 tables) |
| Backend runtime | Node/Bun (Next standalone); Bun for mini-services | bun-types 1.3.4 | `package.json:8` (`bun .next/standalone/server.js`), `mini-services/*/package.json`, `bun.lock` |
| Package manager | Bun | — | `bun.lock` present; no `package-lock.json`/`pnpm-lock.yaml` |
| AI SDK | `z-ai-web-dev-sdk` | `^0.0.18` | `package.json:80`; `src/server/ai.ts:1` (chat completions + image generations) |
| Scheduling | Bun `setInterval` timer → HTTP POST to API route | — | `mini-services/cron/index.ts:40-63` |
| Realtime server | socket.io (Bun HTTP) | — | `mini-services/realtime/index.ts:1-13,57-63` |
| Auth | Custom (no next-auth despite the dependency) | — | `src/server/auth.ts` (scrypt, sessions, TOTP); `next-auth` imported nowhere in `src/` |
| Reverse proxy | Caddy (`:81`, query-based port transform) | — | `Caddyfile:1-23` |

**Dead dependencies (declared but imported nowhere in `src/` — verified by grep):** `next-auth`, `zod`, `@tanstack/react-query`, `@tanstack/react-table`, `next-intl`, `@mdxeditor/editor`, `react-markdown`, `react-syntax-highlighter`, `uuid`, `date-fns` (not found in `src/`), `sharp` (2 files matched only as a string in lock/build context — not imported in app code).

**Runtime versions:** the sandbox runs Node for Next dev/standalone and Bun 1.x for the mini-services and `db:*` scripts (`package.json:10-13` call `prisma` via bun scripts). Exact engine versions are not pinned (no `.nvmrc`, no `engines` field) — *Missing*.

---

## 3. Current Architecture

**Verified implementation (all components read in source):**

- **Frontend:** a single-page app. `src/app/page.tsx` dynamically imports `AppShell` with `ssr:false`; all routing is client state (hash + `view` in the Zustand store), not Next routes. Views live in `src/components/aim/views/*.tsx` (27 views + command palette + notification bell). There is exactly **one** Next.js page (`src/app/page.tsx`) — the API surface is under `src/app/api/**`.
- **Backend/API server:** Next.js Route Handlers. All business logic for inbound/outbound domain operations lives in these handlers plus shared server modules (`src/server/*`): `auth.ts` (crypto/sessions/rate limit), `guard.ts` (authorization chain + audit), `ai.ts` (LLM wrapper), `config.ts` (env-gated integration modes), `ingest.ts` (webhook→DB engine), `realtime.ts` (fan-out), `serialize.ts` (row→client mappers), `worker-state.ts` (in-process heartbeat).
- **Database:** SQLite file via Prisma (`DATABASE_URL`), accessed through a single global `PrismaClient` (`src/lib/db.ts`) with `log: ['query']` enabled in **all** environments.
- **Background worker:** there is **no standalone worker process**. The worker is the API route `POST/GET /api/cron/tick`; a Bun timer process (`mini-services/cron`) calls it every 60s with an `x-cron-secret` header. Concurrency = 1 tick at a time in the Next.js process; no job queue, no persistence of jobs, no claiming.
- **Queue/cache:** none. No Redis, no message queue, no cache layer anywhere (*Missing* — grep for `redis`, `bullmq`, `ioredis`, `cache` returned nothing in app code).
- **Realtime:** dedicated Bun service (`mini-services/realtime`) hosting socket.io on :3003 (browser connections through Caddy using `?XTransformPort=3003`) and a plain HTTP `/emit` endpoint on :3004 for server→service fan-out. Browser sockets are authenticated by reading the `Session` table directly from the SQLite file (readonly Bun `Database`, `mini-services/realtime/index.ts:26,39-55`). Events are fire-and-forget (dropped if service down — `src/server/realtime.ts:3-5,28-41`).
- **File/media storage:** none. AI images are stored as base64 data-URIs inside the SQLite `GeneratedImage.dataUrl` column (`prisma/schema.prisma:552`) and served back by `/api/images/[id]`. No S3/GCS/local filesystem uploads exist (*Missing*).
- **External integrations:** env-gated mode registry (`src/server/config.ts:20-51`): Instagram/Facebook (META_APP_ID/SECRET), WhatsApp (WHATSAPP_TOKEN/PHONE_ID), TikTok, X, LinkedIn, Stripe (`STRIPE_SECRET_KEY`). When env vars are absent everything runs "sandbox" (deterministic in-app behavior + a simulator endpoint).
- **AI provider:** `z-ai-web-dev-sdk` — OpenAI-compatible chat completions (`src/server/ai.ts:16-35`) and image generation (`ai.ts:70-83`), with hard timeouts (45s chat, 90s image) and a process-wide health flag surfaced at `/api/health` (`ai.ts:86-92`).
- **Authentication:** custom cookie session system (see §7). **Authorization:** 5-layer guard (§7). **Billing:** Stripe Checkout in live mode, immediate plan apply in sandbox (§11).

**How components communicate (verified paths):**

1. Browser SPA → Next API via `fetch` with `credentials:'include'` (`src/lib/aim/api.ts:23-28`); optimistic UI updates + reconcile (temp IDs, `store.ts:158-174`).
2. Next API → realtime service via `POST http://127.0.0.1:<EMIT_PORT>/emit` with shared secret (`src/server/realtime.ts:28-41`).
3. Browser → socket.io (Caddy → :3003) authenticated by session cookie; joins room `ws:<workspaceId>` on connect and on workspace switch (`mini-services/realtime/index.ts:65-90`).
4. Cron mini-service → Next API `/api/cron/tick` (shared secret header) every 60s (`mini-services/cron/index.ts:40-63`).
5. External platforms → `/api/webhooks/[platform]` (custom HMAC) and `/api/webhooks/stripe` (Stripe signature) → `ingestEvent()` (`src/server/ingest.ts:120-195`) → DB rows + realtime emit.
6. Browser → OAuth provider → `/api/integrations/oauth/[platform]/callback` → `SocialAccount` upsert (no token persisted).

---

## 4. Architecture Diagram (verified implementation only)

```mermaid
flowchart TB
    subgraph Client
        SPA["Next.js SPA (client-side)<br/>src/app/page.tsx → AppShell<br/>Zustand stores: useSaas + useAim"]
        SOC["socket.io-client<br/>src/lib/aim/realtime.ts"]
    end

    subgraph Edge
        CADDY["Caddy :81<br/>reverse proxy + XTransformPort"]
    end

    subgraph App["Next.js standalone server :3000"]
        subgraph Pages
            P1["/ (single page)"]
        end
        subgraph API["Route Handlers (59 files) src/app/api/**"]
            AUTHR["/api/auth/* (login, signup, 2fa,<br/>password, sessions, me, logout)"]
            WSR["/api/workspaces/* (CRUD, members,<br/>roles, api-keys, billing, /data snapshot)"]
            DOMR["/api/products, content, customers,<br/>conversations, comments, orders, campaigns,<br/>sequences, enrollments, inventory, media, notifications, audit, settings, profile, integrations"]
            AIR["/api/ai/* (command, generate-content,<br/>generate-image, insights, weekly-plan, tasks)"]
            APR["/api/approvals/[id]/resolve"]
            WHR["/api/webhooks/[platform]<br/>/api/webhooks/stripe<br/>/api/webhooks/simulate"]
            OAR["/api/integrations/oauth/[platform]<br/>+ /callback"]
            CRONR["/api/cron/tick (worker logic)"]
            HLR["/api/health /api/config"]
        end
        subgraph Server["src/server/*"]
            GUARD["guard.ts: 5-layer authz chain + audit"]
            AUTHP["auth.ts: scrypt, sessions, TOTP,<br/>API keys, rate limit"]
            INGEST["ingest.ts: event→DB engine"]
            AIS["ai.ts: LLM/JSON/image wrappers"]
        end
    end

    subgraph Services
        RT["Realtime mini-service (Bun)<br/>socket.io :3003, /emit :3004"]
        CRON["Cron mini-service (Bun)<br/>60s timer, health :3020"]
    end

    DB[("SQLite file db/custom.db<br/>41 tables via Prisma")]
    LLM["z-ai-web-dev-sdk<br/>chat + images"]
    EXT["External: Meta/TikTok/X/LinkedIn<br/>OAuth (authorize only), Stripe"]
    BROWSER["User browsers"]

    BROWSER --> CADDY
    CADDY --> SPA
    SPA -- fetch (session cookie) --> API
    SPA -- ?XTransformPort=3003 --> CADDY --> RT
    CRON -- POST /api/cron/tick + x-cron-secret --> CRONR
    AUTHR --> AUTHP --> DB
    WSR --> GUARD --> DB
    DOMR --> GUARD --> DB
    AIR --> GUARD
    AIR --> LLM
    AIR --> DB
    APR --> GUARD --> DB
    WHR -- valid/invalid sig --> INGEST --> DB
    WHR --> RT
    OAR -- code exchange (token discarded) --> EXT
    OAR --> DB
    CRONR --> DB
    CRONR --> RT
    API -- POST /emit + secret --> RT
    RT -- rooms ws:<workspaceId> --> SOC
    RT -- readonly sqlite --> DB
```

*Deliberately excluded from the diagram because they do not exist in code:* queue, cache, object storage, email/SMTP, per-platform publishing adapters, token refresh jobs.

---

## 5. Complete Project Structure

Tree below excludes `node_modules`, `.next`, `.git`, lock internals, and build artifacts. Sizes are line counts measured with `wc -l`.

```
/home/z/my-project
├── package.json                 # manifest (name "nextjs_tailwind_shadcn_ts" v0.2.1)
├── bun.lock                     # bun lockfile (only lockfile)
├── next.config.ts               # standalone output; ignoreBuildErrors; 3 security headers
├── tsconfig.json  eslint.config.mjs  tailwind.config.ts  postcss.config.mjs  components.json
├── Caddyfile                    # :81 gateway → :3000, or ?XTransformPort=N → localhost:N
├── .env                         # 50 bytes, contains DATABASE_URL only; ⚠ tracked in git
├── .gitignore                   # ignores .env* — but .env is force-tracked anyway (verified)
├── worklog.md                   # 35KB development log (5 stages, matches code)
├── db/custom.db                 # SQLite database (seeded demo data, 41 tables)
├── prisma/
│   ├── schema.prisma            # 41 models, single datasource (sqlite)
│   └── seed/run.ts              # full demo seeder (deletes all + reseeds; demo1234 password)
├── mini-services/
│   ├── realtime/{index.ts,package.json,bun.lock}   # socket.io + /emit
│   └── cron/{index.ts,package.json}                # 60s timer → /api/cron/tick
├── tests/                       # NOT app tests: sandbox runtime-build shell scripts
│   ├── database-runtime-build.sh  python-runtime-build.sh  python-runtime-container.sh
├── examples/websocket/{server.ts,frontend.tsx}     # scaffold example (dead code)
├── .zscripts/                   # sandbox ops scripts + service logs (dev.sh, build.sh, *.log)
├── public/{logo.svg, robots.txt}
└── src/
    ├── app/
    │   ├── layout.tsx  page.tsx  globals.css     # one page, one layout
    │   └── api/                                   # 59 route files, 28 module dirs
    │       ├── route.ts                           # "Hello, world!" scaffold
    │       ├── health/ config/ cron/tick/
    │       ├── auth/{login,signup,logout,me,2fa,password,sessions}/
    │       ├── workspaces/{[id],[id]/members,[id]/roles,[id]/api-keys,[id]/billing,[id]/data}/
    │       ├── members/[memberId]/  invitations/{[invId],accept}/  roles/[roleId]/
    │       ├── products/{,[id]}/  inventory/[id]/  orders/{,[id]}/
    │       ├── customers/[id]/  conversations/[id]/  comments/[id]/
    │       ├── content/{,[id]}/  media/{,[id]}/  images/[id]/
    │       ├── campaigns/{,[id]}/  sequences/[id]/  enrollments/
    │       ├── ai/{command,generate-content,generate-image,insights,weekly-plan,tasks/[id]}/
    │       ├── approvals/[id]/resolve/  notifications/  audit/
    │       ├── settings/{ai,profile}/  profile/
    │       ├── integrations/{[id],oauth/[platform],oauth/[platform]/callback}/
    │       └── webhooks/{[platform],stripe,simulate}/
    ├── server/                   # backend shared layer
    │   ├── auth.ts (195)  guard.ts (177)  ai.ts (92)  config.ts (61)
    │   ├── ingest.ts (195)  realtime.ts (41)  serialize.ts (360)  worker-state.ts (12)
    ├── lib/
    │   ├── db.ts (14)  utils.ts
    │   └── aim/                  # domain layer (client + shared)
    │       ├── types.ts (565)  saas-types.ts (457)  engine.ts (466)
    │       ├── data.ts (525)  workspace-data.ts (519)  saas-data.ts (167)   # mock/seed datasets
    │       ├── store.ts (930)  saas.ts (820)  api.ts (50)  realtime.ts (49)
    └── components/
        ├── ui/ (44 shadcn components)
        └── aim/
            ├── shell.tsx (477)  platform.tsx (246)  switcher.tsx (173)
            └── views/ (27 view files, 9,694 lines total; largest: inbox 583, studio 560, crm 525, ads 516)
```

**Entry points (verified):**
- **Web app:** `src/app/page.tsx` → `src/components/aim/shell.tsx` (`AppShell`).
- **API:** every `src/app/api/**/route.ts`.
- **Worker:** `src/app/api/cron/tick/route.ts` (logic) + `mini-services/cron/index.ts` (timer).
- **Realtime:** `mini-services/realtime/index.ts`.
- **Seed:** `prisma/seed/run.ts` (manual: `bun prisma/seed/run.ts`; not wired into `prisma migrate`).

**Existing documentation:** `worklog.md` only (dev narrative, no architecture docs). No README, no API docs, no ADRs (*Missing*).
---

## 6. Database Schema

**Engine:** SQLite (file `db/custom.db`, 823 KB) via Prisma 6. `prisma/schema.prisma` contains 41 models; the live database was inspected read-only and contains exactly these 41 tables with demo-scale row counts (largest: Message 56, TimelineEvent 43, AiActivity 37, AuditEvent 36).

**Migration strategy:** `package.json:10-13` defines `db:push` (`prisma db push --accept-data-loss`), `db:migrate` (`prisma migrate dev`), `db:reset`. **There is no `prisma/migrations/` directory** — the project has never used file-based migrations; the schema is pushed declaratively (verified: no migrations folder exists). For production this is unsafe (no migration history, no rollback, `--accept-data-loss` in the default script).

### 6.1 Full schema (readable summary, all 41 tables)

Identity & access:
- **User** (`schema.prisma:12-37`) — `id` PK cuid, `email` unique, `passwordHash`, `emailVerified`, `twoFactorEnabled`, `twoFactorSecret` (plain), `recoveryCodes` Json (plain codes), `verificationCode`/`verificationExpires` (plain), `resetToken`/`resetExpires` (plain), `notifyPrefs` Json, timestamps. ⚠ Sensitive fields stored unhashed: 2FA secret, recovery codes, reset token, verification code.
- **Session** (`:39-56`) — `tokenHash` unique (SHA-256 of token), `userId` FK→User cascade, `device/browser/ip/location`, `expiresAt`, `revoked`, `activeWorkspaceId`, index `[userId]`.
- **LoginEvent** (`:58-70`) — append-only auth history, FK→User cascade, index `[userId]`.

Tenancy & org:
- **Workspace** (`:74-120`) — root tenant; `ownerId` string **no FK**; has one `Subscription`, `BusinessProfile`, `AiWorkspaceConfig`; owns all domain collections. No `updatedAt`, no soft-delete.
- **Membership** (`:122-138`) — unique `[userId, workspaceId]`, `roleId` (preset id string **or** Role.id — polymorphic, no FK), `status active|suspended`, `assignedOnly`, `invitedBy` (no FK).
- **Role** (`:140-152`) — `workspaceId` FK, `permissions Json (string[])`, `preset`, `system`. Preset roles (owner/admin/…) live in code, not DB (`src/lib/aim/saas-types.ts:256-320`).
- **Invitation** (`:154-170`) — `token` unique (weak generation, see §16), `roleId` no FK, `expiresAt`, `status`.
- **AuditEvent** (`:172-190`) — `workspaceId` default `"global"` **intentionally no FK** (comment `:187`: "audit rows must survive workspace deletion"), index `[workspaceId, timestamp]`, `actorType user|ai`, `result success|denied|failure`.
- **Subscription** (`:192-203`) — `workspaceId` **@id** (1:1), `plan`, `status active|trialing|past_due`, `usage Json`, `invoices Json` (unbounded array), `paymentMethod Json`.
- **ApiKey** (`:205-220`) — `keyHash` unique, `prefix`, `scopes Json`, `createdById` no FK, `revoked`.

Workspace-scoped settings: **BusinessProfile** (`:224-239`, 1:1), **AiWorkspaceConfig** (`:241-253`, 1:1 — approval toggles: publish/bulkMessages/ads/discounts/sensitive).

Social: **SocialAccount** (`:257-281`) — per-workspace multi-account, `platform`, `handle`, `status`, `permissions Json`, `adapter` default `"mock-adapter"`, counters (`contentPublished`, `messagesCount`, `leadsCount`, `revenue`), `groupId` no FK, `isDefault`, `disabled`. ⚠ **No token storage columns.** **AccountGroup** (`:283-292`).

Catalog/orders: **Product** (`:296-323`, JSON sales knowledge: features/benefits/faqs/objections/salesArguments), **ProductVariant** (`:325-338`, `productId` no FK), **Warehouse** (`:340-349`), **InventoryRecord** (`:351-366`, `productId`/`warehouseId`/`variantId` no FKs, `available`/`reserved`/`lowStockThreshold`), **Order** (`:368-386`, `customerId` **no FK to Customer**, status enum as string incl. `refunded`), **OrderItem** (`:388-399`, FK→Order cascade; `productId`/`variantId` no FKs).

People/conversations: **Customer** (`:403-433`, `socials Json`, `leadScore`, `stage` 7-value pipeline, `purchaseHistory Json`, `assigneeId` no FK, index `[workspaceId]`), **TimelineEvent** (`:435-447`, FK→Customer; `workspaceId` column without FK — denormalized), **Conversation** (`:449-468`, FK→Customer, `accountId` no FK, `channel`, `status` 7-value, `assigneeId` no FK), **Message** (`:470-480`, FK→Conversation, `sender customer|ai|owner`), **CommentItem** (`:482-500`, no customer FK — stores `customerName` string only; `postId` string no FK; `sentiment`/`intent`/`intentScore`/`suggestedReply`).

Content/media: **ContentItem** (`:504-536`, `productId`/`accountId`/`imageId` no FKs, `status` draft|scheduled|published|archived, `scheduledAt`/`publishedAt`, `engagement Json`, assignment fields), **GeneratedImage** (`:538-557`, `dataUrl` — base64 image stored in DB), **MediaAsset** (`:559-577`, `folderId`/`productId` no FKs, metadata only — no binary), **MediaFolder** (`:579-588`).

Ads: **AdCampaign** (`:592-621`, `audience Json`, budget/spend/metrics columns, assignment fields), **AdSet** (`:623-635`, FK→Campaign), **AdCreative** (`:637-655`, FK→Campaign, `metrics Json`, `variant A|B|C`).

Automations: **FollowUpSequence** (`:659-675`, `trigger` free-text, `conditions`/`stopConditions` Json string arrays, `channel`), **FollowUpEnrollment** (`:677-691`, `sequenceId`/`customerId` no FKs, `step`, `nextActionAt`, `status waiting|completed|stopped`).

AI layer: **Approval** (`:695-711`, `type`, `status pending|approved|rejected`, `payload Json`), **AiTask** (`:713-728`, `steps Json`, `approvalId` no FK), **AiActivity** (`:730-744`), **Insight** (`:746-758`), **MetricDay** (`:760-779`, unique `[workspaceId, date]`), **Notification** (`:781-794`, no recipient — workspace-wide), **WeeklyPlan** (`:796-807`, `days Json`).

### 6.2 Tenant ownership

Every domain table carries `workspaceId` and `@@index([workspaceId])`, with `onDelete: Cascade` from Workspace (whole-tenant delete in one cascade). Exceptions/nuances:
- `AuditEvent.workspaceId` has no FK by design (`:187`).
- `TimelineEvent` carries `workspaceId` **and** `customerId` FK — dual ownership, potential for inconsistent pairs (no composite unique/index on `[workspaceId, customerId]`).
- `Message`, `OrderItem`, `AdSet`, `AdCreative`, `TimelineEvent` are scoped transitively (no own `workspaceId` except TimelineEvent) — correct, but queries must join through parents; worker code does this correctly via `enr.workspaceId` etc.
- `AiActivity`, `Insight`, `Notification`, `MetricDay`, `WeeklyPlan` — workspace-scoped ✓.

### 6.3 Missing indexes (impact noted)

- `ContentItem`: worker queries `status='scheduled' AND scheduledAt<=now` (`cron/tick/route.ts:44-47`) — **no index on `[workspaceId, status, scheduledAt]`** → full table scan per tick.
- `FollowUpEnrollment`: worker queries `status='waiting' AND nextActionAt<=now` (`:95-98`) and trigger-enrollment lookups (`:203,219`) — **no index on `[status, nextActionAt]`**.
- `Message`: stop-condition checks query `conversationId IN (…) AND sender AND time>=since` (`:130-132`) — no index beyond `[conversationId]`; `time` unindexed.
- `Customer.phone` / `socials` handle lookup: `findOrCreateCustomer` (`src/server/ingest.ts:65-97`) loads **all** customers of the workspace and scans the `socials` JSON in JavaScript — no index possible on JSON; O(N) per inbound event.
- `Session.expiresAt` (expiry sweeps don't exist, but the realtime service filters by `tokenHash` unique — fine).
- `AuditEvent` `[workspaceId, timestamp]` exists ✓; `MetricDay` unique `[workspaceId, date]` ✓; `Membership` unique `[userId, workspaceId]` ✓.

### 6.4 Missing foreign keys (columns referencing other tables with no FK constraint)

`Workspace.ownerId→User`; `Membership.roleId→Role` (polymorphic preset/custom); `Membership.invitedBy→User`; `Invitation.roleId→Role`; `ApiKey.createdById→User`; `SocialAccount.groupId→AccountGroup`; `ProductVariant.productId→Product`; `InventoryRecord.productId/variantId/warehouseId`; `Order.customerId→Customer`; `OrderItem.productId/variantId`; `Conversation.accountId→SocialAccount`; `ContentItem.productId/accountId/imageId`; `GeneratedImage.productId`; `MediaAsset.folderId/productId`; `AdCreative.imageId`; `FollowUpEnrollment.sequenceId/customerId`; `AiTask.approvalId→Approval`. Consequence: orphan rows are possible on manual edits/bugs; referential cleanup relies solely on cascade from Workspace.

### 6.5 Data-integrity observations (static)

- `Order.customerId` has no FK and orders are created from customer IDs validated at write time (`src/app/api/orders/route.ts:14`) — deletion of a Customer cascades Conversations/Timeline but **orphans Orders** (no `onDelete` on customer; Customer FK only exists from Conversation/Timeline).
- `Product.inventory` (denormalized counter) and `InventoryRecord.available` are decremented independently and non-transactionally on order creation (`orders/route.ts:52-66`) — divergence is possible under concurrency; `product.inventory` can go negative (no floor on the decrement).
- `Subscription.invoices` / `usage` as Json arrays — unbounded growth, no relational integrity, appended via read-modify-write (lost-update risk under concurrency: `webhooks/stripe/route.ts:37-43`, `workspaces/[id]/billing/route.ts:60-62`).
- Duplicate-record risk: `findOrCreateCustomer` dedupes by `(platform, handle)` inside `socials` Json or by phone — two concurrent webhook events for the same new customer create **duplicate customers** (no unique constraint; check-then-insert race).
- Soft-delete fields: none anywhere (*Missing* — no `deletedAt` in the schema).

### 6.6 Migration history

None on disk (`prisma/migrations/` absent). Strategy is `db push` + a destructive reseed script (`prisma/seed/run.ts:218-235` deletes every table's rows). ⚠ Any production rollout must introduce baseline migration + history before schema changes.

---

## 7. Authentication and Authorization

### 7.1 Authentication (all verified in `src/server/auth.ts` and route handlers)

- **Registration** — `POST /api/auth/signup` (`src/app/api/auth/signup/route.ts:9-51`): validation (name ≥2, email regex, password ≥8), IP rate limit 6/min (`:20`), scrypt hash, 6-digit verification code **returned in the HTTP response** (`devVerificationCode`, `:45`) because no SMTP exists; session created immediately (30 days).
- **Login** — `POST /api/auth/login` (`src/app/api/auth/login/route.ts:8-32`): IP rate limit 12/min, `verifyPassword` scrypt + `timingSafeEqual` (`auth.ts:12-22`), distinct error strings "No account found…" vs "Incorrect password…" (`:25`) → **email enumeration** (finding S-14). 2FA branch returns an HMAC-signed pending token, 5-min TTL (`auth.ts:177-195`) with **hardcoded fallback secret `'sellora-hmac-v1'`** (`:179`) (finding S-3).
- **Logout** — `POST /api/auth/logout` (`logout/route.ts:6-22`): revoke current or all sessions + clear cookie.
- **Password hashing** — scrypt N=16384 default via `scryptSync(password, salt, 64)`, salt 16B random, format `scrypt$salt$hash` (`auth.ts:6-10`); verification constant-time (`:12-22`). Verified production-grade (though scrypt cost parameters are the Node defaults, not tuned/documented).
- **Password reset** — `POST /api/auth/password` actions `request_reset`/`reset` (`password/route.ts:34-61`): token is 16B random hex **stored in plaintext** on the User row, 1-hour expiry, single-use, all sessions revoked on reset (`:57-58`); the token is **returned in the response** (`devResetToken`, `:47`) — fine for sandbox, unacceptable for production (finding S-5). `request_reset` does not leak account existence (`:46-47`) ✓.
- **Password change** — `password/route.ts:20-32`: verifies current password, sets new hash. ⚠ The doc comment claims "(revokes other sessions)" (`:12`) but **no session revocation is implemented** — unverified/false claim (finding S-6).
- **Email verification** — `POST /api/profile` (`src/app/api/profile/route.ts:32-45`): 6-digit code compare + expiry; code delivered only via signup response (no email transport anywhere — *Missing*).
- **Session management** — opaque 32-byte random token (`auth.ts:28-30`), stored as SHA-256 hash (`:32-34`), DB row with device/browser/IP, expiry 1 day (or 30 with "remember"), `revoked` flag, last-active throttled touch (`getSessionUser`, `:130-154`). Cookie: `httpOnly, sameSite=lax, secure:false` (`login/route.ts:52-55`) — ⚠ `secure:false` hardcoded (finding S-2). Sessions are listed/revocable by the user (`auth/sessions/route.ts:8-41`). **No cleanup job for expired sessions** (*Missing*).
- **JWT** — not used (no JWT anywhere) — verified.
- **OAuth login** — not present (platform OAuth is for account connection only, not identity) — verified.
- **2FA** — real RFC-6238 TOTP implemented from scratch (`auth.ts:40-90`), ±1 step drift, base32 secret, otpauth URI, 6 recovery codes **stored plaintext** (`2fa/route.ts:32-43`) and consumed on use; setup begin/confirm/disable (disable requires password, `:67-72`). Recovery-code compare is not constant-time (minor).
- **API keys** — `sk_live_` + 24 hex chars, shown once, SHA-256 hash stored, prefix kept for display, scopes array, revocable, lastUsedAt tracking (`workspaces/[id]/api-keys/route.ts:13-25`, `auth.ts:159-167`). Key generation uses `newSessionToken().slice(0,24)` — crypto-random ✓.
- **Account recovery** — password reset flow above; no recovery via support flow — n/a.

### 7.2 Authorization

The single choke point is `guard()` in `src/server/guard.ts:39-90`:
1. API-key principal (Bearer `sk_live_…`) → scopes act as permissions, bound to its workspace (`:41-58`).
2. Session authentication (`:61-62`).
3. Workspace membership (explicit `workspaceId` param or the user's first membership) (`:65-71`) — this is how every route picks the tenant.
4. Role resolution — preset roles in code + custom roles in DB (`resolveRoleFor`, `:14-23`).
5. Permission check against a 47-permission catalog (`saas-types.ts:118-212`) with audit-denied writes (`:92-98`).

Resource-level authorization pattern (verified across routes): load row → derive `workspaceId` → `guard(req, perm, existing.workspaceId)` (e.g. `customers/[id]/route.ts:11-17`, `conversations/[id]/route.ts:12-15`, `products/[id]/route.ts:11-13`). This prevents cross-tenant access by ID for guarded routes. **`/api/images/[id]` is the only data-bearing route with no auth at all** (see S-1).

**Assigned-only scoping** (`member.assignedOnly`): applied **only** in the hydration endpoint `/api/workspaces/[id]/data` for content/customers/conversations/campaigns (`workspaces/[id]/data/route.ts:35-43,22`) — NOT enforced on mutations (a restricted member can PATCH any customer/conversation if they hold the permission and know the ID) and NOT applied to comments/orders/sequences/media in the snapshot (gap, §8).

**Backend enforcement is real:** every mutating route read during this audit calls `guard()` before writes (59 route files reviewed; the exceptions are the public/blocked ones listed in §10). The AI is forced through the caller's permissions server-side (`ai/command/route.ts:68-76`) and approval execution is guarded (`approvals/[id]/resolve/route.ts:18-19`).

**Privilege-escalation path (confirmed by reading, finding S-9):** `PATCH /api/members/[memberId]` requires `members.update` and validates the new role exists — but has **no hierarchy rule**. The preset `owner` role resolves like any other (`resolveRoleFor`), and the only immutability check is "target is currently owner" (`members/[memberId]/route.ts:16`). An **admin** (who has `members.update`) can change **their own** membership to `roleId:'owner'` and gain `workspace.delete`, `billing.manage`, etc. The client mirrors a guard (`saas.ts:542-543`) but the server does not.

---

## 8. Multi-Tenancy Assessment

**Does it exist? Yes** — one deployment, many `Workspace`s, per-workspace data, roles, billing, AI config, social accounts, and a workspace switcher (`src/components/aim/switcher.tsx`). Ownership model: `User` —(Membership, unique pair)— `Workspace`; every domain row belongs to exactly one workspace via `workspaceId`.

Per-entity representation (all verified in schema + routes):

| Entity | Ownership | Enforcement |
|---|---|---|
| Users | global (no tenant) | personal routes (`/api/profile`, `/api/auth/*`) scoped to session user |
| Workspaces | self | `guard('workspace.update'/'workspace.delete', id)` + owner-only delete (`workspaces/[id]/route.ts:24-28`) |
| Members/Roles/Invitations/API keys | `workspaceId` | guarded routes; role in-use check on delete (`roles/[roleId]/route.ts:29-30`) |
| Customers/Conversations/Comments/Orders/Products/Inventory/Content/Media/Campaigns/Sequences/Enrollments/Approvals/Tasks/Activities/Insights/Metrics/Notifications/Media/WeeklyPlans | `workspaceId` column + cascade | guarded routes load-by-id → scope check |
| OAuth credentials | per SocialAccount row | n/a (tokens not stored — §14) |
| Uploaded files | none exist | — |
| Background jobs | none (time-based queries) | worker queries all workspaces; writes scoped via row's `workspaceId` |
| Analytics | `MetricDay` per workspace | rollup loops per workspace (`cron/tick/route.ts:239-283`) |
| Billing | `Subscription.workspaceId @id` | guarded `billing.manage` |
| Audit | `workspaceId` (default "global" for auth events) | `audit.view` read scoped (`audit/route.ts:10-14`) |

**Isolation by layer:**
- **API routes** ✓ (guard chain, §7.2) — exceptions: `/api/images/[id]` (no auth), `/api/health` (public by design), `/api/route.ts` (Hello world), `/api/webhooks/*` (signature-based, see §12).
- **Database queries** ✓ mostly; the hydration endpoint applies assigned-only filters only to 4 collections (`data/route.ts:35-43`).
- **Realtime** ✓ sockets join `ws:<workspaceId>` rooms only after a membership check against the session (`mini-services/realtime/index.ts:65-90`); emit endpoint is secret-gated but broadcasts **without verifying the event belongs to that workspace** — trust is the shared secret (internal-only by design).
- **Background workers** ✓ writes carry `workspaceId` from the row being processed.
- **Webhooks** ⚠ tenant = `body.workspaceId` (caller-supplied) — verified `webhooks/[platform]/route.ts:58-61`. There is **no account→workspace mapping** (a Meta webhook delivers an account ID, not a Sellora workspace). This is the single biggest cross-tenant path: in sandbox mode (no `WEBHOOK_SECRET`), anyone with a workspace ID (opaque but present in URLs/DB dumps) can inject customers/messages/comments into it. In live mode the shared HMAC gates it, but the same signature authorizes writes to **every** workspace.
- **AI tools** ✓ AI commands execute in the guarded workspace context; products passed to prompts are workspace-scoped (`ai/command/route.ts:45-46`).
- **Cache keys / search** — no cache, no search; n/a.
- **Files** — no uploads; generated images are workspace rows but served unauthenticated (S-1).

**Cross-tenant paths found (confirmed):**
1. Webhook `workspaceId` from body (above).
2. `POST /api/notifications {action:'read', id}` updates the row **before** checking `workspaceId` (`notifications/route.ts:17-19`) — a member of workspace A can mark-as-read a notification of workspace B (the update is applied, then 404 returned). Finding S-10.
3. `/api/images/[id]` — no auth; any ID is fetchable cross-tenant/unauthenticated. S-1.
4. Assigned-only gaps: mutations ignore `assignedOnly`; snapshot leaks comments/orders/media/images/enrollments to restricted members (they are workspace-filtered only). Not cross-tenant, but role-based information exposure within a tenant.
5. Audit events with `workspaceId:'global'` (auth events) are returned only via `/api/auth/me`'s per-workspace `audit.view` loop (`auth/me/route.ts:61-64`) — global rows are not exposed cross-workspace ✓.

**Changes required to harden multi-tenancy (input to the target design, §22):** derive webhook tenants from platform account IDs; FK+service-layer `workspaceId` predicates on every query (or Postgres RLS); enforce `assignedOnly` server-side on mutations; fix the notifications write-order bug; authenticate `/api/images/[id]`.

---

## 9. Complete Feature Inventory

Status legend: **Real** = server-backed, durable, permission-gated; **Partial** = real rows but outward effect simulated; **Simulated** = demo-only; **Missing** = not implemented.

### 9.1 AI Employee
- **AI Command Center** — view `agent.tsx` (268 lines) + command palette; `POST /api/ai/command` (`ai/command/route.ts`) — **Real** (LLM classification + deterministic fallback, permission gate `:68-76`, approval gate `:78-97`, durable task/approval/activity rows, client mirrors `store.ts:794-854`).
- **AI activity tracking** — `AiActivity` table + `audit.view`-gated audit log — **Real**.
- **AI decision-making** — intent parsing (`engine.ts:65-204`) + LLM JSON plans — **Partial** (plans are advisory; steps are progressed manually by the client via `/api/ai/tasks/[id]` — **no autonomous step executor**).
- **AI tool execution** — **Missing** (no function-calling/tool loop; "tools" are hardcoded intents; the only side-effect path is approval resolution).
- **Autonomous actions** — worker-driven: scheduled publishing, follow-up sending, trigger enrollment, metric rollup (cron tick) — **Real** (in-app), **Simulated** (outward platform effects).
- **Human approval** — `Approval` table + Approval Center view + `resolve` endpoint — **Real** for content/ads (content rows and campaign status actually change, `approvals/[id]/resolve/route.ts:43-88`); **Simulated** for bulk_message and discount (log-only, `:89-93`).
- **AI context/memory** — each request rebuilds context from workspace snapshot (products, profile); **no conversation memory, no RAG/vector store** (*Missing* — grep found none).
- **Model selection** — **Missing** (single SDK default; `creativity` config value is stored but never sent to the model).
- **Usage & cost tracking** — **Missing** (`Subscription.usage` exists but is never incremented; no token accounting; `llm()` discards usage fields, `ai.ts:25-29`).

### 9.2 CRM & Sales
- **Customers / Contacts** — Customer CRUD (`PATCH /api/customers/[id]`), directory in `/api/auth/me` — **Real** (no DELETE endpoint for customers — *Missing*; permission `customers.delete` defined but unused).
- **Leads pipeline** — 7 stages (`PIPELINE`, `customers/[id]/route.ts:6`), stage moves = `leads.update` with timeline events — **Real**. Leads view = `crm.tsx` (525 lines incl. Customers/Orders).
- **Conversations** — per channel, status (7 values), assignment, read state — **Real** (rows/assignment); message **delivery to platforms** — **Simulated**.
- **Follow-up sequences** — builder view `followups.tsx`, sequence CRUD (`PATCH /api/sequences/[id]`), manual enrollment (`POST /api/enrollments`), worker advancement with stop conditions (purchase/reply/refund/maxFollowUps) — **Real** logic, delivery **Simulated** (message rows only).
- **Abandoned checkout trigger** — worker enrolls draft orders older than delay (`cron/tick/route.ts:215-229`) — **Real**.
- **No-reply trigger** — worker enrolls idle conversations whose last message is from the customer (`:187-213`) — **Real**.
- **Purchase detection** — `stopWhenPurchased` checks orders after enrollment (`:120-127`) — **Real** (in-app orders only; no payment-gateway purchase events).
- **Refund detection** — order status `refunded` check (`:141-148`) — **Real** (status is set manually; no gateway refund events).
- **Sales activities timeline** — `TimelineEvent` (10 kinds used: commented, messaged, lead, order, followup, delivery, lead_added, …) — **Real**.
- **Customer 360** — profile + timeline + conversations + orders + purchase history in `crm.tsx` — **Real**.

### 9.3 Marketing & Social Media
- **Content creation** — 14 formats declared (`CONTENT_FORMATS`, `types.ts`), 10-step studio flow (`studio.tsx`, 560 lines), AI copywriting (`/api/ai/generate-content`, LLM + fallback) — **Real**.
- **Scheduled posts** — `scheduledAt` + status, worker publishes due posts (`publishDueContent`) — **Real** scheduling, **Simulated** publishing (status flip only; no Meta/TikTok API call anywhere — grep verified no platform publish call exists).
- **Comments** — `CommentItem` rows via webhook ingest or simulator; classification (sentiment/intent/score/suggested reply) — deterministic keyword classifier (`ingest.ts:31-54`), not LLM — **Real** (in-app). **Reply-to-platform** — **Missing**.
- **Sentiment & intent classification** — as above; Arabic + English keyword lists — **Partial** (rule-based, not AI).
- **Content calendar** — `calendar.tsx` (464 lines), month/week/day/list views, drag-reschedule via `content PATCH` — **Real**.
- **Campaign management** — AdCampaign/AdSet/AdCreative CRUD with `pending_approval` status, approval → activation — **Real** rows; **no ad platform API** (*Missing*).
- **Analytics** — `MetricDay` rollup + `analytics.tsx` view + insights endpoint — **Real** (derived from app data only; no platform insights APIs).
- **AI Content Planner** — weekly plan generation (`/api/ai/weekly-plan`, LLM + engine fallback) + Regenerate/Edit/Approve/Schedule-all UI — **Partial** (plan rows stored; "Schedule all" creates content rows client-side).

### 9.4 Media
- **Image Studio** — `/api/ai/generate-image` (LLM prompt enrichment + real image generation, first variant rendered, rest spec-only) — **Real** generation via SDK; storage in DB as base64 (S-12).
- **Media Library** — `MediaAsset`/`MediaFolder` metadata + `media.tsx`; **no file upload/binary storage** — **Partial**.

### 9.5 Integrations (deep dive in §14)
- **Instagram / Facebook** — OAuth authorize + callback implemented (tokens discarded); sandbox connect toggle — **Partial**.
- **WhatsApp** — env-gated mode flag; no send/receive to Cloud API; OAuth authorize URL defined but callback has **no token exchange** for whatsapp — **Simulated**.
- **TikTok / X / LinkedIn** — authorize URL builders only (`oauth/[platform]/route.ts:11-18`); no callback exchange (`TOKEN_ENDPOINTS` covers only instagram/facebook, callback `:10-29`) — **Simulated**.
- **Stripe** — Checkout Session + one webhook handler — **Partial** (§11).

### 9.6 Realtime & Notifications
- **Socket.IO** — dedicated service, cookie-authenticated, room per workspace, 10 event types declared (`src/server/realtime.ts:7-18`); 8 actually emitted (grep: `notification:new`, `inbox:message`, `comments:new`, `content:published`, `leads:new`, `approvals:resolved`, `followup:executed`, `worker:tick`; `content:scheduled` and `orders:new` are declared but never emitted) — **Real**.
- **Notification creation/delivery** — DB rows + realtime + bell UI; read/unread via `/api/notifications` — **Real** (with the S-10 cross-tenant write bug).
- **Email/push delivery** — **Missing** (no SMTP/push anywhere).

### 9.7 Workspace/SaaS
- **Workspace switcher + 10 settings tabs** — `workspace-settings.tsx` (470 lines), `settings.tsx`, `team.tsx`, `roles.tsx`, `account.tsx` — **Real**.
- **Team, roles, permissions, invitations** — full server implementation — **Real** (weak tokens S-8; escalation S-9).
- **Audit log** — server-written trail, `audit.view`-gated — **Real**.
- **Billing UI** — plans, invoices, usage display (`workspace-settings.tsx`/billing) — **Real** display, **Partial** lifecycle (§11).
- **Onboarding** — `onboarding.tsx` → `POST /api/workspaces` atomic-ish creation (workspace+membership+subscription+profile+aiConfig+products+invites in one handler, no transaction — `workspaces/route.ts:46-95`) — **Real** (partial failure leaves partial workspace).

### 9.8 Known gaps across the inventory
No customer-facing storefront; no email channel; no exports (`analytics.export` permission unused — verified); no webhook retry/DLQ; no localization runtime (next-intl dead dep); `worklog.md` claims "every external integration flips from sandbox to live purely by adding credentials" — **unverified claim**: it is true for OAuth *connection* (Instagram/Facebook) and Stripe *checkout*, but false for content publishing, message sending, comment replies, and TikTok/X/LinkedIn/WhatsApp exchange.
---

## 10. API Endpoint Inventory

59 route files verified. All JSON in/out; auth = session cookie unless noted; "guard permission" = required permission enforced server-side; scope = tenant of the mutation. No route uses zod/schemas — validation is ad-hoc string/number coercion via `readJson`/`str`/`num`/`bool` (`guard.ts:153-163`). Response shapes are consistent-ish: success payloads are domain-shaped objects; errors are `{ error: string, code?, permission? }` with proper status codes (verified in `guard.ts:8-10`). **No rate limiting** on routes other than auth + webhooks (in-memory). No idempotency keys anywhere.

### Auth & account
| Method/Route | Purpose | Auth | Validation notes |
|---|---|---|---|
| POST `/api/auth/signup` | register + session + dev verification code | public; 6/min/IP | name/email/password checks |
| POST `/api/auth/login` | login; returns `needs2FA` or sets cookie | public; 12/min/IP | — |
| POST `/api/auth/2fa` | confirm_login / begin / confirm / disable | mixed (pending HMAC token or session) | — |
| POST `/api/auth/password` | change / request_reset / reset | session / public / public | min length 8 |
| GET `/api/auth/me` | full client hydration (org graph) | session | role-filtered invitations/apiKeys/audit |
| GET·POST `/api/auth/sessions` | list/revoke sessions + login history | session | revoke scoped to own sessions ✓ |
| POST `/api/auth/logout` | logout (allDevices opt) | session | — |
| PATCH `/api/profile` | update own profile | session | strict field allowlist |
| POST `/api/profile` | verify email code | session | — |
| GET `/api/config` | integration modes, worker/realtime health | session | — |
| GET `/api/health` | liveness probe (public) | public | DB ping, 503 when degraded |

### Workspaces & org
| Method/Route | Purpose | Guard | Notes |
|---|---|---|---|
| GET `/api/workspaces` | list my workspaces | `workspace.view` | — |
| POST `/api/workspaces` | create ws + onboarding payload | session (any user) | invites get fixed `sales_agent` role (`workspaces/route.ts:92`); non-transactional |
| PATCH `/api/workspaces/[id]` | update settings | `workspace.update` + membership in ws | field allowlist |
| DELETE `/api/workspaces/[id]` | delete ws | `workspace.delete` **and owner check** | cascades everything |
| POST `/api/workspaces/[id]/members` | invite | `members.invite` | **returns invitation token in response** (`:42`) |
| PATCH·DELETE `/api/members/[memberId]` | role/status/assignedOnly; remove | `members.update` / `members.remove` | ⚠ escalation path S-9 |
| POST `/api/workspaces/[id]/roles` | create custom role | `roles.create` | arbitrary permission strings accepted (no allowlist check) |
| PATCH·DELETE `/api/roles/[roleId]` | edit/delete custom role | `roles.update` / `roles.delete` | in-use delete blocked ✓ |
| POST `/api/invitations/[invId]` | revoke / resend | `members.invite` | — |
| POST `/api/invitations/accept` | public: join via token, create account | public (token) | revokes other session on identity switch ✓ |
| POST `/api/workspaces/[id]/api-keys` | create/revoke keys | `api_keys.create` / `api_keys.revoke` | secret shown once ✓ |
| POST `/api/workspaces/[id]/billing` | change plan | `billing.manage` | sandbox: instant apply; live: Stripe checkout URL |
| GET `/api/workspaces/[id]/data` | full workspace snapshot | `workspace.view` | ⚠ unbounded payload (P-1); assigned-only on 4 collections |

### Domain modules (all guarded, all scoped to active/explicit workspace)
| Route | Permissions | Notes |
|---|---|---|
| POST `/api/products` · PATCH `/api/products/[id]` | `products.create` / `products.update` | server-side defaults; no DELETE route (permission defined but unused) |
| POST `/api/orders` | `orders.create` | server-computed pricing from catalog ✓; status client-supplied; inventory reservation non-transactional; can oversell |
| PATCH `/api/orders/[id]` | `orders.update` / `orders.cancel` | 9 statuses validated; no metric reversal on cancel/refund |
| PATCH `/api/customers/[id]` | `customers.update` or `leads.update` for stage moves | stage allowlist ✓ |
| POST·PATCH `/api/conversations/[id]` | `conversations.reply` / `.view` (read) / `.assign` | ⚠ client-supplied `from` accepts `'ai'`/`'customer'` → sender spoofing (S-15) |
| PATCH `/api/comments/[id]` | `conversations.reply` | status allowlist ✓ |
| POST `/api/content` (batch ≤20) · PATCH·DELETE `/api/content/[id]` | `content.create` / `.update` / `.publish` (on publish) / `.delete` | `status` string unvalidated beyond publish-detection |
| PATCH `/api/campaigns/[id]` · POST `/api/campaigns` | `ads.create`; dynamic: budget→`ads.budget`, launch→`ads.publish`, else `ads.update` | good sensitive-op mapping ✓ |
| PATCH `/api/sequences/[id]` · POST `/api/enrollments` | `automations.manage` | — |
| PATCH `/api/inventory/[id]` | `inventory.update` | low-stock notifications ✓ |
| POST `/api/media` · PATCH·DELETE `/api/media/[id]` | `content.create` / `content.update` | metadata only |
| PATCH `/api/settings/ai` | `ai.configure` | autonomy allowlist ✓ |
| PATCH `/api/settings/profile` | `workspace.update` | business profile |
| GET `/api/audit` | `audit.view` | take 300 |
| POST `/api/notifications` | `workspace.view` | ⚠ S-10 cross-tenant write |
| PATCH `/api/integrations/[id]` | action-mapped (`integrations.connect/.view/.disconnect`) | sandbox connect = status flip |
| GET `/api/integrations/oauth/[platform]` | `integrations.connect` | returns authorize URL (live) or sandbox notice |
| GET `/api/integrations/oauth/[platform]/callback` | OAuth state (HMAC) | ⚠ reflected HTML injection (S-7); tokens discarded |
| POST `/api/ai/command` | `ai.execute` + intent-mapped permission | permission refusal path ✓ |
| POST `/api/ai/generate-content` | `content.create` | LLM + fallback |
| POST `/api/ai/generate-image` | `content.create` | real generation (first variant) |
| POST `/api/ai/insights` | `analytics.view` | deletes insights created <60s ago then inserts (replace window) |
| POST `/api/ai/weekly-plan` | `content.create` | stores WeeklyPlan draft |
| POST `/api/ai/tasks/[id]` | `ai.execute` | advance/complete — client-driven progress |
| POST `/api/approvals/[id]/resolve` | `ai.execute` | executes approved actions (content/ads real; bulk/discount no-op) |
| GET `/api/images/[id]` | **none** | serves base64 image (S-1) |

### Public/machine
| Route | Auth | Notes |
|---|---|---|
| GET·POST `/api/webhooks/[platform]` | Meta-style GET verify token; POST HMAC `x-sellora-signature` (skipped in sandbox) | rate limit 20/min (sandbox) / 600/min (live) per IP |
| POST `/api/webhooks/stripe` | Stripe signature | only when `STRIPE_WEBHOOK_SECRET` set |
| POST `/api/webhooks/simulate` | session + `conversations.view` or `comments.view` | demo driver writing real rows |
| POST·GET `/api/cron/tick` | `x-cron-secret` **if set — otherwise open** | GET executes the worker too |
| GET `/api/route.ts` (`/api`) | none | "Hello, world!" scaffold — undocumented endpoint |

**Identified issues (module-level):** no OpenAPI/Swagger docs; inconsistent ID formats (cuid, `p-xxx`, counter `uid()`, `enr-` random); `from` spoofing (S-15); mutation endpoints accept loose types (numbers arrive as strings → `num()` coercion with silent fallbacks, e.g. `orders` price math tolerates garbage); unsafe mutations without transactions (orders, workspace create, invoices); endpoints exposing internals: `/api/config` (reveals which env secrets are configured, worker state), `/api/health` (integration/live flags public).

---

## 11. Background Worker and Automation Audit

**Topology:** timer process (`mini-services/cron/index.ts`) → `POST /api/cron/tick` every 60s (`TICK_MS`, `:7,62-63`) with `x-cron-secret` if configured. **All logic is in the API route** (`cron/tick/route.ts`), executed inside the Next.js server process. `GET` triggers the same work (`:37-39`). If `CRON_SECRET` is unset the endpoint is **open** (`:18-22` — sandbox mode).

**Job selection & processing:** four phases per tick, each `take: 50` cap:
1. `publishDueContent` (`:43-70`) — `ContentItem` where `status='scheduled' AND scheduledAt<=now` → set `published`, `publishedAt`, zeroed engagement, increment account counter, AI activity, notification, realtime emits. **No platform API call** (simulated delivery).
2. `processFollowUps` (`:94-183`) — `FollowUpEnrollment` where `status='waiting' AND nextActionAt<=now` (≤50). For each: load sequence+customer; stop if inactive/customer won/lost; exit at `maxFollowUps`; stop conditions (purchase after enrollment — orders `date>=enr.createdAt`; reply after enrollment — any customer message after enrollment across the customer's conversations; refund after enrollment); else render template (`{name}/{product}/{offer}/{collection}`; `{offer}` is hardcoded "the 15% launch offer", `:90`) and insert an AI message into the sequence-channel conversation, timeline, activity, notification, realtime; advance step, schedule next action.
3. `enrollTriggers` (`:187-233`) — for each active sequence: no-reply triggers scan conversations whose last message is from the customer and older than `delayHours` (duplicates prevented by existence check for `waiting|completed` enrollments); checkout triggers enroll draft orders older than delay. ⚠ N+1 pattern: per-conversation existence query.
4. `rollupMetrics` (`:239-283`) — per workspace: orders today, messages today (via conversation-ID IN list), comments today, lead events today, follower/ad-spend aggregates, reach/engagement from today's published content → `metricDay.upsert`.

**Claiming/locking/duplicate prevention — Missing.** There is no job claim, no lock, no unique-execution guard. Correctness relies on the comment's claim "Every step is idempotent, so overlapping ticks cannot double-send" (`:14`). That claim is **false under concurrency** (unverified-by-design): two overlapping ticks (timer interval 60s, fetch timeout 120s — overlap is explicitly possible, `mini-services/cron/index.ts:7,46`) can both read the same due rows and both execute, causing double notifications/activities and double `contentPublished` increments, and — worst case — double follow-up messages to the same customer. Single-process deployment masks this in practice; it breaks the moment the app scales to 2+ instances or a tick overruns.

**Retry/failure handling — Missing.** No retries, no dead-letter, no job table. A crash mid-tick loses nothing durable (rows are written as it goes) but leaves enrollments half-advanced only if the process dies between message insert and enrollment update (next tick re-sends the same step → duplicate message risk). Permanently failed jobs simply retry every minute forever via the `waiting` state (a poison enrollment with a broken sequence is re-processed each tick; no attempt counter).

**Timezone handling:** `rollupMetrics` computes `dayStart` from **server-local** midnight (`new Date(now.getFullYear(),…)`, `:243-244`) but the metric key uses **UTC** date (`dayKey` → `toISOString().slice(0,10)`, `:237`) — on any server not in UTC, the "today" window and the bucket key disagree (off-by-hours or a day). `enrollTriggers` and `nextActionAt` arithmetic is pure UTC ms (fine). Workspace/user timezones (Asia/Dubai default) are stored but not used by the worker.

**Scheduled posts and stop conditions:** logic verified correct per §11.2 above; `stopWhenReplied` explicitly treats "no response"-style stop entries as non-stop (`:75`). Trigger matching is substring matching on human-readable trigger strings (`:192` — `t.includes("doesn't purchase") || t.includes('no_reply') || …`) — fragile coupling between UI wording and worker behavior.

**Cancellation:** sequences can be deactivated (`PATCH /api/sequences/[id]`), which stops future steps (checked per enrollment); individual enrollments cannot be cancelled via API (*Missing*).

**Worker crashes/consistency:** heartbeat is in-process memory only (`worker-state.ts` — lost on restart); `markWorkerTick` is called after all phases (`:32`), so a hung phase means no heartbeat update. The health endpoint reports `lastTick` staleness only to authenticated users (`/api/config`).

**Concurrency:** Next handles requests concurrently; nothing prevents two `tick` executions racing (above). No per-phase parallelism; rollup is serial per workspace → slow with many workspaces (unbounded loop over all workspaces every minute, P-4).

---

## 12. Webhook Architecture

### 12.1 Inbound platform webhooks — `src/app/api/webhooks/[platform]/route.ts`
- **Routes:** `GET/POST /api/webhooks/[platform]` for any platform string (no platform allowlist on POST; `platform` from URL is only a default for the event's `platform` field, `:71`).
- **Verification:** custom HMAC-SHA256 of the raw body in header `x-sellora-signature`, constant-time compare (`safeEqual`, `:17-21,44-51`). ⚠ **This is not any platform's native scheme** — Meta sends `X-Hub-Signature-256` (app-secret HMAC over raw body with `sha256=` prefix), WhatsApp/TikTok/X/LinkedIn differ again. As written, live platform events **cannot** pass verification unless a gateway re-signs with the shared `WEBHOOK_SECRET`. Verified: no `X-Hub-Signature` handling exists.
- **Sandbox mode:** when `WEBHOOK_SECRET` is unset, unsigned events are accepted and flagged `sandbox:true` in the response, with a tighter rate limit (20/min/IP vs 600, `:39-40`) — documented in-file; still a production hazard if deployed without the secret.
- **Event validation:** only 3 kinds (`message.received`, `comment.created`, `lead.created`, `:15,57`); requires `workspaceId` (must exist — checked at `:60-61`), `customer.name`, `text`. Payload schema is otherwise unvalidated (any JSON accepted within these rules).
- **Tenant/account resolution:** ⚠ `workspaceId` comes from the **body** (`:58`). No mapping from platform account → workspace exists anywhere.
- **Idempotency/replay:** none. No event ID, no dedupe, no timestamp tolerance — duplicate deliveries create duplicate customers/messages/comments (plus duplicate notifications and lead-score bumps). Finding S-11.
- **Database effects:** `ingestEvent` (`src/server/ingest.ts:120-195`) — find-or-create customer (handle→all-workspace-customers scan; phone lookup; else create), conversation upsert per channel, message insert, unread increment, customer lead-score bump, timeline event, notification, realtime fan-out. Comment branch: product context from `postId` (no workspace check on that `postId` — a wrong tenant could theoretically reference another workspace's post ID for product context only; low impact).
- **Retry behavior:** 500 on ingest failure (`:82-85`); the caller (platform) would retry → duplicates (no idempotency). GET challenge echoes `hub.challenge` only when `hub.verify_token` matches `WEBHOOK_VERIFY_TOKEN` (default `'sellora-verify'`, `config.ts:55`) — constant-time compare ✓.

### 12.2 Stripe — `src/app/api/webhooks/stripe/route.ts`
- **Verification:** standard Stripe `t=…,v1=…` HMAC-SHA256 over `{t}.{raw}` with `STRIPE_WEBHOOK_SECRET`, constant-time (`:10-17`) ✓. **No timestamp tolerance check** (replay of old valid signatures is possible).
- **Gating:** returns 400 unless `STRIPE_SECRET_KEY` **and** `STRIPE_WEBHOOK_SECRET` are set (`:20-22`) — safe default ✓.
- **Events handled:** only `checkout.session.completed` (`:29`). Ignored (→ `{received:true}`): `checkout.session.expired`, `invoice.payment_failed` (`past_due` never set), `customer.subscription.updated/deleted` (cancellations never propagate), `payment_intent` disputes/refunds.
- **Idempotency:** none — `event.id` is not checked; Stripe retries append duplicate "paid" invoices to the Json array (`:37-43`).
- **Server-side state:** plan applied from `metadata.plan` validated against `PLANS` (`:33-34`); `amount_total` from the event is trusted for the invoice record; subscription status set to `active` — the only state sync. ⚠ A crafted checkout session metadata (from one's own Stripe account) is not a threat here, but **manual sandbox plan changes** (`workspaces/[id]/billing/route.ts:59-64`) and webhook updates are not reconciled.
- **DB/realtime effects:** subscription update + audit event; **no realtime emit** for billing changes (UI learns on refresh).

### 12.3 Simulator — `POST /api/webhooks/simulate` (session-guarded)
Fabricates a realistic event using the caller's workspace accounts/products and runs the same `ingestEvent` — used by the Integrations page "Simulate inbound event" button. Writes **real rows** (customers/messages/comments) — acceptable for demo, but must be disabled/feature-flagged in production.

**Verdict:** verification-before-processing exists for Stripe and for the custom signature when configured; the platform webhook route is structurally sound but the signature scheme, tenant resolution, and idempotency are all production gaps (S-11, T-1).
---

## 13. AI Architecture

**Provider & client:** single provider — `z-ai-web-dev-sdk` (OpenAI-compatible) — instantiated once per process (`src/server/ai.ts:7-12`). Chat via `zai.chat.completions.create` with thinking disabled (`:19-24`); images via `zai.images.generations.create` with 4 aspect→size mappings (`:63-68`). Hard timeouts: 45s chat / 90s image via `Promise.race`. Every failure returns `null` and callers fall back to deterministic engines — "the product never blocks on the model" (`:3-5`). A process-wide boolean `llmHealthy` flips on first success/failure and is exposed at `/api/health` (`:86-92`) — coarse (never resets to true automatically after a failure unless a later call succeeds; `markLlmHealth` exists but is called nowhere — verified by grep).

**Model configuration:** none (no model name, temperature, or max tokens are passed; the `creativity` workspace setting is stored but never sent — verified). **No prompt files:** all system prompts are inline strings in the route handlers (5 prompts verified: command classification `ai/command/route.ts:50-54`; content copy `generate-content/route.ts:46-50`; batch captions `:59`; art direction `generate-image/route.ts:30`; insights `insights/route.ts:61-63`; planner `weekly-plan/route.ts:23-30`). No secrets or customer data are embedded in prompts beyond the workspace product names/descriptions (checked each prompt).

**Context construction:** per-request, from DB: command route loads all workspace products (`ai/command/route.ts:45`); insights loads products/customers/30 orders/all campaigns/all metrics/20 content items (`insights/route.ts:15-22`) — unbounded queries (P-2). **Conversation history:** not used — AI features are stateless single-shot calls; the inbox AI messages are pre-written templates, not model calls. **Memory/RAG:** none (verified — no vector store, embeddings, or retrieval code). **Model routing/fallback:** single model; fallback is the deterministic engine, not another model.

**JSON discipline:** `llmJson()` strips code fences and slices to the last `}` for parse tolerance (`ai.ts:38-59`); malformed output → `null` → fallback. LLM outputs that drive execution are validated: intents checked against the permission map (`command/route.ts:56-66`), planner themes/days mapped against allowed lists (`weekly-plan/route.ts:33-49`), insight types allowlisted (`insights/route.ts:69-74`). Prompt-injection blast radius is therefore limited to text fields (titles/captions) and cannot disable approval gating (`requiresApproval` comes only from the deterministic parser, `:61`).

**Token usage & cost:** not captured (`ai.ts` discards the usage object) — *Missing*. **Rate limits:** none on AI endpoints beyond the auth limiter absence — an authenticated user can issue unlimited generation calls (P-6). **AI request logging:** only failure/error logs; no request/response audit trail beyond the generic `writeAudit` rows.

**AI "tools" inventory (the closest thing to tools — verified):**

| Tool / intent | Purpose | Input | Permission (server-enforced) | Side effects | Confirmation |
|---|---|---|---|---|---|
| `create_posts` / `promote_product` / `campaign_social` / `generate_image` | content drafting | NL command | `content.create` | Approval row + task (draft content created **only after approval** via resolve) | Approval required (`APPROVAL_TYPE` map, `command/route.ts:22-28`) |
| `ad_campaign` | ad campaign draft | NL command | `ads.create` | Approval `launch_ads`; campaign rows only after approval (status flip of `pending_approval` campaigns, `approvals/[id]/resolve/route.ts:72-79`) | Approval required |
| `whatsapp_campaign` / `follow_ups` | bulk messaging drafts | NL command | `conversations.reply` / `automations.manage` | Approval `bulk_message` → **no-op + fake success log** (`:89-90`) | Approval required (execution is simulated) |
| `reply_price_comments` | suggested replies | NL command | `conversations.reply` | none (advisory) | none |
| `sales_report` / `ready_to_buy` | analytics Q&A | NL command | `analytics.view` | none | none |
| Image generation | real image render | prompt/aspect | `content.create` | `GeneratedImage` row | none (safe) |
| Weekly planner | 7-day plan | productIds | `content.create` | `WeeklyPlan` row | none (safe) |
| Insights | 3-4 insights | none | `analytics.view` | replaces <60s-old Insight rows | none (safe) |
| Task advance/complete | progress UI | taskId, action | `ai.execute` | task steps/progress | none |

**Can the AI do unauthorized things?** Verified controls: it executes only in the caller's workspace (`guard('ai.execute')` first, all data queries workspace-scoped); it cannot bypass the permission gate (refusal path `:68-76` with audit `denied`); approval gating cannot be weakened by the LLM (fallback-driven, `:61`); no arbitrary code/tool execution surface exists. **Repeated-action risk:** the command endpoint is unrate-limited → a user can spam approval/task rows (P-6). **Cross-workspace risk:** none found in the AI paths.

**Fake-data warning:** the deterministic fallback fabricates results for report-style intents — e.g. `"Today: AED 1,280 from 2 orders · +18% vs 7-day average"` (`engine.ts:167`) and `"5 customers are ready to buy (score ≥ 75). Top: Fatima A. (97)"` (`:179`). If the LLM is unavailable, the AI Command Center presents invented numbers as real — a production integrity issue (D-3).

---

## 14. Integrations Assessment

Mode registry: `src/server/config.ts:20-51` — a platform is "live" only when all its env vars are set; UI surfaces live/sandbox per platform (`/api/config`, Integrations view).

| Platform | OAuth authorize | Token exchange | Token storage | Refresh | Outbound API calls | Webhooks | Sandbox behavior |
|---|---|---|---|---|---|---|---|
| Instagram | ✓ Meta dialog, scopes `instagram_basic, instagram_content_publish, instagram_manage_comments, instagram_manage_messages, pages_show_list, pages_read_engagement` (`oauth/[platform]/route.ts:12`) | ✓ Graph `oauth/access_token` + `me/accounts` with IG business mapping (`callback/route.ts:11-21,53-59`) | ✗ **discarded** | ✗ | ✗ none | ✗ native format unsupported | connect via PATCH flips status; simulator fabricates events |
| Facebook | ✓ (same app) | ✓ `me/accounts` pages (`:22-29`) | ✗ | ✗ | ✗ | ✗ | same |
| WhatsApp | authorize URL defined (`:17`) | ✗ not in `TOKEN_ENDPOINTS` | ✗ | ✗ | ✗ (WHATSAPP_TOKEN/PHONE_ID envs are checked for mode but never used — grep verified) | ✗ | messages are local rows |
| TikTok | ✓ (`:14`) | ✗ | ✗ | ✗ | ✗ | ✗ | sandbox adapter |
| X | ✓ (`:15`) | ✗ | ✗ | ✗ | ✗ | ✗ | sandbox adapter |
| LinkedIn | ✓ (`:16`) | ✗ | ✗ | ✗ | ✗ | ✗ | sandbox adapter |
| Stripe | n/a (hosted checkout) | n/a | `STRIPE_SECRET_KEY` used server-side only ✓ (`billing/route.ts:44-48`) | n/a | Checkout Sessions create ✓ | ✓ partial (§12.2) | sandbox plan apply |

**State signalled to the UI** — `SocialAccount.adapter` values: `mock-adapter` (sandbox) vs `<platform>-graph` (connected through OAuth) (`callback/route.ts:64,70`). Account rows carry permission labels and counters, but followers/contentPublished/revenue are **not synced** from platforms (no sync code — `sync` action only bumps `lastSync`, `integrations/[id]/route.ts:32-34`).

**Error handling / rate limiting / scopes:** OAuth callback catches exchange failures and renders an HTML error page (`callback/route.ts:84-87`); no retry/backoff for platform calls (there are no platform calls); scopes requested are fixed strings per provider (`route.ts:11-18`) — not user-selectable, not stored per account beyond generic labels. Sandbox/live config per platform is env-driven with no secrets in client code ✓.

**Rate limits:** the app never calls platform content APIs, so platform rate limits are currently moot — but the design has **no rate-limit budgeting layer** for when they become real.

**Conclusion:** integration maturity is OAuth-scaffolding + webhook receiver, not operating integrations. The env-gated "live/sandbox" pattern is good architecture to keep; the missing pieces (token vault, refresh, publish/send adapters, native webhook verification, insights sync) are the core of the production build-out.

---

## 15. Billing Assessment

**Plan definitions:** 4 plans with price/seats/limits in code (`saas-types.ts:384-389`: Starter 149 AED/3 seats/500 AI actions; Growth 399/10/5000; Pro 899/25/25000; Enterprise 1999/100/150000). Currency default AED.

**Checkout (live mode):** `POST /api/workspaces/[id]/billing` builds a Stripe Checkout **subscription** Session via raw REST form-encoding with `price_data` (ad-hoc price, no Stripe Price/Product IDs), `metadata[workspaceId]`, `metadata[plan]`, `client_reference_id` (`billing/route.ts:27-56`). Returns `checkoutUrl`. Success/cancel URLs are `/#/workspace`.

**Sandbox mode:** applies the plan **immediately** and appends an `open` invoice (`:59-64`) — i.e., the UI's plan changes take effect without payment whenever Stripe is not configured. ⚠ Deployment misconfiguration = free plan upgrades.

**Webhook sync:** only `checkout.session.completed` → plan+`active`+paid invoice row (`stripe/route.ts:29-50`). Missing lifecycle (verified absent): renewals/`invoice.paid`, `invoice.payment_failed`→`past_due`, `customer.subscription.updated`/`deleted`→cancellation/downgrade, trial end. `Subscription.status` supports `past_due` in the schema (`schema.prisma:195`) but nothing ever sets it (grep verified).

**Entitlement enforcement — Missing entirely:** seats (`members.invite` does not count members vs plan, `workspaces/[id]/members/route.ts:9-43`), AI actions/messages/posts limits (usage never incremented — `usage` is set once at workspace creation `{aiActions:0,messages:0,posts:0}`, `workspaces/route.ts:58`), and no gate anywhere checks `Subscription.status` before allowing operations (a `past_due`/no-subscription workspace functions fully).

**Server-side verification:** subscription rows are server-side; the **only** authority flips are (a) sandbox route (permission `billing.manage`) and (b) Stripe webhook (signature-verified). Payment state is not double-checked against Stripe on read (no `subscriptions.retrieve`), so the DB can drift from Stripe.

**Double-processing risks:** webhook has no event-ID idempotency (duplicate invoices on retry, §12.2); sandbox route and webhook can both write invoices (lost-update on the Json array under concurrency); renewal dates are never advanced after the initial 14-day trial (`workspaces/route.ts:58`).

**Verdict:** billing is a demonstrable checkout loop, not a billing system. Needs Stripe Price objects, full lifecycle webhooks with idempotency, an entitlement service, and dunning.

---

## 16. Security Findings (static review)

Severity: **Critical / High / Medium / Low**. "Confirmed" = verified in code; "Potential" = requires runtime confirmation. No destructive testing was performed; no customer data accessed.

| # | Sev | Status | Finding | Evidence | Impact | Remediation |
|---|---|---|---|---|---|---|
| S-1 | High | Confirmed | Unauthenticated access to generated images: `/api/images/[id]` has no session/guard check; IDs are guessable (`img-xxxxxxxx`) | `images/[id]/route.ts:8-21` | Anyone can enumerate and fetch any workspace's AI images | Require session + workspace membership; move media to object storage with signed URLs |
| S-2 | High | Confirmed | Session cookie `secure:false` hardcoded | `auth/login/route.ts:53` (also `signup:47`, `logout:20`) | Session tokens sent over plain HTTP (MITM) | `secure:true` behind TLS; HSTS at proxy |
| S-3 | High | Confirmed | Hardcoded HMAC fallback secrets: 2FA pending token `'sellora-hmac-v1'`; OAuth state fallback `'sellora-dev-state'`; webhook verify token default `'sellora-verify'` | `auth.ts:179`; `oauth/[platform]/route.ts:21,29`; `config.ts:55` | If env missing, attackers can forge 2FA-pending tokens (bypass second factor) and OAuth state | Fail closed when secrets unset; remove defaults |
| S-4 | Medium | Confirmed | `.env` committed to git (tracked despite `.gitignore` `.env*`) | `git ls-files` includes `.env`; `.gitignore` line `env files` | Secret history in VCS; currently only `DATABASE_URL`, but the practice invites future secret commits | `git rm --cached .env`; scrub history |
| S-5 | Medium | Confirmed | Dev-only secrets returned by API: signup verification code, password-reset token in responses | `signup/route.ts:45`; `password/route.ts:47` | Anyone can verify/reset any account without email possession (account takeover when deployed as-is) | Introduce mailer; remove response fields; feature-flag dev mode |
| S-6 | Low | Confirmed | Password change does not revoke other sessions (comment claims it does) | `password/route.ts:12` vs `:20-32` | Stolen sessions survive a password change | `session.updateMany({revoked:true})` except current |
| S-7 | Medium | Confirmed | Reflected HTML injection in OAuth callback error page (platform-provided `error_description` interpolated unescaped into HTML) | `callback/route.ts:31-33,42` | XSS via crafted OAuth error redirect (user must click attacker link) | HTML-escape or render JSON/redirect |
| S-8 | Medium | Confirmed | Weak, predictable invitation tokens (`Math.random`, ~7 chars) and token returned to the inviter in the API response | `workspaces/[id]/members/route.ts:39,42`; `workspaces/route.ts:93` | Invitation links guessable/leakable → unauthorized workspace join | `crypto.randomBytes(32)`; never return token; send by email |
| S-9 | High | Confirmed | Privilege escalation: holder of `members.update` (e.g. Admin) can set **own or any** membership to preset `owner` role; no role-hierarchy check server-side | `members/[memberId]/route.ts:6-44` (owner-immutable check only guards current owners, `:16`); presets resolve via `guard.ts:14-23` | Admin → Owner self-promotion → workspace.delete/billing | Forbid assigning roles with permissions exceeding actor's; forbid self-modification; treat owner as non-assignable |
| S-10 | Medium | Confirmed | Cross-tenant mutation in notifications: `update` executes before workspace check | `notifications/route.ts:17-19` | Member of ws A can mark-as-read ws B notifications | Load row, verify `workspaceId`, then update |
| S-11 | High | Confirmed (design) | Webhook tenant resolution is caller-supplied `workspaceId`; no account→workspace mapping; no idempotency/replay protection; unsigned acceptance in sandbox mode | `webhooks/[platform]/route.ts:58-61,39-51` | Spoofed events inject customers/messages/comments into any workspace when secret unset; duplicate delivery creates duplicate data even when signed | Platform-native signature verification; account-id→tenant mapping table; event-ID dedupe with TTL |
| S-12 | Medium | Confirmed | Generated images stored as base64 in SQLite and cached `immutable, public` | `schema.prisma:552`; `images/[id]/route.ts:19` | DB bloat, backup cost, no access control, unbounded row size | Object storage + signed URLs |
| S-13 | Low | Confirmed | In-memory rate limiting only (auth + webhooks): per-process, resets on restart, ineffective with >1 instance | `auth.ts:98-111` | Brute-force/abuse not actually throttled at scale | Redis-backed limiter or proxy-level (Caddy/Cloudflare) |
| S-14 | Low | Confirmed | Email enumeration via distinct login errors | `login/route.ts:25` | Account existence oracle | Uniform error message |
| S-15 | Medium | Confirmed | Message sender spoofing: conversation message `from` accepted as `'ai'`/`'customer'` from the client | `conversations/[id]/route.ts:19-22` | Users can fabricate customer/AI messages into any conversation they can reply to | Force `from:'owner'` for human calls; `'ai'` only from worker/service paths |
| S-16 | Medium | Confirmed | No CSRF tokens anywhere (state-changing POSTs rely on SameSite=lax); JSON content-type is the only implicit protection | all API routes; `login/route.ts:53` | Cross-site form/fetch attacks largely mitigated by SameSite=lax + JSON, but API-key Bearer flow and future cookie changes weaken this | Add CSRF double-submit or Origin/Referer validation for mutations |
| S-17 | Medium | Confirmed | Broad socket.io CORS `origin:'*'` on the realtime service; `/emit` endpoint bound to all interfaces with optional secret | `mini-services/realtime/index.ts:58-63,101-111` | Any origin can open a socket (auth still required); if `REALTIME_SECRET` unset, any host-reachable process can broadcast into any workspace room | Restrict origin; bind emit to 127.0.0.1; fail closed without secret |
| S-18 | Low | Confirmed | Prisma logs every query (`log:['query']`) in all environments | `lib/db.ts:9-11` | Sensitive values in logs; stdout noise in prod | Env-conditional log config |
| S-19 | Low | Confirmed | TypeScript build errors ignored | `next.config.ts:6-8` | Type-unsafe builds ship | Remove `ignoreBuildErrors` (tsc was reportedly clean per worklog, but the guard is off) |
| S-20 | Low | Confirmed | Demo credentials shipped to client bundle and shown on the login screen (`demo1234` ×5 accounts) | `saas-data.ts:161-167`; `views/auth.tsx:7,141` | Immediate access to demo tenants in any deployment; trivially guessable passwords if reused | Gate behind explicit demo flag; exclude from prod bundle |
| S-21 | Medium | Confirmed | Worker endpoints open when env unset: `/api/cron/tick` executes without secret; `GET` variant too | `cron/tick/route.ts:18-25,37-39` | DoS/manipulation of worker state by unauthenticated callers; forced metric writes | Require secret; disable GET; bind to internal network |
| S-22 | Low | Potential | Recovery codes / reset tokens / verification codes stored plaintext | `schema.prisma:24-29`; `2fa/route.ts:31-37` | DB leak exposes usable second factors | Hash at rest (they are single-use, low cost to hash) |
| S-23 | Low | Potential | AI prompt injection via user-controlled command text; LLM JSON trusted within validated fields | `ai/command/route.ts:50-66` | Limited to advisory text/plan steps; approval gating not weakenable (verified) | Keep validation allowlists; add output size caps |
| S-24 | Low | Potential | OAuth `redirect_uri` built from client-supplied `redirect` query param | `oauth/[platform]/route.ts:54` | Redirect_uri mismatch/misdirection in the platform app config; combined with S-7, phishing surface | Validate redirect against allowlist; use fixed server origin |
| S-25 | Low | Confirmed | Missing security headers: no CSP, no X-Frame-Options/frame-ancestors, no HSTS (proxy-dependent) | `next.config.ts:10-21` (only nosniff/referrer/dns-prefetch) | Clickjacking, mixed content | Add CSP + frame-ancestors + HSTS at Caddy |
| S-26 | Low | Potential | No account lockout / breached-password checks; TOTP compare non-constant-time | `login/route.ts:15` (12/min/IP only); `auth.ts:81-86` | Online brute-force with rotating IPs; minor timing signal | Per-account throttling; constant-time compare |
| S-27 | Low | Confirmed | `order.inventory` decrement unguarded → negative stock possible; reservation math not atomic | `orders/route.ts:52-66` | Overselling under concurrency | Transactional `updateMany where available >= qty` |

**Injection review (SQL/NoSQL/XSS/command/path/unsafe-deserialization):** Prisma parameterizes all queries (no raw SQL except `$queryRaw\`SELECT 1\`` with no inputs, `health/route.ts:13`) — no SQL injection surface. React escapes rendered strings (JSX); the only raw HTML built server-side is the OAuth callback page (S-7). No child_process/exec anywhere (grep). No deserialization of untrusted data beyond `JSON.parse` of webhook bodies (type-validated after parse). No file uploads/path traversal surface (no fs usage in app code — verified).

**SSRF:** server-side fetches go to fixed platform hosts (Stripe API, Graph API) + localhost realtime emit — user-controlled URLs are only `redirect` (not fetched server-side; used in `success_url` — see S-24). Low risk.

**Realtime authorization:** socket join requires membership ✓; but `switch` re-checks membership ✓; events carry full payloads to all room members regardless of per-member permissions (client filters, `store.ts:595-662`) — e.g. an analyst socket receives `inbox:message` payloads (client drops them) — **payload over-exposure to restricted roles** (Medium, design note: server should filter by permission at emit time for assigned-only members).

---

## 17. Testing Coverage

- **Test framework:** none. No `vitest`/`jest`/`playwright` in `package.json`; no test config; no `*.test.*`/`*.spec.*` files (verified by glob/grep). The `tests/` directory contains three **sandbox infrastructure shell scripts** (`database-runtime-build.sh`, `python-runtime-build.sh`, `python-runtime-container.sh`) that build runtime environments — not app tests.
- **Coverage by category:** unit 0, integration 0, API 0, E2E 0, worker 0, webhook 0, auth/authz 0, multi-tenant isolation 0, billing 0, AI tool 0 — **untested critical functionality: all of it.**
- **Existing verification assets (not tests):** `worklog.md` documents manual curl/SQLite/agent-browser verification per stage (e.g. webhook signed ingest, bad-signature 401, cron idempotency checks, realtime push assertions) — valuable as a manual test script but not repeatable automation; `.zscripts/*.log` hold service logs.
- **Lint/type:** `eslint.config.mjs` exists (`npm run lint`); TypeScript strict-ish config, but `ignoreBuildErrors: true` disables the effective gate (S-19). Worklog claims `tsc` clean — **unverified claim** (not re-run in this audit to respect the no-modification constraint; note `tsc --noEmit` is read-only but was skipped to keep strictly to inspection).
- **Why no tests were executed:** the instruction set forbids modifying files/DB records and starting services; there is no runnable test suite anyway.

**Required for production (input to §22/§23):** vitest unit layer for `guard.ts`/`ingest.ts`/`engine.ts`/`auth.ts`; API integration tests on a throwaway Postgres/SQLite DB (auth matrix per role × route — the 47-permission catalog is a perfect table-driven matrix); webhook signature/idempotency tests; worker race tests (parallel ticks); E2E smoke (login → workspace → create → approve → publish-simulated); tenant-isolation regression suite (every route × foreign workspace ID).
---

## 18. Deployment and Infrastructure

**Verified files:** `Caddyfile` (gateway :81 → Next :3000; `?XTransformPort=N` routes to localhost:N — used by the realtime client), `next.config.ts` (standalone output; build copies `static` + `public` into the standalone dir, `package.json:7`), `package.json` scripts (`dev`/`build`/`start` via Bun; `db:push` with `--accept-data-loss`), `.zscripts/*` sandbox ops helpers (dev.sh, build.sh, mini-services start/install scripts + logs), `mini-services/*/package.json` (Bun apps).

**Not present (verified missing):** Dockerfile, docker-compose, CI/CD (no `.github/`), IaC, k8s manifests, backup jobs, log shipping, metrics/alerting, error tracking (no Sentry etc.), secret manager, staging environment config, TLS config (Caddyfile serves plain :81 — TLS assumed external), `engines`/node version pinning, health-check-based restart definitions, rollback strategy, migration pipeline.

**Deployment shape today:** one Next.js standalone server (UI + API + worker logic in-process) + 2 Bun mini-services (cron, realtime) + SQLite file + Caddy. **Independent scaling: not possible** — frontend and API are the same process by design (`output:'standalone'` serves both); the worker is not a separate deployable; the realtime service *is* independently deployable (stateless besides SQLite read). Horizontal scaling is blocked by: SQLite single-writer, in-memory rate limits/sessions-touch/worker-state per process, no distributed worker lock (§11), emit endpoint assumed localhost (`realtime.ts:31`).

**Graceful shutdown:** none in app code (no SIGTERM handlers in Next app or mini-services aside from the *example* file `examples/websocket/server.ts:124-130`). In-flight worker ticks die with the process.

**Backups/recovery:** none. SQLite file has no backup job; the only restore path is re-seeding demo data (`prisma/seed/run.ts`), which **destroys** all data (`:218-235`).

**Environment configuration:** `.env` holds only `DATABASE_URL`; all other expected variables (`META_APP_ID/SECRET`, `WHATSAPP_TOKEN/PHONE_ID`, `TIKTOK_APP_ID/SECRET`, `X_API_KEY/SECRET`, `LINKEDIN_CLIENT_ID/SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `CRON_SECRET`, `WEBHOOK_SECRET`, `WEBHOOK_VERIFY_TOKEN`, `REALTIME_SECRET`, `REALTIME_PORT`, `REALTIME_EMIT_PORT`, `INTERNAL_ORIGIN`, `SESSION_HMAC_SECRET`) are read via `process.env` with sandbox fallbacks (`config.ts`, `auth.ts:179`) — the full name list is derivable from `configFlags()` (`config.ts:45-51`). Secrets management is absent; mini-services re-read the root `.env` by parsing it manually (`mini-services/realtime/index.ts:16-24`, `cron/index.ts:21-31`) — fragile.

**Monitoring:** `/api/health` (DB ping + llm/realtime flags + live-integration summary, 503 on DB failure — `health/route.ts`), `/api/config` (worker heartbeat, authenticated only), realtime `/health` (:3004), cron `/health` (:3020). No uptime checks, alerts, dashboards, or error tracking configured.

---

## 19. Performance and Scalability

All items below are code-derived risks; **no benchmarks were run** (none marked measured).

| # | Risk | Evidence | Consequence at scale |
|---|---|---|---|
| P-1 | Monolithic hydration endpoint: `/api/workspaces/[id]/data` returns the whole tenant (all customers **with full timelines**, all conversations **with all messages**, all comments/orders/media/images) in one JSON | `workspaces/[id]/data/route.ts:24-93` | Payload grows linearly with tenant size; slow boot/switch; memory spikes; no pagination anywhere in the app |
| P-2 | Unbounded queries in AI/insights: all products, all customers, all campaigns, all metrics per call | `ai/command/route.ts:45`; `ai/insights/route.ts:15-22` | Latency + memory per AI call |
| P-3 | O(N) customer dedupe scanning `socials` JSON in JS on every inbound event | `ingest.ts:65-97` | Webhook ingest degrades with customer count; plus check-then-insert race (duplicates) |
| P-4 | Serial per-workspace rollup every minute; unbounded conversation-ID IN list | `cron/tick/route.ts:239-283` | Tick duration grows with tenant count; SQLite IN-list limits; missed windows |
| P-5 | `take:50` per phase per tick | `cron/tick/route.ts:47,97` | Backlog if >50 due items/min; delayed publishes/follow-ups |
| P-6 | No rate limits on AI/generation endpoints (in-app); 90s image timeout ties up a Node worker | `ai.ts:74-76`; no limiter in AI routes | Cost amplification; event-loop pressure under concurrency |
| P-7 | Base64 images in SQLite rows (up to ~1-2 MB per image) | `schema.prisma:552` | Slow queries/serialization, DB growth, backup pain |
| P-8 | Query logging in production | `lib/db.ts:9-11` | Log volume/latency |
| P-9 | N+1 patterns: orders route per-item product lookups; enrollTriggers existence check per conversation; audit writes per request (awaited) | `orders/route.ts:22-33`; `cron/tick/route.ts:198-213` | Chatty DB usage |
| P-10 | Single SQLite writer + Next standalone single process = vertical scaling only | whole design | The #1 architectural ceiling |
| P-11 | Realtime emits are fire-and-forget with 2s timeout, per-event HTTP POST to :3004 | `realtime.ts:28-41` | Under load, event loss (accepted by design) and localhost bottleneck |

Missing indexes that become hot at scale are listed in §6.3 (scheduled-content status/time, enrollment status/time, message time).

---

## 20. Technical Debt

**Preserve (high value, verified working):** the `guard()` chain + permission catalog (`guard.ts`, `saas-types.ts:118-212`); audit trail design; `ingest.ts` engine; cron worker phase logic and stop-condition semantics; approval model and its single resolution choke point; env-gated integration-mode registry; serialize/mapper layer; optimistic-sync store pattern with temp-ID reconciliation (`store.ts:158-174`, `api.ts:47-50`).

**Refactor:** (1) split the monolithic snapshot endpoint into paginated collection endpoints; (2) move worker logic out of a route into a queue-backed worker; (3) replace Json-array invoices/usage with relational tables; (4) replace string-matching trigger/stop-condition semantics (`cron/tick/route.ts:74-76,192`) with structured enums (the UI already sends human-readable strings); (5) unify ID generation (cuid everywhere); (6) centralize validation (zod is already a dependency but unused).

**Replace:** SQLite → Postgres (tenant RLS optional); in-memory rate limiter → Redis; base64 image storage → object storage; `db push` → versioned migrations; dev-secret-in-response flows → real email delivery.

**Remove / investigate:** dead dependencies (§2 list); `examples/`, `src/app/api/route.ts` hello-world; `simulate` webhook route in prod (flag it); `simulateInvitationAccept` demo shortcut in client store (`saas.ts:502-514`); `DEMO_ACCOUNTS` login chips; unused permissions (`customers.delete`, `inventory.adjust`, `analytics.export`, `leads.create` — defined but no route uses them, verified); dual client+server permission checks that can drift (`store.ts` vs `guard.ts`).

**Duplicate/fragile business logic:** AI intent→permission maps exist twice (`ai/command/route.ts:9-20` and `store.ts:914-930`) — drift risk; approval-type mapping also duplicated (`command/route.ts:22-28` vs `store.ts:899-908`). Fabricated fallback results in the engine (D-3, §13) — replace with honest "model unavailable" states.

**Hardcoded values:** currency AED everywhere default; timezone Asia/Dubai defaults; `{offer}` template string "the 15% launch offer" (`cron/tick/route.ts:90`); UAE/GCC audience defaults (`generate-content` fallback audiences); Arabic/English keyword classifier lists; workspace brandColor `#8b5cf6` in several places.

**Incomplete modules:** integrations (token persistence, publishing, sending, insights sync — §14); billing lifecycle (§15); media uploads; email/notification channels; AI memory.

**Domain constraints missing:** order→customer FK; unique product SKU per workspace; conversation uniqueness per (customer, channel); enrollment uniqueness per (sequence, customer) enforced only in code paths; notification per-user targeting (currently workspace-wide with no recipient).

**Mock implementations still in runtime paths:** sandbox `connect` status flips; `SocialAccount.adapter='mock-adapter'`; comment classifier (intentional fallback, but currently the *only* classifier); approval bulk/discount no-ops; simulated publishing/sending.

---

## 21. Production Readiness Assessment

**Scale: alpha/prototype+ (strong).** It is a coherent, mostly-server-backed multi-tenant product with real security scaffolding — but with simulated outward effects, no tests, no infra, and ~27 findings.

Readiness by dimension (✓ ready / ◐ partial / ✗ missing):

| Dimension | Status | Blocking gaps |
|---|---|---|
| Multi-tenancy model | ◐ | webhook tenant mapping; assigned-only enforcement on mutations; S-9/S-10 |
| Authentication | ◐ | S-2/S-3/S-5/S-6; no email delivery; session cleanup |
| Authorization | ✓ (structure) | S-9; permission filter at realtime emit |
| Data layer | ✗ | SQLite→Postgres; migrations; FKs/indexes; transactions |
| Platform integrations | ✗ | token vault/refresh; publish/send adapters; native webhooks; insights sync |
| Billing | ✗ | lifecycle webhooks, entitlements, dunning, Stripe Prices |
| Worker/jobs | ◐ | queue+locks+retries; timezone correctness; backlog scaling |
| Realtime | ✓ (for current scale) | CORS/emit hardening; permission-filtered payloads |
| Security posture | ◐ | S-1…S-27 remediation |
| Testing | ✗ | zero tests |
| Observability | ✗ | no metrics/tracking/alerts (two health probes only) |
| CI/CD & IaC | ✗ | none |
| Docs & runbooks | ✗ | worklog only |

**Confirmed production blockers (top 10):** 1) simulated publishing/messaging (core value prop is not actually delivered to platforms); 2) OAuth tokens discarded → live accounts cannot act; 3) webhook tenant resolution + missing idempotency; 4) SQLite + single-process architecture; 5) billing lifecycle absent; 6) privilege-escalation path S-9; 7) unauthenticated media endpoint S-1; 8) dev-secret-in-response flows S-5; 9) zero tests; 10) no backups/CI/observability.

---

## 22. Recommended Target Architecture

This section is directional input for the external architect's design — no implementation was performed.

- **Runtime:** keep Next.js App Router but split UI from API (separate services or route groups with independent deploys), or accept combined deploys initially. Node 22 LTS pinned; Bun optional for mini-services or fold them into the main runtime.
- **Database:** PostgreSQL 16 (managed). Versioned Prisma migrations from a captured baseline. RLS or strict service-layer `workspaceId` predicates + FK completion (§6.4). Redis for rate limiting, session-touch throttling, locks, and (optionally) queues.
- **Queues/workers:** durable job queue (pg-boss or BullMQ+Redis) with outbox pattern; workers as separate deployables with `FOR UPDATE SKIP LOCKED` claiming, retry/backoff/DLQ, per-workspace fairness, timezone-aware scheduling (cron expressions per workspace timezone), and idempotency keys on all outward effects.
- **Integrations:** per-platform adapter packages behind a common `PublishPort`/`MessagingPort` interface; token vault (encrypted at rest, KMS-managed keys, refresh jobs); platform-native webhook verification (Meta `X-Hub-Signature-256`, TikTok signature, Stripe as-is) + account-ID→workspace mapping table + event-ID dedupe; per-adapter rate-limit budgets with a central limiter; keep the sandbox/live mode registry pattern — it is good.
- **AI layer:** keep `llm/llmJson` wrappers; add model registry + per-workspace model routing, token/cost metering persisted per request, per-plan quota enforcement, prompt templates in versioned files, and a tool-calling layer (function calling) replacing hardcoded intents, reusing the permission gate.
- **Media:** S3-compatible object storage + signed URLs; media rows keep metadata only; image pipeline via sharp (dependency already present, unused).
- **Billing:** Stripe Prices/Products per plan; full lifecycle webhook set with event-ID idempotency; entitlement service consulted by guard (`can()` gains plan-aware checks); usage counters via events.
- **Security:** secrets manager; fail-closed env checks; CSRF strategy for cookie mutations; CSP/HSTS; constant-time comparisons everywhere; account lockout; audit log shipping (append-only sink).
- **Observability:** structured logs (no query logging), OpenTelemetry traces, Sentry, dashboards for worker lag, webhook failures, AI spend, platform rate-limit headroom.
- **Keep from today:** single `guard()` choke point, audit events, approval-gated autonomy, serialize/mapper boundary, optimistic UI pattern, env-mode registry.

## 23. Migration Plan (sequence, not implementation)

**Phase 0 — Freeze & guardrails (1-2 wks equivalent):** remove `.env` from git (S-4); fail-closed secrets (S-3); `secure:true` + HSTS (S-2); disable `simulate` + demo chips in prod builds (S-20); require cron/webhook secrets (S-21/S-17); fix S-9, S-10, S-15, S-7, S-1 (small, surgical); remove `ignoreBuildErrors` (S-19); add minimal CI (lint, tsc, build).
**Phase 1 — Data foundation:** baseline Prisma migration; migrate SQLite→Postgres (scripted ETL from `db/custom.db` preserving IDs); add missing FKs/indexes (§6.3-6.4) incrementally; wrap order/subscription writes in transactions; stop query logging (S-18).
**Phase 2 — API hardening:** pagination + collection endpoints replacing `/data` (keep snapshot for small tenants); validation layer (zod); CSRF/origin checks; idempotency keys on mutations that trigger outbound effects; move assigned-only enforcement into guard + emit filters.
**Phase 3 — Jobs:** extract cron phases into queue workers (pg-boss/BullMQ); claiming/locks/retries/DLQ; timezone-aware scheduling; metric rollup incremental; kill GET `/api/cron/tick`.
**Phase 4 — Integrations:** token vault + Meta long-lived token exchange + refresh; account→workspace mapping + native webhook verification + dedupe; publish adapter (Instagram/Facebook first), messaging adapter (WhatsApp Cloud), comment reply adapter; insights sync jobs; TikTok/X/LinkedIn adapters to parity.
**Phase 5 — Billing:** Stripe Prices; full webhook lifecycle with idempotency; entitlement service + plan enforcement in `guard()`; dunning states; seat checks on invite.
**Phase 6 — Tests & ops (continuous from Phase 0):** unit (guard/auth/ingest/engine), API integration matrix (role×route×tenant), webhook + worker race suites, E2E smoke; Sentry + OTel + dashboards; backups + restore drills; staging environment; runbooks.

Each phase leaves the app deployable; phases 4-5 require no UI rewrites because frontend contracts (serialize mappers + store actions) can stay stable.

## 24. Missing Information and Questions

1. **Target customers/tenancy scale** — expected workspaces/tenants and row volumes? (Drives Postgres partitioning and rollup strategy.)
2. **Deployment target** — cloud provider/region? Managed Postgres/Redis/S3 available? Compliance regime (UAE KSA GDPR/PDPL) — data residency and PII retention?
3. **Email/SMS infrastructure** — is a provider (SES/Resend/Postmark) available for verification/reset/invitation emails? Which notification channels are contractually required?
4. **Platform priorities** — which integrations must be live for launch (Meta first? WhatsApp selling first?) and which app review scopes are approved (Instagram `instagram_manage_messages` requires Advanced Access)?
5. **Commerce model** — is order/inventory the system of record, or is there an upstream store (Shopify/Salla) that should own products/orders (affects FKs, fulfillment, refund events)?
6. **Stripe account details** — existing products/prices? Currency list (AED/SAR/USD)? Tax handling requirements?
7. **AI budget/governance** — acceptable model providers/keys (Z.ai currently; OpenAI/Anthropic fallback?), per-tenant AI spend caps, and whether AI conversation memory is required for launch.
8. **Human-in-the-loop policy** — confirm which actions may ever run without approval (`auto_pilot` mode exists in config but is not enforced anywhere — verified: `AiWorkspaceConfig.autonomy` is stored and displayed but no code path reads it for execution decisions).
9. **Existing data** — should current `db/custom.db` demo tenants be migrated to production, or is launch on empty tenants?
10. **Team/ownership** — who owns on-call, incident response, and the release train for the new architecture?

---

## Concise Summary for the Architect

- **Current architecture:** Next.js 16 SPA + Route-Handler API in one standalone process; Prisma/SQLite (41 tables, workspace-scoped); Bun socket.io realtime service (cookie-authenticated, room-per-workspace) and Bun 60s cron timer hitting `/api/cron/tick` (worker logic lives in the route); z-ai-web-dev-sdk for LLM/images with deterministic fallbacks; custom scrypt+session auth with TOTP 2FA and API keys; 5-layer authorization chain; env-gated sandbox/live integration modes; Caddy gateway.
- **Confirmed production blockers:** all platform effects are simulated (no publish/send/reply API calls); OAuth tokens are never persisted (Meta only; TikTok/X/LinkedIn/WhatsApp lack exchange entirely); webhooks use a custom signature + caller-supplied `workspaceId` with no idempotency; billing has one webhook event and zero entitlement enforcement; SQLite single-process; no tests; no CI/backups/observability.
- **Critical security risks:** S-9 role escalation via `members.update`→owner; S-1 unauthenticated image serving; S-3 hardcoded fallback HMAC secrets; S-2 `secure:false` cookies; S-5 verification/reset secrets in responses; S-11 webhook tenant spoofing/dupe delivery; S-10 cross-tenant notification write; S-7 reflected HTML injection in OAuth callback; S-20 demo credentials in client bundle; S-17 realtime emit/CORS exposure.
- **Multi-tenancy status:** real and largely enforced (workspace-scoped schema + guard chain + membership-checked socket rooms); exceptions: webhook tenant resolution, assigned-only scoping (hydration-only, mutations unenforced), notifications write-order bug, unauthenticated image route.
- **Most important migration decisions:** 1) Postgres + real migrations before any feature work; 2) durable queue + separate workers with claiming/locks; 3) token vault + platform-native webhooks + account→tenant mapping; 4) real outbound adapters (publish/send/reply) behind the existing sandbox/live registry; 5) Stripe lifecycle + entitlement service wired into `guard()`; 6) pagination replacing the monolithic `/data` snapshot; 7) test matrix (role×route×tenant) from day one.
- **Artifacts to hand the external architect:** this report; `prisma/schema.prisma`; `src/server/{guard,auth,ingest,cron tick logic: src/app/api/cron/tick/route.ts}.ts`; `src/lib/aim/{saas-types,engine,store,api}.ts`; `src/app/api/webhooks/**` and `src/app/api/integrations/oauth/**`; `mini-services/{realtime,cron}/index.ts`; `prisma/seed/run.ts`; `worklog.md` (stage history); `Caddyfile` + `next.config.ts`; `db/custom.db` (schema sample); `package.json`/`bun.lock`.

*End of audit — no project files were modified during this inspection.*
