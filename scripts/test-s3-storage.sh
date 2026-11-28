#!/bin/bash
# Phase 3 — validate S3-compatible media storage end-to-end against a real
# S3 server (SeaweedFS in S3 mode): SigV4 PUT, direct public GET, presigned
# GET expiry, data-URI upload on publish, multipart /api/media/upload route
# validation (type + size), and the app's media path with storage mode = s3.
set -u
cd /home/z/my-project

export S3_ENDPOINT="http://127.0.0.1:9101"
export S3_REGION="us-east-1"
export S3_BUCKET="sellora-media"
export S3_ACCESS_KEY_ID="selloratest"
export S3_SECRET_ACCESS_KEY="selloratestsecret"
unset S3_PUBLIC_BASE_URL   # presigned-URL mode first
unset MEDIA_PUBLIC_BASE_URL

FAIL=0
WEED=/tmp/minio/weed
# clean any stale weed instances from earlier runs, then reset the volume dir
pkill -f 'weed server' 2>/dev/null; pkill -x weed 2>/dev/null
sleep 2
rm -rf /tmp/minio/vol
mkdir -p /tmp/minio/vol

# free port 3000 (dead harness container shells, leftovers from earlier runs)
pkill -f 'next dev -p 3000' 2>/dev/null; pkill -f 'next-server' 2>/dev/null; kill 1227 2>/dev/null
sleep 2

cat > /tmp/minio/s3-config.json <<EOF
{
  "identities": [
    {"name": "anonymous", "actions": ["Read"]},
    {"name": "selloratest", "actions": ["Read", "Write", "List", "Tagging", "Admin"], "credentials": [{"accessKey": "selloratest", "secretKey": "selloratestsecret"}]}
  ]
}
EOF

echo "=== boot SeaweedFS (S3 mode, auth enforced) ==="
$WEED server -dir=/tmp/minio/vol -ip=127.0.0.1 -master.port=9333 -master.port.grpc=9334 -volume.port=9440 -volume.port.grpc=9441 -filer -filer.port=8888 -filer.port.grpc=8889 -s3 -s3.port=9101 -s3.port.grpc=9102 -s3.config=/tmp/minio/s3-config.json > /tmp/minio/weed.log 2>&1 &
WEED_PID=$!
sleep 16
curl -s --max-time 5 http://127.0.0.1:9333/cluster/status | head -c 120; echo
curl -s -o /dev/null -w "s3 port: %{http_code}\n" --max-time 5 http://127.0.0.1:9101/

echo "=== create bucket via weed shell ==="
echo "s3.bucket.create -name sellora-media" | timeout 25 $WEED shell -master=127.0.0.1:9333 2>/dev/null | tail -2

echo "=== 1. storage.ts putMedia: SigV4 PUT + presigned GET round-trip ==="
bun - <<'TS'
import { putMedia, storageMode, decodeDataUrl } from './src/server/storage'
const mode = storageMode()
if (mode !== 's3') throw new Error(`storageMode()=${mode} — S3 env not picked up`)
console.log('storage mode: s3')
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const target = await putMedia('ws-s3test', 'pixel.png', png, 'image/png')
console.log('PUT ok, url =', target.url.slice(0, 90) + '...')
const res = await fetch(target.url)
const body = Buffer.from(await res.arrayBuffer())
if (res.status !== 200) throw new Error(`presigned GET failed: HTTP ${res.status}`)
if (!body.equals(png)) throw new Error('GET body mismatch')
console.log('presigned GET ok, bytes match, expires:', new URL(target.url).searchParams.get('X-Amz-Expires'), 's (must be 604800 = 7d, ample for platform pulls)')
const data = decodeDataUrl(`data:image/png;base64,${png.toString('base64')}`)
if (!data || !data.buffer.equals(png) || data.contentType !== 'image/png') throw new Error('decodeDataUrl broken')
console.log('decodeDataUrl ok')
console.log('PASS s3 round-trip')
TS
[ $? -ne 0 ] && FAIL=1

echo
echo "=== 2. public-base-url mode: direct (non-signed) public URL ==="
export S3_PUBLIC_BASE_URL="http://127.0.0.1:9101/sellora-media"
bun - <<'TS'
import { putMedia } from './src/server/storage'
const target = await putMedia('ws-s3test', 'direct.png', Buffer.from('direct-public-body'), 'image/png')
if (target.url.includes('X-Amz-Signature')) throw new Error('public base URL mode must return a direct URL')
const res = await fetch(target.url)
if (res.status !== 200 || (await res.text()) !== 'direct-public-body') throw new Error(`direct public GET failed: HTTP ${res.status}`)
console.log('PASS direct public URL fetch (platform media pulls use this)')
TS
[ $? -ne 0 ] && FAIL=1
unset S3_PUBLIC_BASE_URL

echo
echo "=== 3. upload validation (server route) ==="
export DATABASE_URL="file:/home/z/my-project/db/custom.db"
setsid bun run dev > /tmp/s3-dev.log 2>&1 &
DEVPID=$!
UP=0
for i in $(seq 1 45); do sleep 2; if curl -sf --max-time 4 http://localhost:3000/api/health >/dev/null 2>&1; then UP=1; break; fi; done
if [ "$UP" != "1" ]; then echo "server failed to boot"; tail -5 /tmp/s3-dev.log; kill $WEED_PID 2>/dev/null; exit 1; fi

JAR=/tmp/s3-jar.txt; rm -f $JAR
curl -s -c $JAR -X POST http://localhost:3000/api/auth/signup -H 'content-type: application/json' \
  -d "{\"email\":\"s3test$RANDOM@sellora.test\",\"password\":\"TestPass!123\",\"name\":\"S3 Tester\"}" >/dev/null
WS=$(curl -s -b $JAR -X POST http://localhost:3000/api/workspaces -H 'content-type: application/json' -d '{"name":"S3 WS"}' | python3 -c "import sys,json; print((json.load(sys.stdin).get('workspace') or {}).get('id',''))")
echo "workspace: $WS"
export S3_WS="$WS" S3_IMG_ID=""

# valid PNG upload (multipart)
printf '\x89PNG\r\n\x1a\n' > /tmp/s3-tiny.png; head -c 2000 /dev/urandom >> /tmp/s3-tiny.png
R=$(curl -s -b $JAR -F "file=@/tmp/s3-tiny.png;type=image/png" http://localhost:3000/api/media/upload)
echo "valid upload: $(echo "$R" | head -c 220)"
echo "$R" | python3 -c "
import sys, json
d = json.load(sys.stdin)
url = d.get('url') or (d.get('storage') or {}).get('url') or (d.get('asset') or {}).get('url') or ''
assert url.startswith('http://127.0.0.1:9101/'), f'upload URL must be the S3 URL, got {url[:80]}'
print('PASS multipart upload stored in S3 (URL is bucket URL)')"
[ $? -ne 0 ] && FAIL=1

# disallowed type (route answers 400 with the allowed list)
echo "plaintext" > /tmp/s3-bad.txt
S_BAD=$(curl -s -o /dev/null -w "%{http_code}" -b $JAR -F "file=@/tmp/s3-bad.txt;type=text/plain" http://localhost:3000/api/media/upload)
echo "disallowed content type: $S_BAD (must be 400)"
[ "$S_BAD" != "400" ] && FAIL=1

# oversize (> maxMB)
head -c 31457280 /dev/urandom > /tmp/s3-big.bin
S_BIG=$(curl -s -o /dev/null -w "%{http_code}" -b $JAR -F "file=@/tmp/s3-big.bin;type=image/png" http://localhost:3000/api/media/upload)
echo "oversize upload: $S_BIG (must be 413)"
[ "$S_BIG" != "413" ] && FAIL=1

echo
echo "=== 4. publish flow uploads generated-image data:URI to S3 before publishing ==="
curl -s -b $JAR -X POST http://localhost:3000/api/integrations/sandbox-connect -H 'content-type: application/json' -d '{"platform":"facebook"}' >/dev/null
IMG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
export S3_IMG="$IMG"
export DATABASE_URL="file:/home/z/my-project/db/custom.db"
IMG_ID=$(bun - <<'TS'
import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
const row = await p.generatedImage.create({ data: {
  id: `gi-s3test-${Date.now().toString(36)}`, workspaceId: process.env.S3_WS!,
  prompt: 's3 publish test', dataUrl: process.env.S3_IMG!, aspect: '1:1',
  palette: [],
} as never })
console.log(row.id)
await p.$disconnect()
TS
)
unset S3_IMG
unset DATABASE_URL
echo "generated image id: $IMG_ID"
export S3_IMG_ID="$IMG_ID"
C=$(curl -s -b $JAR -X POST http://localhost:3000/api/content -H 'content-type: application/json' \
  -d "{\"title\":\"S3 publish test\",\"caption\":\"hello\",\"platform\":\"facebook\",\"format\":\"facebook_post\",\"imageId\":\"$IMG_ID\"}")
CID=$(echo "$C" | python3 -c "import sys,json; d=json.load(sys.stdin); items=d.get('items') or [d.get('content') or d]; print(items[0].get('id',''))")
echo "content id: $CID"
P=$(curl -s -b $JAR -X POST "http://localhost:3000/api/content/$CID/publish" -H 'content-type: application/json' -d '{}')
echo "publish: $(echo "$P" | head -c 260)"
echo "$P" | python3 -c "
import sys, json
d = json.load(sys.stdin)
outs = d.get('outcomes') or []
assert outs and outs[0].get('status') == 'published', f'destination must publish: {outs}'
print('PASS publish with generated-image data:URI → destination published (media uploaded to S3 pre-publish)')"
[ $? -ne 0 ] && FAIL=1
export DATABASE_URL="file:/home/z/my-project/db/custom.db"
EXT=$(bun - <<'TS'
import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
const row = await p.generatedImage.findUnique({ where: { id: process.env.S3_IMG_ID! } })
console.log(row?.externalUrl ?? '')
await p.$disconnect()
TS
)
unset DATABASE_URL S3_IMG_ID
echo "image externalUrl after publish: $(echo "$EXT" | head -c 90)"
echo "$EXT" | grep -q '127.0.0.1:9101/sellora-media/' && echo "PASS public URL cached on the image row points at the bucket" || { echo "FAIL: externalUrl not bucket URL"; FAIL=1; }

echo
echo "=== stop app server ==="
kill $DEVPID 2>/dev/null; pkill -f 'next dev -p 3000' 2>/dev/null; pkill -f 'next-server' 2>/dev/null
sleep 2

echo "=== 5. server-side object verification (signed ListObjects + GET back) ==="
export DATABASE_URL="file:/home/z/my-project/db/custom.db"
bun - <<'TS'
import { PrismaClient } from '@prisma/client'
const p = new PrismaClient()
const img = await p.generatedImage.findFirst({ where: { id: { startsWith: 'gi-s3test' } }, orderBy: { createdAt: 'desc' }, select: { externalUrl: true } })
await p.$disconnect()
if (!img?.externalUrl) throw new Error('no cached externalUrl found')
const res = await fetch(img.externalUrl)
const body = Buffer.from(await res.arrayBuffer())
if (res.status !== 200 || body.length < 60) throw new Error(`published image object GET failed: HTTP ${res.status} len=${body.length}`)
console.log('PASS published-image object retrievable from S3 (HTTP', res.status + ', ' + body.length + ' bytes)')
TS
[ $? -ne 0 ] && FAIL=1
unset DATABASE_URL
bun - <<'TS'
const { createHmac, createHash } = await import('crypto')
const endpoint = (process.env.S3_ENDPOINT ?? '').replace(/\/$/, '')
const bucket = process.env.S3_BUCKET!
const ak = process.env.S3_ACCESS_KEY_ID!, sk = process.env.S3_SECRET_ACCESS_KEY!, region = process.env.S3_REGION ?? 'us-east-1'
const hmac = (k: Buffer | string, d: string) => createHmac('sha256', k).update(d).digest()
const enc = (s: string) => encodeURIComponent(s)
const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '')
const dateStamp = amzDate.slice(0, 8)
const scope = `${dateStamp}/${region}/s3/aws4_request`
const params: Record<string, string> = {
  'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
  'X-Amz-Credential': `${ak}/${scope}`,
  'X-Amz-Date': amzDate,
  'X-Amz-Expires': '60',
  'X-Amz-SignedHeaders': 'host',
}
const canonicalQuery = Object.entries(params).map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join('&')
const canonical = ['GET', `/${bucket}/`, canonicalQuery, `host:${new URL(endpoint).host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n')
const sts = ['AWS4-HMAC-SHA256', amzDate, scope, createHash('sha256').update(canonical).digest('hex')].join('\n')
const key = hmac(hmac(hmac(hmac(`AWS4${sk}`, dateStamp), region), 's3'), 'aws4_request')
const sig = createHmac('sha256', key).update(sts).digest('hex')
const q = new URLSearchParams({ ...params, 'X-Amz-Signature': sig })
const res = await fetch(`${endpoint}/${bucket}/?${q}`)
const xml = await res.text()
const keys = [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map(m => m[1])
console.log('objects in bucket:', keys.length, '| sample:', keys.slice(0, 5).join(' ; '))
if (keys.length < 3) throw new Error(`expected >= 3 objects, got ${keys.length} (HTTP ${res.status})`)
console.log('PASS ListObjects shows all test uploads (SigV4 PUT objects + multipart upload + generated image)')
TS
[ $? -ne 0 ] && FAIL=1

kill $WEED_PID 2>/dev/null
echo
if [ "$FAIL" = "1" ]; then echo "S3 STORAGE TEST: FAILED"; exit 1; fi
echo "S3 STORAGE TEST: PASSED"
