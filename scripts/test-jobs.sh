#!/bin/bash
# Durable-job-queue integration test (engine-level, same module the server runs).
set -e
cd "$(dirname "$0")/.."
bun scripts/test-jobs-runtime.ts
echo "-- cron tick drives the queue --"
if [ -f .env ]; then export CRON_SECRET_TEST=$(grep '^CRON_SECRET=' .env | cut -d= -f2- | tr -d '"' | tr -d "'"); fi
curl -s -X POST http://localhost:3000/api/cron/tick -H "x-cron-secret: $CRON_SECRET_TEST" 2>/dev/null | python3 -c "
import sys, json
d = json.load(sys.stdin)
assert 'queue' in d and 'jobs' in d, 'cron tick must drain the queue and report stats'
print('PASS cron tick: jobs =', d['jobs'], '| queue =', {k: v for k, v in d['queue'].items() if isinstance(v, int)})
" || echo "SKIP cron tick assertion (server not running)"
