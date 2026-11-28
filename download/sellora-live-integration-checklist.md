# Sellora AI — Live Platform Integration Test Checklist

Status basis: current repository state (verified 2026-11-27). Sandbox-tested means the code path ran end-to-end in sandbox mode. LIVE TESTED means a real request to the platform's official API succeeded and its result was verified — **no platform has live-tested status yet because no developer credentials exist in the environment.** Nothing here fabricates credentials, bypasses app review, or uses unofficial APIs.

Per-platform status categories:
1. **Sandbox-tested** — implementation complete, sandbox pipeline verified
2. **Live-tested** — real API call succeeded and result verified (currently: none)
3. **Approval-pending** — code ready; Meta/TikTok/Snap/X review or business verification outstanding
4. **Credential-blocked** — waiting on developer credentials / account prerequisites
5. **Unsupported by official API** — the organic capability does not exist officially

---

## Facebook Pages (Graph API)

**Env vars:** `META_APP_ID`, `META_APP_SECRET` (+ `WEBHOOK_SECRET`, `WEBHOOK_VERIFY_TOKEN` shared)
**Approval needs:** App Review for `pages_manage_posts`, `pages_read_engagement`, `pages_manage_metadata`, `pages_messaging` (if inbox), `read_insights`; Business verification for Advanced Access; a live Page with admin access.

| # | Test | Status |
| --- | --- | --- |
| 1 | OAuth authorize URL + state signing (`/api/integrations/[platform]/connect`) | Sandbox-tested |
| 2 | OAuth callback → token exchange (`/{app-id}/token` code exchange) | Approval-pending (needs META_APP_ID/SECRET + redirect URI allowlist) |
| 3 | Page discovery (`/me/accounts`) → account records | Approval-pending |
| 4 | Long-lived token exchange (`/{page-id}?fields=access_token`) | Approval-pending |
| 5 | Publish link/photo/video post (`/{page-id}/feed`, `/photos`, `/videos`) | Sandbox-tested (shape verified against Graph API docs) |
| 6 | Per-post insights (`/{post-id}/insights?metric=post_impressions,post_engaged_users`) | Code ready — live pending |
| 7 | Account insights (`/{page-id}/insights?metric=page_impressions,page_engaged_users`) | Code ready — live pending |
| 8 | Messaging send (`/{page-id}/messages` Send API) | Sandbox-tested |
| 9 | Comment ingest (webhook `feed`) + reply | Sandbox-tested |
| 10 | Webhook subscription (`/{app-id}/subscriptions`) + hub.verify_token handshake | Handshake tested (challenge + wrong-token 403); live registration pending approval |
| 11 | Signature verification (`X-Hub-Signature-256`) | Sandbox-tested (valid + tampered + replay paths) |
| 12 | Error handling: code 190 invalid token → dead-letter + health=invalid | Sandbox-tested |
| 13 | Rate-limit handling (`X-App-Usage` backoff) | Code ready — live pending |
| 14 | Disconnect: token purge + best-effort revoke | Sandbox-tested |

## Instagram Business / Creator (Graph API, Instagram API v23)

**Env vars:** shares `META_APP_ID`, `META_APP_SECRET`
**Approval needs:** `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`, `instagram_manage_insights`, `instagram_manage_messages`; Instagram Business/Creator account linked to a Facebook Page.

| # | Test | Status |
| --- | --- | --- |
| 1 | OAuth + business account discovery (`/me/accounts` → `instagram_business_account`) | Approval-pending |
| 2 | Single image publish (container → publish) | Sandbox-tested |
| 3 | Carousel publish (children containers `is_carousel_item` → CAROUSEL parent) | Sandbox-tested (shape per docs) |
| 4 | Media requirements: public URL pull, 1:1–4:5 ratio, JPEG | Media pipeline verified (S3 public URLs) — platform pull live pending |
| 5 | Per-post insights (`/{media-id}/insights` + like/comment counters) | Code ready — live pending |
| 6 | Account insights (`/{ig-user-id}/insights`) | Code ready — live pending |
| 7 | Comment webhook + reply (`/{ig-user-id}/media_comments`) | Sandbox-tested |
| 8 | Messaging webhook (IgPageMessaging) | Sandbox-tested |
| 9 | Webhook subscription + signature verification | Handshake + signature paths tested |
| 10 | Disconnect/revocation | Sandbox-tested |

## TikTok (Content Posting API + Display API)

**Env vars:** `TIKTOK_APP_ID`, `TIKTOK_APP_SECRET`
**Approval needs:** TikTok for Developers app audit (Content Posting API product), `video.publish`, `video.list` scopes; unaudited posts are forced PRIVATE (we set SELF_ONLY until audit).

| # | Test | Status |
| --- | --- | --- |
| 1 | OAuth 2.0 PKCE (`/v2/auth/authorize/` + state/verifier encrypted in state) | Sandbox-tested |
| 2 | Token exchange + refresh (`/v2/oauth/token/`) | Approval-pending |
| 3 | Account discovery (`/v2/user/info/`, union_id ?? open_id) | Approval-pending |
| 4 | Video Direct Post (PULL_FROM_URL `/v2/post/publish/video/init/`) | Sandbox-tested |
| 5 | **Photo carousel post** (`/v2/post/publish/content/init/` `post_mode=DIRECT_POST`, `media_type=PHOTO`, `photo_images[]` up to 35) | Sandbox-tested — live pending audit |
| 6 | Per-post metrics (`/v2/video/list/` with `video_ids` filter — needs `video.list`) | Code ready — live pending |
| 7 | Account insights (`/v2/user/info/` follower/likes) | Code ready — live pending |
| 8 | Webhook: `TikTok-Signature` verification | Sandbox-tested (unsigned rejected) |
| 9 | Status polling of processing posts (`/v2/post/publish/status/fetch/`) | Code ready — live pending |
| 10 | Disconnect/revocation | Sandbox-tested |

## Snapchat (Snap Login Kit)

**Env vars:** `SNAP_CLIENT_ID`, `SNAP_CLIENT_SECRET`
**Approval needs:** Snap Kit app + Public Profile requirements. **Publishing: NOT SUPPORTED** — Snapchat has no organic content-publishing API (Marketing API is ads-only). Creative Kit is mobile-app share sheets, not a server API.

| # | Test | Status |
| --- | --- | --- |
| 1 | Login Kit OAuth (`accounts.snapchat.com` authorize, PKCE) | Sandbox-tested shape; live pending SNAP_CLIENT_ID/SECRET |
| 2 | Token exchange + refresh | Credential-blocked |
| 3 | User discovery (`/me`) | Credential-blocked |
| 4 | Organic publishing | **Unsupported by official API** — adapter returns honest `unsupported` outcome (verified in pipeline step 6b) |
| 5 | Webhooks | Unsupported (no organic webhooks; the receiver rejects Snapchat events by design — tested) |
| 6 | Disconnect/revocation | Sandbox-tested |

## X (OAuth 2.0 Authorization Code + PKCE)

**Env vars:** `X_API_KEY`, `X_API_SECRET`, `X_CLIENT_ID`, `X_API_SECRET` (bearer-app creds)
**Approval needs:** X Developer account; Project+App with **OAuth 2.0 confidential client**; posting requires **Basic tier ($200/mo) or higher** (free tier cannot POST /2/tweets); webhook registration needs paid tier; `tweet.write`, `tweet.read`, `users.read`, `offline.access` scopes.

| # | Test | Status |
| --- | --- | --- |
| 1 | OAuth 2.0 PKCE flow (verifier encrypted, signed state) | Sandbox-tested |
| 2 | Token exchange + refresh (`/2/oauth2/token`) | Credential-blocked (paid tier required for write) |
| 3 | Account discovery (`/2/users/me`) | Credential-blocked |
| 4 | Text post (`POST /2/tweets`) | Sandbox-tested; live pending Basic tier |
| 5 | Image post (media upload v1.1 `MEDIA_UPLOAD` (chunked) + media_ids) | Sandbox-tested; media upload endpoint live pending |
| 6 | Video post (chunked upload `INIT/APPEND/FINALIZE`) | Sandbox-tested shape; live pending |
| 7 | Per-post metrics (`GET /2/tweets/:id` with `tweet.fields=public_metrics,non_public_metrics`) | Code ready — live pending (non_public needs Basic+) |
| 8 | Webhook CRC challenge (`/2/webhooks` + `twitter_webhook_challenge`) | CRC gating tested (503 without X_API_SECRET — honest, never faked); registration needs paid tier |
| 9 | Signed events (`X-Twitter-Webhooks-Signature`) | Sandbox-tested |
| 10 | Disconnect/revocation (`/2/oauth2/revoke`) | Sandbox-tested |

## WhatsApp Business Cloud API

**Env vars:** `META_APP_ID`, `META_APP_SECRET`, `WEBHOOK_VERIFY_TOKEN` (WABA phone connect uses Meta embedded signup; a **WABA id** is additionally linked per-account via `PATCH /api/integrations/{accountId}` `{ action: "set-waba", wabaId }`)
**Approval needs:** Meta Business verification; WABA created; `whatsapp_business_messaging` + `whatsapp_business_management` permissions; quality/tier rating for scale.

| # | Test | Status |
| --- | --- | --- |
| 1 | Phone-number connection + token (`/{phone-id}` health probe `display_phone_number`) | Sandbox-tested; live pending WABA |
| 2 | Outbound template/text message (`/{phone-id}/messages`) | Sandbox-tested |
| 3 | Inbound message webhook (`messages` product) + signature | Full wire path tested (signed event → tenant resolve → Conversation/Message ingest; replay = duplicate) |
| 4 | **Conversation analytics** (`/{waba-id}?fields=conversation_analytics.start().end().granularity(DAILY)`) | Code ready — requires linked WABA id + `whatsapp_business_messaging` permission; without WABA id the pull honestly skips |
| 5 | Comment publish | **Unsupported by official API** (WhatsApp has no feed/posts — adapter publishes nothing organic; honest unsupported outcome verified) |
| 6 | Webhook hub.verify_token handshake | Tested (challenge echo + wrong-token 403) |
| 7 | Rate limits (Cloud API tiered throughput) | Code ready — live pending |
| 8 | Disconnect: token purge | Sandbox-tested |

---

## Cross-cutting live gates (before declaring any live test "passed")

1. An official API request succeeded with HTTP 2xx AND the response was verified (DB row / platform UI / follow-up GET).
2. The result was persisted and visible through the product (not just a log line).
3. Secrets were never logged, serialized, or surfaced to the client (verify `mapAccount` output has no `accessTokenEnc` fields).
4. Failure modes exercised: invalid token (code 190 → dead-letter), rate limit (backoff), network error (retryable).

## Environment variables (complete production set)

```
DATABASE_URL=postgresql://…            # production PostgreSQL 16
TOKEN_ENCRYPTION_KEY=<32-byte hex>     # AES-256-GCM for platform tokens — DO NOT rotate at cutover
SESSION_HMAC_SECRET=<random>           # session signing
CRON_SECRET=<random>                   # cron tick + worker tick auth
WEBHOOK_SECRET=<random>                # internal signed sandbox webhook auth
WEBHOOK_VERIFY_TOKEN=<random>          # Meta/X hub.verify_token echo
REALTIME_SECRET=<random>               # realtime emit auth
METRICS_SECRET=<random>                # /api/metrics bearer
S3_ENDPOINT=… S3_REGION=… S3_BUCKET=… S3_ACCESS_KEY_ID=… S3_SECRET_ACCESS_KEY=…
S3_PUBLIC_BASE_URL=https://cdn.example.com/sellora-media   # public read (CDN or public bucket policy)
MEDIA_PUBLIC_BASE_URL=https://app.example.com              # local-mode fallback only
META_APP_ID=… META_APP_SECRET=…        # Facebook + Instagram + WhatsApp (embedded signup)
TIKTOK_APP_ID=… TIKTIK_APP_SECRET=…
SNAP_CLIENT_ID=… SNAP_CLIENT_SECRET=…
X_API_KEY=… X_API_SECRET=… X_CLIENT_ID=…
STRIPE_SECRET_KEY=… STRIPE_WEBHOOK_SECRET=…   # live payments (optional at launch)
```
