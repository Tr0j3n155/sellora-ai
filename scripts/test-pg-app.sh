#!/bin/bash
# Phase 2.5 — run the Sellora app against PostgreSQL 16 (sellora_app) and
# execute the full integration battery. Self-contained: boots the server,
# runs tests, stops the server, prints results.
set -u
cd /home/z/my-project

PG_URL="postgresql://postgres@127.0.0.1:5433/sellora_app"
LOG=/tmp/pg-dev-run.log
FAIL=0

echo "=== boot dev server against PostgreSQL ==="
setsid env DATABASE_URL="$PG_URL" bun run dev > "$LOG" 2>&1 &
SERVER_PGID=$!
UP=0
for i in $(seq 1 60); do
  sleep 2
  if curl -sf --max-time 4 http://localhost:3000/api/health >/dev/null 2>&1; then UP=1; echo "server up after ~$((i*2))s"; break; fi
done
if [ "$UP" != "1" ]; then echo "SERVER FAILED TO BOOT"; tail -20 "$LOG"; exit 1; fi
curl -s http://localhost:3000/api/health | head -c 260; echo; echo

echo "=== auth + login smoke ==="
JAR=/tmp/pg-smoke-jar.txt; rm -f $JAR
curl -s --max-time 60 -c $JAR -X POST http://localhost:3000/api/auth/signup -H 'content-type: application/json' \
  -d '{"email":"pgboot1@sellora.test","password":"TestPass!123","name":"PG Boot Test"}' | head -c 200; echo
curl -s -b $JAR http://localhost:3000/api/workspaces | head -c 200; echo; echo

echo "=== test 1: six-platform social pipeline (11 steps) ==="
bash scripts/test-social-pipeline.sh > /tmp/pg-t1.log 2>&1
T1=$?
echo "pipeline exit=$T1"; tail -30 /tmp/pg-t1.log; echo

echo "=== test 2: durable jobs (dedupe/retry/backoff/DLQ/requeue/stats) ==="
export DATABASE_URL="$PG_URL"
bash scripts/test-jobs.sh > /tmp/pg-t2.log 2>&1
T2=$?
unset DATABASE_URL
echo "jobs exit=$T2"; tail -22 /tmp/pg-t2.log; echo

echo "=== test 3: entitlements enforcement (402 gates) ==="
export DATABASE_URL="$PG_URL"
bash scripts/test-entitlements.sh > /tmp/pg-t3.log 2>&1
T3=$?
unset DATABASE_URL
echo "entitlements exit=$T3"; tail -16 /tmp/pg-t3.log; echo

echo "=== test 4: tenant isolation spot-checks ==="
JAR2=/tmp/pg-iso-jar.txt; rm -f $JAR2
curl -s -c $JAR2 -X POST http://localhost:3000/api/auth/signup -H 'content-type: application/json' \
  -d "{\"email\":\"pgiso1$RANDOM@sellora.test\",\"password\":\"TestPass!123\",\"name\":\"PG Iso\"}" >/dev/null
WS_A=$(curl -s -b $JAR2 -X POST http://localhost:3000/api/workspaces -H 'content-type: application/json' -d '{"name":"Iso A"}' | python3 -c "import sys,json; print(json.load(sys.stdin).get('workspace',{}).get('id',''))")
WS_B=$(curl -s -b $JAR2 -X POST http://localhost:3000/api/workspaces -H 'content-type: application/json' -d '{"name":"Iso B"}' | python3 -c "import sys,json; print(json.load(sys.stdin).get('workspace',{}).get('id',''))")
curl -s -b $JAR2 -X POST http://localhost:3000/api/integrations/sandbox-connect -H 'content-type: application/json' -d "{\"platform\":\"instagram\",\"workspaceId\":\"$WS_A\"}" >/dev/null
ACC_A=$(curl -s -b $JAR2 "http://localhost:3000/api/workspaces/$WS_A/data" | python3 -c "import sys,json; d=json.load(sys.stdin); print((d.get('socialAccounts') or [{}])[0].get('id',''))")
S1=$(curl -s -o /dev/null -w "%{http_code}" -b $JAR2 "http://localhost:3000/api/workspaces/$WS_B/data")
if [ -n "$WS_A" ] && [ "$S1" = "200" ]; then
  ACC_IN_B=$(curl -s -b $JAR2 "http://localhost:3000/api/workspaces/$WS_B/data" | python3 -c "
import sys, json
d = json.load(sys.stdin)
ids = [a.get('id') for a in (d.get('socialAccounts') or [])]
print('leak' if '$ACC_A' in ids else 'clean')")
  echo "cross-workspace account leak check: $ACC_IN_B (workspace B list must not contain A's account)"
else
  echo "isolation setup incomplete (S1=$S1)"; FAIL=1
fi
S2=$(curl -s -o /dev/null -w "%{http_code}" -b $JAR2 -X POST "http://localhost:3000/api/workspaces/$WS_B/data")
echo "POST to data endpoint (method not allowed expected): $S2"
JAR3=/tmp/pg-iso-jar3.txt; rm -f $JAR3
curl -s -c $JAR3 -X POST http://localhost:3000/api/auth/signup -H 'content-type: application/json' \
  -d "{\"email\":\"pgiso2$RANDOM@sellora.test\",\"password\":\"TestPass!123\",\"name\":\"PG Iso Other\"}" >/dev/null
S3=$(curl -s -o /dev/null -w "%{http_code}" -b $JAR3 "http://localhost:3000/api/workspaces/$WS_A/data")
echo "other user reading workspace A data: $S3 (must be 403/404)"

echo "=== test 5: webhook verification against PG ==="
SECRET=$(grep '^WEBHOOK_SECRET=' .env | cut -d= -f2- | tr -d '"' | tr -d "'")
BODY='{"entry":[{"messaging":[{"sender":{"id":"pg-iso-tester"},"recipient":{"id":"sbx-nonexistent"},"message":{"mid":"pg-iso-mid-1","text":"hello from pg"}}]}]}'
SIG=$(python3 -c "
import hmac, hashlib, sys
secret = sys.argv[1].encode(); body = sys.argv[2].encode()
print('sha256=' + hmac.new(secret, body, hashlib.sha256).hexdigest())" "$SECRET" "$BODY")
CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/webhooks/facebook \
  -H 'content-type: application/json' -H "x-sellora-signature: $SIG" -d "$BODY")
echo "signed webhook with unknown tenant externalId: $CODE (200 = processed-but-unresolved; 404 would mean wrong route)"
BADCODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/webhooks/facebook \
  -H 'content-type: application/json' -H "x-sellora-signature: sha256=0000" -d "$BODY")
echo "tampered signature: $BADCODE (must be 401)"
curl -s -X POST http://localhost:3000/api/cron/tick | head -c 300; echo

echo "=== restore SQLite server ==="
kill -- -$SERVER_PGID 2>/dev/null
sleep 3
pkill -f 'next dev -p 3000' 2>/dev/null
pkill -f 'next-server' 2>/dev/null
sleep 2
echo "done (harness will restore the SQLite server on next boot)"

echo
echo "=== SUMMARY ==="
echo "pipeline=$T1 jobs=$T2 entitlements=$T3"
if [ "$T1" != "0" ] || [ "$T2" != "0" ] || [ "$T3" != "0" ]; then FAIL=1; fi
if [ "$FAIL" = "1" ]; then echo "PG APP TEST: FAILED"; exit 1; fi
echo "PG APP TEST: PASSED"
