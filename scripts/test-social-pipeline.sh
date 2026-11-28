#!/bin/bash
# End-to-end API test for the six-platform social publishing pipeline
set -e
BASE=http://localhost:3000
JAR=/tmp/sellora-test-cookies.txt
rm -f $JAR

echo "== 1. Signup/login a test user =="
EMAIL="pubtest$RANDOM@sellora.test"
SIGNUP=$(curl -s -c $JAR -X POST $BASE/api/auth/signup -H 'content-type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"TestPass!123\",\"name\":\"Publish Tester\"}")
echo "$SIGNUP" | head -c 300; echo

echo "== 2. Create a workspace =="
WS=$(curl -s -b $JAR -X POST $BASE/api/workspaces -H 'content-type: application/json' \
  -d '{"name":"Publish Test Co","businessName":"Publish Test Co"}' | python3 -c "
import sys, json
d = json.load(sys.stdin)
ws = d.get('workspace') or d
print(ws.get('id', ''))")
if [ -z "$WS" ]; then
  DATA=$(curl -s -b $JAR $BASE/api/workspaces)
  WS=$(echo "$DATA" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['workspaces'][0]['id'] if d.get('workspaces') else '')")
fi
echo "workspace: $WS"

echo "== 3. Full workspace hydration =="
WS_DATA=$(curl -s -b $JAR "$BASE/api/workspaces/$WS/data")
echo "$WS_DATA" | python3 -c "
import sys, json
d = json.load(sys.stdin)
accs = d.get('integrations', [])
content = d.get('content', [])
print('accounts:', len(accs), '| platforms:', sorted(set(a['platform'] for a in accs)))
print('content items:', len(content))
assert not any('accessTokenEnc' in a for a in accs), 'TOKEN LEAK'
print('OK: no encrypted token fields in client payload')
"

echo "== 3b. Connect all six platforms via sandbox-connect =="
for P in facebook instagram tiktok snapchat x whatsapp; do
  curl -s -b $JAR -X POST $BASE/api/integrations/sandbox-connect -H 'content-type: application/json' -d "{\"platform\":\"$P\"}" | python3 -c "
import sys, json
d = json.load(sys.stdin)
a = d.get('account') or {}
print(f\"  {a.get('platform','?'):<10} handle={a.get('handle','?'):<20} mode={a.get('connectionMode','?'):<8} adapter={a.get('adapter','?')} perms={a.get('permissions')}\")"
done

echo "== 3c. Verify capability-derived permissions =="
curl -s -b $JAR "$BASE/api/workspaces/$WS/data" | python3 -c "
import sys, json
d = json.load(sys.stdin)
accs = d.get('integrations', [])
by_plat = {a['platform']: a for a in accs}
snap = by_plat.get('snapchat')
assert snap and 'Publish content' not in snap['permissions'], 'snapchat must not have publish permission'
wa = by_plat.get('whatsapp')
assert wa and 'Publish content' not in wa['permissions'], 'whatsapp must not have publish permission'
fb = by_plat.get('facebook')
assert fb and 'Publish content' in fb['permissions'], 'facebook must have publish permission'
xacc = by_plat.get('x')
assert xacc and 'Publish content' in xacc['permissions'], 'x must have publish permission'
print('OK: permissions follow the official capability matrix')
print('six platforms connected:', sorted(by_plat.keys()))
"

echo "== 3d. Create a draft post =="
curl -s -b $JAR -X POST $BASE/api/content -H 'content-type: application/json' \
  -d '{"title":"Six-platform launch post","caption":"Introducing our new collection across all six platforms ✨","platform":"facebook","format":"facebook_post","hashtags":["#lunabloom","#launch"]}' > /dev/null
WS_DATA=$(curl -s -b $JAR "$BASE/api/workspaces/$WS/data")
DRAFT_ID=$(echo "$WS_DATA" | python3 -c "
import sys, json
d = json.load(sys.stdin)
drafts = [c for c in d.get('content', []) if c.get('status') == 'draft']
print(drafts[0]['id'] if drafts else '')")
echo "draft: $DRAFT_ID"

echo "== 4. Capability matrix =="
curl -s -b $JAR $BASE/api/social/capabilities | python3 -c "
import sys, json
d = json.load(sys.stdin)
plats = d.get('platforms', [])
print('capability platforms:', [(p['platform'], p['deploymentMode']) for p in plats])
snap = [p for p in plats if p['platform'] == 'snapchat'][0]
assert all(not v['supported'] for v in snap['postFormats'].values()), 'snapchat publishing must be unsupported'
print('OK: snapchat publishing unsupported in matrix')
x = [p for p in plats if p['platform'] == 'x'][0]
assert x['postFormats']['text']['supported'], 'x text posting must be supported'
print('OK: x text posting supported')
"

echo "== 5. Health sweep =="
curl -s -b $JAR -X POST $BASE/api/social/accounts/health | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('checked:', d.get('checked'))
for r in (d.get('reports') or [])[:8]: print(' ', r['platform'], r['state'], '-', r['detail'][:60])
"

echo "== 6. Cross-platform publish (all destinations) =="
DRAFT_ID=$(echo "$WS_DATA" | python3 -c "
import sys, json
d = json.load(sys.stdin)
drafts = [c for c in d.get('content', []) if c.get('status') == 'draft']
print(drafts[0]['id'] if drafts else '')")
if [ -n "$DRAFT_ID" ]; then
  curl -s -b $JAR -X POST $BASE/api/content/$DRAFT_ID/publish -H 'content-type: application/json' -d '{}' | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('summary:', d.get('summary'))
for o in (d.get('outcomes') or []):
    err = (o.get('error') or {}).get('message', '')
    print(f\"  {o['platform']:<10} {o['status']:<12} mode={o['mode']:<7} {err[:80]}\")
snap_ok = [o for o in d['outcomes'] if o['platform'] == 'snapchat' and o['status'] == 'published']
assert not snap_ok, 'snapchat must never publish'
print('OK: independent per-destination results; partialSuccess =', d.get('partialSuccess'))
"
  echo "-- retry one failed destination --"
  DEST_ID=$(curl -s -b $JAR "$BASE/api/workspaces/$WS/data" | python3 -c "
import sys, json
d = json.load(sys.stdin)
for c in d.get('content', []):
    for dst in (c.get('destinations') or []):
        if dst['status'] == 'failed' or dst['status'] == 'unsupported':
            print(dst['id']); raise SystemExit
print('')")
  echo "destination: $DEST_ID"
  if [ -n "$DEST_ID" ]; then
    curl -s -b $JAR -X POST $BASE/api/content/destinations/$DEST_ID/retry | head -c 400; echo
  fi

  echo "== 6b. Explicit all-six destinations on a FRESH draft: snapchat + whatsapp must be unsupported =="
  curl -s -b $JAR -X POST $BASE/api/content -H 'content-type: application/json' \
    -d '{"title":"Six-destination matrix test","caption":"Testing all six destinations","platform":"facebook","format":"facebook_post","hashtags":["#matrix"]}' > /dev/null
  WS_DATA=$(curl -s -b $JAR "$BASE/api/workspaces/$WS/data")
  DRAFT2_ID=$(echo "$WS_DATA" | python3 -c "
import sys, json
d = json.load(sys.stdin)
drafts = [c for c in d.get('content', []) if c.get('status') == 'draft' and c.get('title') == 'Six-destination matrix test']
print(drafts[0]['id'] if drafts else '')")
  ACCS=$(echo "$WS_DATA" | python3 -c "
import sys, json
d = json.load(sys.stdin)
accs = d.get('integrations', [])
print(json.dumps([{'accountId': a['id']} for a in accs]))")
  curl -s -b $JAR -X POST $BASE/api/content/$DRAFT2_ID/publish -H 'content-type: application/json' -d "{\"destinations\":$ACCS}" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('summary:', d.get('summary'))
for o in (d.get('outcomes') or []):
    err = (o.get('error') or {}).get('message', '')
    print(f\"  {o['platform']:<10} {o['status']:<12} mode={o['mode']:<7} {err[:75]}\")
rows = {o['platform']: o['status'] for o in (d.get('outcomes') or [])}
assert rows.get('snapchat') == 'unsupported', 'snapchat destination must be unsupported'
assert rows.get('whatsapp') == 'unsupported', 'whatsapp destination must be unsupported'
assert rows.get('facebook') == 'published', 'facebook destination must publish'
assert d['summary']['published'] > 0 and d['summary']['unsupported'] >= 2, 'mixed result expected'
assert d['content']['status'] == 'partial', 'mixed destinations must aggregate to partial'
print('OK: one platform failing/unsupported does NOT mark the post failed — aggregate:', d['content']['status'])
"
fi

echo "== 7. Webhook security: unsigned POST must be rejected =="
curl -s -o /dev/null -w "unsigned POST status: %{http_code} (expect 401)\n" -X POST "$BASE/api/webhooks/facebook" -H 'content-type: application/json' -d '{"entry":[]}'
curl -s -o /dev/null -w "unsigned tiktok POST status: %{http_code} (expect 401)\n" -X POST "$BASE/api/webhooks/tiktok" -H 'content-type: application/json' -d '{}'
curl -s -o /dev/null -w "unsigned x POST status: %{http_code} (expect 401)\n" -X POST "$BASE/api/webhooks/x" -H 'content-type: application/json' -d '{}'

echo "== 8. Meta subscription handshake =="
if [ -f .env ]; then
  VERIFY_TOKEN_TEST=$(grep '^WEBHOOK_VERIFY_TOKEN=' .env | cut -d= -f2- | tr -d '"' | tr -d "'")
fi
VERIFY_TOKEN_TEST=${VERIFY_TOKEN_TEST:-sellora-verify}
curl -s "$BASE/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=$VERIFY_TOKEN_TEST&hub.challenge=CHALLENGE123"; echo " (expect CHALLENGE123)"
curl -s -o /dev/null -w "wrong-token handshake: %{http_code} (expect 403)\n" "$BASE/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong-token&hub.challenge=CHALLENGE123"

echo "== 9. X CRC challenge (requires X_API_SECRET; expect 503 without creds) =="
curl -s -o /dev/null -w "CRC status: %{http_code}\n" "$BASE/api/webhooks/x?crc_token=testtoken"

echo "== 10. Internal simulate route (needs auth — expect 401 for curl, works in UI) =="
curl -s -o /dev/null -w "simulate status: %{http_code}\n" -X POST $BASE/api/webhooks/simulate

echo "== 11. Internally-signed sandbox webhook: full wire path (signature → parse → tenant resolve → ingest) =="
if [ -f .env ]; then
  export WEBHOOK_SECRET_TEST=$(grep '^WEBHOOK_SECRET=' .env | cut -d= -f2- | tr -d '"' | tr -d "'")
fi
FB_EXT_ID=$(curl -s -b $JAR "$BASE/api/workspaces/$WS/data" | python3 -c "
import sys, json
d = json.load(sys.stdin)
fb = [a for a in d.get('integrations', []) if a.get('platform') == 'facebook' and a.get('status') == 'connected']
print(fb[0].get('externalId', '') if fb else '')")
if [ -n "$WEBHOOK_SECRET_TEST" ] && [ -n "$FB_EXT_ID" ]; then
  TS=$(date +%s000)
  MID="test-mid-$RANDOM$RANDOM"
  BODY=$(cat <<EOF
{"object":"page","entry":[{"id":"$FB_EXT_ID","time":$TS,"messaging":[{"sender":{"id":"wbx-tester-42"},"recipient":{"id":"$FB_EXT_ID"},"timestamp":$TS,"message":{"mid":"$MID","text":"Signed sandbox wire-path test — should create a real conversation"}}]}]}
EOF
)
  export BODY
  SIG=$(python3 -c "
import hmac, hashlib, os
print(hmac.new(os.environ['WEBHOOK_SECRET_TEST'].encode(), os.environ['BODY'].encode(), hashlib.sha256).hexdigest())")
  curl -s -X POST "$BASE/api/webhooks/facebook" -H 'content-type: application/json' -H "x-sellora-signature: $SIG" -d "$BODY" | python3 -c "
import sys, json
d = json.load(sys.stdin)
outcomes = d.get('outcomes') or []
print('signed webhook response: sandbox =', d.get('sandbox'), '| outcomes =', [(o.get('status'), o.get('kind')) for o in outcomes])
assert d.get('ok') and outcomes and outcomes[0].get('status') == 'processed', 'signed sandbox event must process end-to-end'
assert outcomes[0].get('workspaceId'), 'tenant must resolve to the connected account workspace'
print('OK: signed sandbox webhook → tenant resolved → ingested into customers/conversations')
"
  # tampered signature must be rejected
  curl -s -o /dev/null -w "tampered-signature status: %{http_code} (expect 401)\n" -X POST "$BASE/api/webhooks/facebook" -H 'content-type: application/json' -H "x-sellora-signature: deadbeef" -d "$BODY"
  # same mid again → dedup (idempotency)
  SIG2="$SIG"
  curl -s -X POST "$BASE/api/webhooks/facebook" -H 'content-type: application/json' -H "x-sellora-signature: $SIG2" -d "$BODY" | python3 -c "
import sys, json
d = json.load(sys.stdin)
outcomes = d.get('outcomes') or []
assert outcomes and outcomes[0].get('status') == 'duplicate', f'replay must dedup, got {outcomes}'
print('OK: same event id replayed → duplicate (idempotency via unique[platform, externalEventId])')
"
else
  BODY='{"event":"message.received","platform":"facebook","workspaceId":"ignored-by-design","customer":{"name":"Webhook Tester"},"text":"verify-first test"}'
  curl -s -o /dev/null -w "sandbox unsigned webhook status: %{http_code} (expect 401/503 — no WEBHOOK_SECRET or no externalId)\n" -X POST "$BASE/api/webhooks/facebook" -H 'content-type: application/json' -d "$BODY"
fi

echo "== DONE =="
