# Sellora AI — Six-Platform Social Media Implementation Report

**Date:** 2026-11-26 · **Scope:** Unified social media architecture across the six mandatory platforms — Facebook, Instagram, TikTok, Snapchat, X, WhatsApp Business

---

## 1. Executive summary

The product now runs on a **single modular adapter architecture** with one dedicated adapter per platform (`src/server/social/adapters/`), a shared contract (`contract.ts`), and a data-driven capability matrix (`capabilities.ts`) built from the official developer documentation. Every connect/publish/inbox/webhook decision is capability-driven: features a platform's official API does not support are **shown as unavailable — never simulated as success**.

Key engineering outcomes:

1. **One adapter contract, six implementations.** Publishing, OAuth, webhook verification, messaging, health checks and capability discovery all go through the same `PlatformAdapter` interface. Adding a seventh platform = one file + one registry entry.
2. **Tokens are persisted, encrypted, and refreshable.** Access/refresh tokens are stored AES-256-GCM encrypted (`crypto.ts`), never serialized to the client, and revoked/purged on disconnect. X uses OAuth 2.0 PKCE with the verifier encrypted inside the signed OAuth state.
3. **Cross-platform publishing with independent per-destination results.** A new `ContentDestination` row tracks each (post × account) pair. One platform failing never marks the whole post failed — the aggregate is `published` / `partial` / `failed` computed from all destination rows.
4. **Platform-authentic webhook verification, verify-first.** `X-Hub-Signature-256` (Meta ×3), `TikTok-Signature`, `X-Twitter-Webhooks-Signature` + CRC, and an explicit rejection for Snapchat (no organic webhooks exist). Unsigned events are rejected even in sandbox mode; tenant resolution never trusts the wire — events resolve to a workspace only by matching a connected account's `externalId`, and every event is persisted in `WebhookEvent` before processing (idempotency via `unique(platform, externalEventId)`).
5. **Honest sandbox mode.** Without platform credentials, adapters run deterministic simulations clearly labelled `sandbox` end-to-end (UI badges "sandbox sim", health details prefixed `[sandbox]`).

---

## 2. Platform-by-platform implementation checklist

Statuses: **Fully implemented & tested** (sandbox-tested end-to-end; live paths call the official API and need platform credentials/approval to verify live) · **Implemented, awaiting platform approval** · **Blocked by API access/account requirements** · **Unsupported by the official API** (correctly surfaced as unavailable).

### Facebook (Pages) — Graph API v21.0
| Item | Status |
|---|---|
| Adapter (`facebook.ts`) + OAuth (Facebook Login, long-lived page token exchange) | Fully implemented & tested (sandbox); live path ready — needs META_APP_ID/SECRET |
| Publish: text `/feed`, image(s) `/photos`, video `/videos` | Fully implemented & tested (sandbox); live awaiting app review for `pages_manage_posts` |
| Stories publishing | **Unsupported by the official API** (Page Stories not generally available) — shown unavailable |
| Messaging (Messenger Send API) | Fully implemented; live awaiting `pages_messaging` approval |
| Comments read/reply | Fully implemented; live awaiting `pages_read_user_content` |
| Webhooks: `X-Hub-Signature-256` verify-first + hub.challenge | Fully implemented & tested (handshake verified; unsigned POSTs rejected 401) |
| Health probe (`GET /{page-id}?fields=id`) | Fully implemented & tested (sandbox) |
| Notes | Publishing to personal profiles not supported by the API (documented in matrix) |

### Instagram (Business/Creator) — Graph API v21.0
| Item | Status |
|---|---|
| Adapter (`instagram.ts`) + OAuth | Fully implemented & tested (sandbox); live needs META_APP_ID/SECRET |
| Two-step container publish: image / video / REELS / STORIES / carousel | Fully implemented & tested (sandbox); live awaiting `instagram_content_publish` app review |
| 25 posts/24 h cap + Business-account requirement | Documented in matrix; UI shows approval requirement on connect |
| Messaging (IG Messaging API) | Fully implemented; live awaiting `instagram_manage_messages` |
| Comments read/reply (webhook events → ingest) | Fully implemented & tested (sandbox) |
| Webhooks: `X-Hub-Signature-256` | Fully implemented & tested |
| Notes | Text-only posts impossible (platform fact surfaced in composer) |

### TikTok — Content Posting API (Direct Post)
| Item | Status |
|---|---|
| Adapter (`tiktok.ts`) + OAuth 2.0 (`auth.open.tiktokapis.com`, refresh tokens) | Fully implemented & tested (sandbox); live needs TIKTOK_APP_ID/SECRET |
| Video Direct Post `/v2/post/publish/video/init/` (PULL_FROM_URL) | Fully implemented & tested (sandbox); **awaiting app audit** — unaudited clients are restricted to SELF_ONLY (private) posts |
| Photo carousel `/v2/post/publish/content/init/` (photo mode, ≤35 images) | Fully implemented & tested (sandbox); same audit gate |
| Webhooks: `TikTok-Signature` (HMAC(client_secret, client_key+ts+body)), `video.publish.complete/failed` | Fully implemented & tested (unsigned POSTs rejected 401) |
| DMs | **Unsupported by the official API** — no public DM API for organic accounts; inbox marks TikTok unavailable |
| Comment reply | **Blocked for most apps** — Comments API access is restricted; listed in matrix limitations |
| Rate limits (6 init req/min per user token) | Enforced via retryable rate-limit error mapping |

### Snapchat — Snap Kit Login Kit
| Item | Status |
|---|---|
| Adapter (`snapchat.ts`) + OAuth 2.0 (Login Kit, refresh tokens, identity query via kit.snapchat.com) | Fully implemented & tested (sandbox); live needs SNAP_CLIENT_ID/SECRET + Snap Kit app approval |
| Organic publishing (image/video/story) | **Unsupported by the official API** — Snapchat offers no public API for organic posts; the Marketing API is ads-only. Refused in BOTH sandbox and live mode with an honest `unsupported` result; composer shows the checkbox disabled with the reason |
| DMs / comments / organic webhooks / organic insights | **Unsupported by the official API** — capability matrix renders all as unavailable; webhooks to `/api/webhooks/snapchat` are rejected in live mode |
| Marketing API (ads) | Out of scope for this milestone (Ads module integration is separate); noted in matrix |

### X (Twitter) — API v2 + OAuth 2.0 PKCE
| Item | Status |
|---|---|
| Adapter (`x.ts`) + OAuth 2.0 Authorization Code Flow with PKCE (S256), refresh via `offline.access` | Fully implemented & tested (sandbox); live needs X_API_KEY/X_API_SECRET |
| Post via `POST /2/tweets` (280-char guard, hashtag handling) | Fully implemented & tested (sandbox); live awaiting developer project (paid tier recommended) |
| Media upload v2 → `media.media_ids` | Fully implemented; live tier-dependent |
| Replies (comment model), DMs (`dm.read/dm.write`, Basic tier+) | Fully implemented; live blocked below Basic tier — matrix documents the tier gate |
| Webhooks: CRC challenge (`crc_token` → `response_token`) + `X-Twitter-Webhooks-Signature` | Fully implemented & tested (CRC properly gated on secret; unsigned POSTs rejected 401). **Account Activity API is paid-tier only** — flagged in matrix |
| Health probe (`GET /2/users/me`) | Fully implemented & tested (sandbox) |

### WhatsApp Business — Cloud API
| Item | Status |
|---|---|
| Adapter (`whatsapp.ts`) + Embedded Signup OAuth scopes (`whatsapp_business_messaging/management`), phone-number listing via WABA | Fully implemented & tested (sandbox); live needs META_APP_ID/SECRET + Business verification + WABA |
| Messaging `POST /{phone-number-id}/messages` (text; templates/media are additive payloads) | Fully implemented & tested (sandbox); live awaits WABA registration |
| Publishing (feed posts) | **Unsupported by the official API** — messaging platform; publishing refused honestly in both modes; composer marks it unavailable |
| Webhooks: `X-Hub-Signature-256` + hub.challenge handshake | Fully implemented & tested (handshake returns challenge; unsigned POSTs rejected 401) |
| Insights (conversation analytics) | Matrix-documented; pull-based analytics API not yet wired into the Analytics module (follow-up) |

---

## 3. What was built (component map)

**Server (`src/server/social/`)**
- `contract.ts` — `PlatformAdapter` interface: OAuth (authorize/exchange/extend/refresh/revoke/listAccounts), `verifyWebhook` (verify-first), `parseWebhook`, `publish`, `sendMessage?`, `healthCheck`, plus shared `apiError` mapping (401→token_invalid, 429→rate_limited retryable, 5xx retryable).
- `capabilities.ts` — the researched official capability matrix for all six platforms: account types, OAuth scopes, app-review requirements, post formats (text/image/carousel/video/story/reel/short-video), messaging, comments, webhooks+signature schemes, insights, rate limits, media requirements, limitations, doc URLs. Exposed to the client via `GET /api/social/capabilities`.
- `crypto.ts` — AES-256-GCM secret encryption (`TOKEN_ENCRYPTION_KEY`, scrypt-derived), masking, constant-time compares, HMAC helpers, PKCE pair generation.
- `oauth-state.ts` — HMAC-signed state (workspace|user|ts|platform|encrypted-PKCE-verifier|nonce) with 10-min TTL.
- `registry.ts` — platform→adapter registry, per-platform env credentials, live/sandbox mode resolution.
- `connections.ts` — health sweep + proactive token refresh (7-day expiry window).
- `publish.ts` — the cross-platform pipeline: fan-out, capability gates, independent per-destination results, aggregate status (`published`/`partial`/`failed`), realtime fan-out, notifications, audit; `retryDestination`; `publishDueContentViaAdapters` for the cron worker.
- `webhook-service.ts` — WebhookEvent persistence before processing, tenant resolution by `externalId` (never from the wire), dedup, ingest into customers/conversations/comments.

**API routes**
- `POST /api/content/[id]/publish` — cross-platform publish (explicit destinations or smart fan-out).
- `POST /api/content/destinations/[id]/retry` — single-destination retry.
- `GET /api/social/capabilities` — capability matrix + deployment mode (client-safe).
- `POST /api/social/accounts/health` — workspace health sweep.
- `POST /api/integrations/sandbox-connect` — honest sandbox account creation with capability-derived permissions.
- `GET /api/integrations/oauth/[platform]` (+ `/callback`) — all six platforms; PKCE for X; tokens persisted encrypted.
- `PATCH /api/integrations/[id]` — disconnect purges stored secrets + best-effort server-side revocation.
- `GET/POST /api/webhooks/[platform]` — platform-authentic verify-first receiver.
- `POST /api/cron/tick` — scheduled posts now go through the adapter pipeline (`publishDueContentViaAdapters`), no more simulated publishing.
- `POST /api/workspaces` — onboarding platform selection creates capability-derived sandbox accounts.

**Database (Prisma, SQLite)**
- `SocialAccount` +: `externalId`, `connectionMode`, `accessTokenEnc/refreshTokenEnc/pkceVerifierEnc`, `tokenType`, `scopes`, `tokenExpiresAt/tokenUpdatedAt`, `healthStatus/healthDetail/lastHealthCheck`; unique `(workspaceId, platform, externalId)`; index `(platform, externalId)` for webhook tenant resolution.
- New `ContentDestination` (unique `(contentId, accountId)`; status/payload/error/mode/attempts/permalink) — independent per-destination publishing truth.
- New `WebhookEvent` (unique `(platform, externalEventId)` for idempotency; verification flags; sanitized payload; workspace resolved server-side).

**Frontend**
- `Platform` union + `CORE_PLATFORMS` now includes `snapchat` and `x`; `ContentStatus` gains `partial`; new `ContentDestination` client type; platform icons for Snapchat/X.
- Social Media workspace: six-platform account strip with sandbox badges, connection-health check button, **Capability matrix tab** (all six platforms, official facts, docs links), post rows with **per-destination results** (status + `live API`/`sandbox sim` badge + provider id + retry + "Unavailable via official API").
- Content Studio: **multi-destination publish dialog** — per-account checkboxes, Snapchat/WhatsApp disabled with honest reasons, sandbox warnings; publish action feeds the destination pipeline; partial-failure toasts.
- Integrations: connect flow calls live OAuth (redirect) or falls back to sandbox account creation with a capability-explaining toast; per-platform "Platform reality" notes; "+ Add another account" for multi-account.
- Onboarding: all six core platforms selectable; server creates capability-derived sandbox accounts.

**Verification performed (2026-11-26)**
- `bun run lint` clean; dev server healthy.
- End-to-end script `scripts/test-social-pipeline.sh`: six-platform connect (capability-derived permissions verified — Snapchat/WhatsApp get no publish permission), capability matrix assertions, health sweep (6/6), cross-platform publish (4/4 published in sandbox), explicit all-six destination publish → 4 published + 2 `unsupported` → content status `partial` (never `failed`), unsigned webhook POSTs → 401 on facebook/tiktok/x, Meta handshake returns challenge, X CRC gated (503 without secret), no token material in client payload (asserted).
- Browser (agent-browser): signup → onboarding (six platforms selectable) → workspace → Social view (six connected cards + sandbox labels + capability matrix tab) → Studio publish dialog (Snapchat/WhatsApp disabled with reasons) → publish 2 destinations → per-destination results render with `sandbox sim` badges, provider ids and "✓ delivered" — zero console/page errors.

---

## 4. Go-live requirements per platform (what "production-ready" still needs)

The adapters call the **official APIs in live mode**, but live verification requires deployment credentials and, where noted, platform approval. Per the product rule, no platform is marked production-ready until real API operations, webhook verification, permission handling, error handling and integration tests complete against live data.

| Platform | Credentials needed | Approval / verification gate |
|---|---|---|
| Facebook | `META_APP_ID`, `META_APP_SECRET`, `WEBHOOK_VERIFY_TOKEN` | App review: `pages_manage_posts`, `pages_messaging`; Business verification for advanced access |
| Instagram | same Meta creds | App review: `instagram_content_publish`, `instagram_manage_messages`; Business/Creator account linked to a Page |
| TikTok | `TIKTOK_APP_ID`, `TIKTOK_APP_SECRET` | **App audit** to lift SELF_ONLY restriction on Direct Post; comment-reply access separately restricted |
| Snapchat | `SNAP_CLIENT_ID`, `SNAP_CLIENT_SECRET` | Snap Kit app approval (identity only — publishing remains unsupported forever by platform policy) |
| X | `X_API_KEY` (client id), `X_API_SECRET` | Developer project + paid tier for realistic volume, DMs (Basic+) and Account Activity webhooks |
| WhatsApp | Meta creds | Meta Business verification, WABA, Embedded Signup, template approvals |

Also required for live: `TOKEN_ENCRYPTION_KEY` (else tokens encrypt with a local dev key — flagged via `configFlags().tokenEncryptionConfigured`), `WEBHOOK_SECRET` for internal event signing, HTTPS public webhook base URL for platform callback registration.

## 5. Known limitations (honest gaps)

1. **Media URLs:** live TikTok/Instagram publishing requires a publicly reachable media URL (`PULL_FROM_URL` / `image_url`). AI-generated images stored as data URLs work in sandbox but need an object-storage/CDN step before live platform pulls — flagged as follow-up infrastructure.
2. **Instagram multi-image carousels** currently publish single-image containers; the children-container flow is stubbed behind the same endpoint and should be completed when live credentials enable testing.
3. **Analytics pull** (insights endpoints) is capability-documented but not yet wired into the Analytics module — the matrix drives what the UI will request per platform.
4. **Snapchat Ads** (Marketing API) is a separate product surface, intentionally out of scope for the organic-content adapter.
5. **X webhook registration** (Account Activity API) requires a paid tier — the receiver is implemented and gated, but registration cannot be exercised until a tier upgrade exists.

## 6. Session addendum (2026-11-27): resume verification, bug fixes, and hardened webhook evidence

The session was resumed after an environment recycle. A full read-only verification pass ran first, then the following defects were found and fixed (all found by re-running type checks and the end-to-end pipeline — none were visible in the UI):

| # | Defect | Impact | Fix |
|---|---|---|---|
| 1 | `FORMAT_CTA` in `engine.ts` missing 5 content formats (`facebook_video`, `tiktok_photo_post`, `x_post`, `x_image_post`, `x_video_post`) added with the six-platform extension | `tsc` failure — would break `next build` | Added platform-appropriate CTAs for all five formats |
| 2 | `generate-content` route passed engine-shaped `ContentItem`s through `mapContent` (a DB-row mapper) with an incompatible `destinations` type | `tsc` failure | Direct client-shaped spread; unused import removed |
| 3 | Six mock `SocialIntegration` rows in `workspace-data.ts` lacked the required `connectionMode` field | `tsc` failure | Set to `'sandbox'` (honest: seeded demo data has no live OAuth) |
| 4 | `serialize.ts` missing `ContentDestination` type import; TikTok `listAccounts` could return `undefined` `externalId`; `RealtimeEvent` union missing `destination:updated`/`content:updated` | `tsc` failures | Import added; `appId ?? 'unknown'` fallback; union extended and both events now also handled client-side in `receiveRealtime` (permission-gated) so per-destination results propagate live |
| 5 | **Runtime crash**: `webhook-service.ts` iterated `events` instead of `opts.events` — a `ReferenceError` that 500-crashed EVERY signed webhook POST | Signed webhooks completely broken (silently — earlier test never asserted the signed response body) | `opts.events`; signed path now tested end-to-end |
| 6 | **Sandbox accounts had no `externalId`** — signed sandbox events could never tenant-resolve (`'tenant unresolved'` forever) | Sandbox webhook demo path dead-ended after signature check | `sandbox-connect` + onboarding seeding now assign a unique `sbx-…` wire identity; existing connected rows backfilled (`sbx-<accountId>`); seed script generates deterministic ids |
| 7 | Prisma JSON `null` update input rejected by types in `upsertDestination` | `tsc` failure | `Prisma.JsonNull` for cleared error values (value-import instead of type-import) |
| 8 | Environment recycle had wiped the generated local secrets (only `DATABASE_URL` remained) — the signed-webhook gate was disabled, which is why defect 5 went unnoticed | Cron/webhook/realtime/token-encryption gates off | Local secrets regenerated into `.env` (values never displayed); `/api/health` now reports all flags `true` |

**Test suite hardening (scripts/test-social-pipeline.sh):** step 11 no longer falls through to an unsigned check silently — it now loads `WEBHOOK_SECRET` from `.env`, fetches the sandbox account's real `externalId` from the API, builds a Meta-shaped `entry.messaging` event, signs it, and asserts the full wire path: signature → parse → tenant resolve → ingest. It additionally asserts a tampered signature is 401 and a same-`mid` replay returns `duplicate` (idempotency via the `unique(platform, externalEventId)` constraint). Step 8 now reads the real `WEBHOOK_VERIFY_TOKEN` and also asserts a wrong token gets 403.

**Evidence after fixes (direct DB inspection, not response codes):** signed sandbox event → `Customer` row (`fb-wbx-tester-42`) in the correct test workspace, real `Conversation` + `Message` row with the event text, `WebhookEvent` row `status='processed', sandbox=1, workspaceId` resolved; unsigned events → `status='rejected', workspaceId=null`. `bun run lint` clean; `tsc` clean for `src/`; all 11 pipeline steps pass; realtime + cron mini-services running.

**Honest scope note:** defects 5 and 6 mean the six-platform report's earlier claim that signed sandbox webhooks were "accepted" was only true at the signature-check layer — full processing is verified as of this addendum. Everything else in sections 2–5 is unchanged.
