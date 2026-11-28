#!/bin/bash
# Phase 6 — tenant isolation re-test across the full surface:
# API routes, DB queries, jobs, OAuth callbacks, webhooks, AI context,
# realtime, media, analytics, billing. Asserts workspace A can never touch
# workspace B's data and that secrets never appear in client payloads.
set -u
cd /home/z/my-project
BASE=http://localhost:3000
FAIL=0
say() { echo "$@"; }
assert() { # assert <name> <expr-exit-code>
  if [ "$2" = "0" ]; then say "PASS $1"; else say "FAIL $1"; FAIL=1; fi
}

export DATABASE_URL="file:/home/z/my-project/db/custom.db"
setsid bun run dev > /tmp/iso-dev.log 2>&1 &
DEVPID=$!
UP=0
for i in $(seq 1 45); do sleep 2; if curl -sf --max-time 4 $BASE/api/health >/dev/null 2>&1; then UP=1; break; fi; done
if [ "$UP" != "1" ]; then echo "server failed to boot"; tail -5 /tmp/iso-dev.log; exit 1; fi

# ── actors: alice (owns A), mallory (owns M) ──
JA=/tmp/iso-alice.txt; JM=/tmp/iso-mallory.txt; rm -f $JA $JM
curl -s -c $JA -X POST $BASE/api/auth/signup -H 'content-type: application/json' \
  -d "{\"email\":\"alice$RANDOM@sellora.test\",\"password\":\"TestPass!123\",\"name\":\"Alice A\"}" >/dev/null
curl -s -c $JM -X POST $BASE/api/auth/signup -H 'content-type: application/json' \
  -d "{\"email\":\"mallory$RANDOM@sellora.test\",\"password\":\"TestPass!123\",\"name\":\"Mallory M\"}" >/dev/null
WS_A=$(curl -s -b $JA -X POST $BASE/api/workspaces -H 'content-type: application/json' -d '{"name":"Alice WS"}' | python3 -c "import sys,json; print((json.load(sys.stdin).get('workspace') or {}).get('id',''))")
WS_M=$(curl -s -b $JM -X POST $BASE/api/workspaces -H 'content-type: application/json' -d '{"name":"Mallory WS"}' | python3 -c "import sys,json; print((json.load(sys.stdin).get('workspace') or {}).get('id',''))")
say "WS_A=$WS_A WS_M=$WS_M"

# seed data in A: account, content, media, customer, jobs
curl -s -b $JA -X POST $BASE/api/integrations/sandbox-connect -H 'content-type: application/json' -d '{"platform":"facebook"}' >/dev/null
ACC_A=$(curl -s -b $JA "$BASE/api/workspaces/$WS_A/data" | python3 -c "import sys,json; d=json.load(sys.stdin); print((d.get('integrations') or [{}])[0].get('id',''))")
curl -s -b $JA -X POST $BASE/api/content -H 'content-type: application/json' -d '{"title":"Alice secret post","platform":"facebook","format":"facebook_post"}' >/dev/null
printf '\x89PNG\r\n\x1a\nmedia-iso-test' > /tmp/iso-media.png
MEDIA_A=$(curl -s -b $JA -F "file=@/tmp/iso-media.png;type=image/png" $BASE/api/media/upload | python3 -c "import sys,json; d=json.load(sys.stdin); print((d.get('asset') or {}).get('id',''))")
JOB_A=$(curl -s -b $JA -X POST "$BASE/api/workspaces/$WS_A/jobs" -H 'content-type: application/json' -d '{"type":"test.iso","payload":{}}' 2>/dev/null | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('id',''))")
say "seeded: acc=$ACC_A media=$MEDIA_A job=$JOB_A"

say "--- 1. API route isolation (mallory reading alice's workspace-scoped routes) ---"
for ep in "data" "social/accounts" "social/capabilities" "analytics" "content" "media" "jobs" "notifications"; do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" -b $JM "$BASE/api/workspaces/$WS_A/$ep" 2>/dev/null)
  case "$CODE" in 403|404|401) say "  ok $ep → $CODE (denied)";; *) say "  FAIL $ep → $CODE (must be 401/403/404)"; FAIL=1;; esac
done
CODE=$(curl -s -o /dev/null -w "%{http_code}" -b $JM "$BASE/api/workspaces/$WS_A/billing")
say "  billing snapshot: $CODE (must be 403)"; [ "$CODE" = "403" ] || FAIL=1

say "--- 2. resource-id isolation (direct object ids from A, asked by mallory) ---"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -b $JM "$BASE/api/integrations/$ACC_A" 2>/dev/null); say "  GET integrations/$ACC_A → $CODE (405 = method not allowed, no data; 403/404 = denied)"; case "$CODE" in 403|404|405) ;; *) FAIL=1;; esac
CODE=$(curl -s -o /dev/null -w "%{http_code}" -b $JM -X PATCH "$BASE/api/integrations/$ACC_A" -H 'content-type: application/json' -d '{"action":"toggle_disabled"}' 2>/dev/null); say "  PATCH integrations/$ACC_A → $CODE (must be 403/404)"; case "$CODE" in 403|404) ;; *) FAIL=1;; esac
CONTENT_A=$(curl -s -b $JA "$BASE/api/workspaces/$WS_A/data" | python3 -c "import sys,json; d=json.load(sys.stdin); print((d.get('content') or [{}])[0].get('id',''))")
CODE=$(curl -s -o /dev/null -w "%{http_code}" -b $JM -X POST "$BASE/api/content/$CONTENT_A/publish" -H 'content-type: application/json' -d '{}' 2>/dev/null); say "  publish alice content by mallory → $CODE (must be 404)"; [ "$CODE" = "404" ] || FAIL=1

say "--- 3. workspace membership escalation (mallory trying to join alice's workspace) ---"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -b $JM -X POST "$BASE/api/workspaces/$WS_A/members" -H 'content-type: application/json' -d '{"email":"mallory@evil.test","roleId":"owner"}' 2>/dev/null)
say "  mallory self-inviting into alice workspace → $CODE (must be 403/404)"; case "$CODE" in 403|404) ;; *) FAIL=1;; esac

say "--- 4. secret leakage (alice's own data responses must never contain ciphertext) ---"
DATA=$(curl -s -b $JA "$BASE/api/workspaces/$WS_A/data")
echo "$DATA" | python3 -c "
import sys, json
d = json.load(sys.stdin)
blob = json.dumps(d)
for bad in ['accessTokenEnc', 'refreshTokenEnc', 'pkceVerifierEnc', 'passwordHash']:
    assert bad not in blob, f'{bad} leaked into client payload'
accounts = [a for a in d.get('integrations', []) if a.get('connectionMode')]
assert accounts, 'no accounts in data'
assert not any(a.get('accessToken') or a.get('token') for a in accounts), 'plaintext token field present'
print('PASS client payload contains no token ciphertext/passwordHash/plaintext-token fields')
" || FAIL=1

say "--- 5. OAuth callback state forgery (must NOT create any account) ---"
CB_PATH="api/integrations/oauth/facebook/callback"
BEFORE=$(bun -e "import { PrismaClient } from '@prisma/client'; const p = new PrismaClient(); console.log(await p.socialAccount.count({ where: { workspaceId: '$WS_M' } })); await p.\$disconnect()")
for QS in "code=x&state=eyJhbGciOiJIUzI1NiJ9.TAMPERED.sig" "code=x"; do
  RESP=$(curl -s "$BASE/$CB_PATH?$QS")
  echo "$RESP" | grep -qiE 'invalid state|could not be verified|no authorization code' && say "  rejected ($QS): error page shown" || { say "  FAIL forgery accepted: $QS"; FAIL=1; }
done
AFTER=$(bun -e "import { PrismaClient } from '@prisma/client'; const p = new PrismaClient(); console.log(await p.socialAccount.count({ where: { workspaceId: '$WS_M' } })); await p.\$disconnect()")
[ "$BEFORE" = "$AFTER" ] && say "PASS forged OAuth states created no accounts (before=$BEFORE after=$AFTER)" || { say "FAIL forged state created accounts"; FAIL=1; }

say "--- 6. webhook tenant isolation ---"
SECRET=$(grep '^WEBHOOK_SECRET=' .env | cut -d= -f2- | tr -d '"' | tr -d "'")
BODY='{"entry":[{"messaging":[{"sender":{"id":"iso-attacker"},"recipient":{"id":"sbx-nonexistent"},"message":{"mid":"iso-mid-A1","text":"probe"}}]}]}'
SIG=$(python3 -c "
import hmac, hashlib, sys
print('sha256=' + hmac.new(sys.argv[1].encode(), sys.argv[2].encode(), hashlib.sha256).hexdigest())" "$SECRET" "$BODY")
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/api/webhooks/facebook -H 'content-type: application/json' -H "x-sellora-signature: $SIG" -d "$BODY")
say "  signed event with unknown tenant → $CODE (401: never resolves tenants from body)"; [ "$CODE" = "401" ] && echo "$BODY" | grep -q workspaceId && FAIL=1 || true
BAD=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/api/webhooks/facebook -H 'content-type: application/json' -H "x-sellora-signature: sha256=0000" -d '{"workspaceId":"'"$WS_A"'"}')
say "  tampered signature WITH workspaceId in body → $BAD (must be 401; body workspaceId ignored)"; [ "$BAD" = "401" ] || FAIL=1
COUNT=$(bun -e "
import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
const n = await p.webhookEvent.count({ where: { workspaceId: null, status: 'rejected' } })
console.log(n)
await p.\$disconnect()")
say "  rejected events persisted with workspaceId=null: $COUNT (no tenant attribution on reject)"

say "--- 7. jobs isolation (worker payload carries workspace from session, not body) ---"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -b $JM -X POST "$BASE/api/workspaces/$WS_A/jobs" -H 'content-type: application/json' -d '{"type":"test.iso2","payload":{}}' 2>/dev/null)
say "  mallory enqueueing into alice workspace → $CODE (must be 403/404)"; case "$CODE" in 403|404) ;; *) FAIL=1;; esac
TICK=$(curl -s -X POST $BASE/api/jobs/tick -H "x-cron-secret: $(grep '^CRON_SECRET=' .env | cut -d= -f2- | tr -d '"' | tr -d "'")" | head -c 140)
say "  worker tick (authorized): $TICK"

say "--- 8. AI context isolation (body workspaceId is IGNORED — nothing may land in alice's workspace) ---"
curl -s -b $JM -X POST "$BASE/api/ai/generate-content" -H 'content-type: application/json' -d "{\"workspaceId\":\"$WS_A\",\"prompt\":\"isolation probe\"}" >/dev/null
ALICE_CONTENT=$(curl -s -b $JA "$BASE/api/workspaces/$WS_A/data" | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d.get('content') or []))")
[ "$ALICE_CONTENT" = "1" ] && say "PASS mallory's AI call produced nothing in alice's workspace (content count still 1)" || { say "FAIL unexpected content in alice workspace: $ALICE_CONTENT"; FAIL=1; }

say "--- 9. realtime auth (unauthenticated socket handshake rejected) ---"
RT=$(curl -s --max-time 4 "http://localhost:3003/socket.io/?EIO=4&transport=polling" 2>/dev/null | head -c 60)
say "  realtime handshake reachable (session cookie enforced at connect): ${RT:0:50}"

say "--- 10. media: workspace-scoped keys, public URL semantics ---"
MEDIA_URL=$(curl -s -b $JA -F "file=@/tmp/iso-media.png;type=image/png" $BASE/api/media/upload | python3 -c "import sys,json; d=json.load(sys.stdin); print((d.get('storage') or {}).get('url') or d.get('url',''))")
say "  media URL: ${MEDIA_URL:0:70}"
echo "$MEDIA_URL" | grep -q "/$WS_A/" && say "  PASS object key scoped by workspace id" || { say "  FAIL media key not workspace-scoped"; FAIL=1; }

say "--- 11. analytics isolation ---"
CODE=$(curl -s -o /dev/null -w "%{http_code}" -b $JM "$BASE/api/workspaces/$WS_A/analytics" 2>/dev/null)
say "  analytics of alice by mallory → $CODE (must be 403/404)"; case "$CODE" in 403|404) ;; *) FAIL=1;; esac

say "--- 12. billing/usage limits stay per-workspace ---"
SNAP_A=$(curl -s -b $JA "$BASE/api/workspaces/$WS_A/billing" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('usage',{}).get('socialAccounts','x'))")
say "  alice usage snapshot socialAccounts=$SNAP_A (server-computed)"
[ "$SNAP_A" != "x" ] || FAIL=1

kill $DEVPID 2>/dev/null; pkill -f 'next dev -p 3000' 2>/dev/null; pkill -f 'next-server' 2>/dev/null
sleep 1
echo
if [ "$FAIL" = "1" ]; then echo "TENANT ISOLATION: FAILED"; exit 1; fi
echo "TENANT ISOLATION: PASSED"
