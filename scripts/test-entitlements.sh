#!/bin/bash
# Entitlements enforcement integration test: plan limits must be enforced
# server-side with honest 402 responses at every gated call site.
set -e
cd "$(dirname "$0")/.."
BASE=http://localhost:3000
JAR=/tmp/sellora-ent-cookies.txt
rm -f $JAR

EMAIL="enttest$RANDOM@sellora.test"
curl -s -c $JAR -X POST $BASE/api/auth/signup -H 'content-type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"TestPass!123\",\"name\":\"Entitlement Tester\"}" > /dev/null

WS=$(curl -s -b $JAR -X POST $BASE/api/workspaces -H 'content-type: application/json' \
  -d '{"name":"Entitlement Test Co","businessName":"Entitlement Test Co"}' | python3 -c "
import sys, json
d = json.load(sys.stdin)
ws = d.get('workspace') or d
print(ws.get('id', ''))")
echo "workspace: $WS"

# ── 1. usage snapshot reflects the starter plan limits ──
curl -s -b $JAR $BASE/api/workspaces/$WS/billing 2>/dev/null | head -c 200; echo " (billing endpoint — informational)"

# ── 2. socialAccounts: seed up to the starter limit (8) via Prisma (provider-agnostic), then the 9th connect must 402 ──
bun scripts/test-entitlements-seed.ts "$WS"

STATUS=$(curl -s -o /dev/null -w "%{http_code}" -b $JAR -X POST $BASE/api/integrations/sandbox-connect -H 'content-type: application/json' -d '{"platform":"whatsapp"}')
echo "9th connect status: $STATUS (expect 402)"
if [ "$STATUS" != "402" ]; then echo "FAIL: socialAccounts limit not enforced"; exit 1; fi
echo "PASS socialAccounts limit enforced server-side"

# ── 3. teamMembers: starter limit 3 (owner + 2 invites), 3rd invite must 402 ──
curl -s -b $JAR -X POST $BASE/api/workspaces/$WS/members -H 'content-type: application/json' -d '{"email":"inv1@test.com","roleId":"sales_agent"}' > /dev/null
curl -s -b $JAR -X POST $BASE/api/workspaces/$WS/members -H 'content-type: application/json' -d '{"email":"inv2@test.com","roleId":"sales_agent"}' > /dev/null
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -b $JAR -X POST $BASE/api/workspaces/$WS/members -H 'content-type: application/json' -d '{"email":"inv3@test.com","roleId":"sales_agent"}')
echo "3rd invite status: $STATUS (expect 402)"
if [ "$STATUS" != "402" ]; then echo "FAIL: teamMembers limit not enforced"; exit 1; fi
echo "PASS teamMembers limit enforced server-side"

# ── 4. cleanup: remove the fake accounts so the workspace stays usable ──
bun scripts/test-entitlements-seed.ts "$WS" --cleanup

echo "== ALL ENTITLEMENT TESTS PASSED =="
