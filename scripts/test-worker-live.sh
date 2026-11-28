#!/bin/bash
# Final combined verification: app + realtime + worker services together.
set -u
cd /home/z/my-project
export DATABASE_URL="file:/home/z/my-project/db/custom.db"

setsid bun run dev > /tmp/final2-dev.log 2>&1 &
for i in $(seq 1 45); do sleep 2; curl -sf --max-time 4 http://localhost:3000/api/health >/dev/null 2>&1 && break; done

( cd mini-services/realtime && exec bun --hot index.ts > /tmp/final2-realtime.log 2>&1 & )
( cd mini-services/worker && exec bun index.ts > /tmp/final2-worker.log 2>&1 & )
sleep 8

echo "=== health + first realtime emit (cron tick emits worker:tick, realtime.ok turns true) ==="
CRON=$(grep '^CRON_SECRET=' .env | cut -d= -f2- | tr -d '"' | tr -d "'")
curl -s -X POST http://localhost:3000/api/cron/tick -H "x-cron-secret: $CRON" >/dev/null
sleep 1
curl -s http://localhost:3000/api/health | python3 -c "
import sys, json
d = json.load(sys.stdin)
print('status:', d['status'], '| deps:', d['dependencies'])
print('storage:', d['storage'])
print('queue:', d['queue'])
print('worker lastTick:', d['worker']['lastTick'])
assert d['dependencies']['realtime'] is True, 'realtime must be ok after the first emit'
assert d['worker']['lastTick'], 'worker must have ticked'
print('PASS health shows realtime + worker alive')
"

echo "=== worker drains an enqueued job within one tick (seeded via Prisma, drained by the 15s worker) ==="
JAR=/tmp/w-jar.txt; rm -f $JAR
curl -s -c $JAR -X POST http://localhost:3000/api/auth/signup -H 'content-type: application/json' \
  -d "{\"email\":\"wk$RANDOM@sellora.test\",\"password\":\"TestPass!123\",\"name\":\"Worker Test\"}" >/dev/null
WS=$(curl -s -b $JAR -X POST http://localhost:3000/api/workspaces -H 'content-type: application/json' -d '{"name":"Worker WS"}' | python3 -c "import sys,json; print((json.load(sys.stdin).get('workspace') or {}).get('id',''))")
curl -s -b $JAR -X POST http://localhost:3000/api/integrations/sandbox-connect -H 'content-type: application/json' -d '{"platform":"instagram"}' >/dev/null
export DATABASE_URL="file:/home/z/my-project/db/custom.db"
export W_WS="$WS"
JOB_ID=$(bun - <<'TS'
import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
const acc = await p.socialAccount.findFirst({ where: { workspaceId: process.env.W_WS!, platform: 'instagram', status: 'connected' }, select: { id: true } })
if (!acc) { console.log('NOACCOUNT'); process.exit(0) }
const row = await p.job.create({ data: { type: 'analytics.pull', payload: { accountId: acc.id } as never, workspaceId: process.env.W_WS!, dedupeKey: `worker-final-test:${Date.now().toString(36)}`, maxAttempts: 2 } })
console.log(row.id)
await p.$disconnect()
TS
)
unset DATABASE_URL
echo "enqueued job: $JOB_ID"
if [ "$JOB_ID" = "NOACCOUNT" ]; then echo "no connected account (setup failed)"; exit 1; fi
sleep 22
export DATABASE_URL="file:/home/z/my-project/db/custom.db"
export W_JOB="$JOB_ID"
DONE=$(bun - <<'TS'
import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
const j = await p.job.findUnique({ where: { id: process.env.W_JOB! }, select: { status: true, result: true } })
console.log(JSON.stringify(j))
await p.$disconnect()
TS
)
unset DATABASE_URL
echo "job after worker tick: $(echo "$DONE" | head -c 240)"
echo "$DONE" | python3 -c "
import sys, json
j = json.loads(sys.stdin.read())
assert j and j.get('status') == 'succeeded', f'worker must have succeeded the job: {j}'
print('PASS worker drained the job (sandbox analytics pull honestly skipped, job succeeded)')
"

pkill -f 'next dev -p 3000' 2>/dev/null; pkill -f 'next-server' 2>/dev/null
echo "done"
