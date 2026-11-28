#!/bin/bash
# Browser smoke: login, open workspace settings → Billing tab, verify the
# server-verified usage snapshot renders. Single call (server + browser).
set -u
cd /home/z/my-project
export DATABASE_URL="file:/home/z/my-project/db/custom.db"

setsid bun run dev > /tmp/browser-dev.log 2>&1 &
for i in $(seq 1 45); do sleep 2; curl -sf --max-time 4 http://localhost:3000/api/health >/dev/null 2>&1 && break; done
curl -s http://localhost:3000/api/health | head -c 60; echo

# fresh user + session via API
EMAIL="browsersmoke$RANDOM@sellora.test"
curl -s -c /tmp/browser-jar.txt -X POST http://localhost:3000/api/auth/signup -H 'content-type: application/json' \
  -d "{\"email\":\"$EMAIL\",\"password\":\"TestPass!123\",\"name\":\"Browser Smoke\"}" >/dev/null
WS=$(curl -s -b /tmp/browser-jar.txt -X POST http://localhost:3000/api/workspaces -H 'content-type: application/json' -d '{"name":"Browser WS"}' | python3 -c "import sys,json; print((json.load(sys.stdin).get('workspace') or {}).get('id',''))")
SESSION=$(grep sellora_session /tmp/browser-jar.txt | awk '{print $NF}')
echo "session: ${SESSION:0:20}… ws: $WS"

agent-browser close 2>/dev/null
agent-browser open "http://localhost:3000/#/" 2>&1 | tail -1
agent-browser cookies set sellora_session "$SESSION" 2>&1 | tail -1
agent-browser open "http://localhost:3000/#/workspace/settings" 2>&1 | tail -1
agent-browser wait --load networkidle 2>&1 | tail -1
sleep 2
agent-browser snapshot -i -c 2>&1 | head -30
echo "--- billing tab text check ---"
agent-browser find text "Billing" click 2>&1 | tail -1
sleep 2
BODY=$(agent-browser snapshot -c 2>&1)
echo "$BODY" | grep -qi 'server-verified usage' && echo "PASS billing tab shows Server-verified usage snapshot" || { echo "snapshot excerpt:"; echo "$BODY" | head -20; }
echo "$BODY" | grep -qiE 'connected accounts' && echo "PASS usage labels render" || true
agent-browser errors 2>&1 | tail -3
agent-browser close 2>/dev/null
pkill -f 'next dev -p 3000' 2>/dev/null; pkill -f 'next-server' 2>/dev/null
echo done
