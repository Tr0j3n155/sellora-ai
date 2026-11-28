import { createServer } from 'http'
import { Server } from 'socket.io'
import { Database } from 'bun:sqlite'
import { createHash } from 'crypto'

// ─── Sellora realtime service ───────────────────────────────────────────────
// socket.io (port 3003, path '/') — browsers connect through the Caddy gateway
// with their normal session cookie. Plain HTTP (port 3004) — server-to-server
// emit endpoint for the Next.js API (cron worker, webhooks, mutations).

const WS_PORT = Number(process.env.REALTIME_PORT ?? 3003)
const EMIT_PORT = Number(process.env.REALTIME_EMIT_PORT ?? 3004)
const DB_PATH = (process.env.DATABASE_URL ?? 'file:/home/z/my-project/db/custom.db').replace(/^file:/, '')

// load root .env so secrets stay in one place (mini-service has no .env of its own)
const rootEnv: Record<string, string> = {}
try {
  const text = await Bun.file(new URL('../../.env', import.meta.url)).text()
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) rootEnv[m[1]] = m[2]
  }
} catch { /* no .env — sandbox open mode */ }
const SECRET = process.env.REALTIME_SECRET ?? rootEnv.REALTIME_SECRET ?? ''

const sq = new Database(DB_PATH, { readonly: true })
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

function parseCookie(header: string | undefined, name: string): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return null
}

/** Resolve the sellora session cookie → user + memberships. */
function resolveSession(cookieHeader: string | undefined): { userId: string; workspaceId: string; memberships: { workspaceId: string; memberId: string; assignedOnly: boolean }[] } | null {
  const token = parseCookie(cookieHeader, 'sellora_session')
  if (!token) return null
  const row = sq.query(`SELECT userId, expiresAt, revoked FROM Session WHERE tokenHash = ?`).get(sha256(token)) as
    | { userId: string; expiresAt: string; revoked: number }
    | null
  if (!row || row.revoked || new Date(row.expiresAt).getTime() < Date.now()) return null
  const members = sq
    .query(`SELECT workspaceId, id, assignedOnly FROM Membership WHERE userId = ? AND status = 'active'`)
    .all(row.userId) as { workspaceId: string; id: string; assignedOnly: number }[]
  if (!members.length) return null
  return {
    userId: row.userId,
    workspaceId: members[0].workspaceId,
    memberships: members.map(m => ({ workspaceId: m.workspaceId, memberId: m.id, assignedOnly: !!m.assignedOnly })),
  }
}

const httpServer = createServer()
const io = new Server(httpServer, {
  path: '/',
  cors: { origin: '*', methods: ['GET', 'POST'] },
  pingTimeout: 60000,
  pingInterval: 25000,
})

io.on('connection', socket => {
  const auth = resolveSession(socket.handshake.headers.cookie)
  if (!auth) {
    socket.emit('auth_error', { reason: 'unauthenticated' })
    return
  }
  let currentWs: string | null = null

  const join = (workspaceId: string) => {
    const member = auth.memberships.find(m => m.workspaceId === workspaceId)
    if (!member) { socket.emit('auth_error', { reason: 'not_a_member' }); return }
    if (currentWs) socket.leave(`ws:${currentWs}`)
    currentWs = workspaceId
    socket.join(`ws:${workspaceId}`)
    socket.emit('granted', {
      workspaceId,
      userId: auth.userId,
      memberId: member.memberId,
      assignedOnly: member.assignedOnly,
    })
  }

  join(auth.workspaceId)
  socket.on('switch', (workspaceId: string) => { if (typeof workspaceId === 'string') join(workspaceId) })
  socket.on('ping', () => socket.emit('pong', { t: Date.now() }))
})

// ─── Emit endpoint (server-to-server only) ──────────────────────────────────

function deliver(body: { workspaceId?: string; event?: string; payload?: unknown; at?: string }) {
  if (!body.workspaceId || !body.event) return Response.json({ error: 'workspaceId_and_event_required' }, { status: 400 })
  const envelope = { event: body.event, payload: body.payload, at: body.at ?? new Date().toISOString() }
  io.to(`ws:${body.workspaceId}`).emit('event', envelope)
  return Response.json({ ok: true, room: `ws:${body.workspaceId}`, event: body.event, clients: io.engine.clientsCount })
}

Bun.serve({
  port: EMIT_PORT,
  async fetch(req) {
    const url = new URL(req.url)
    if (url.pathname === '/health') return Response.json({ ok: true, clients: io.engine.clientsCount })
    if (url.pathname !== '/emit') return Response.json({ error: 'not_found' }, { status: 404 })
    const body = (await req.json().catch(() => ({}))) as { secret?: string; workspaceId?: string; event?: string; payload?: unknown; at?: string }
    if (SECRET && body.secret !== SECRET) return Response.json({ error: 'unauthorized' }, { status: 401 })
    return deliver(body)
  },
})

httpServer.listen(WS_PORT, () => console.log(`[realtime] socket.io on :${WS_PORT}, emit endpoint on :${EMIT_PORT}`))
