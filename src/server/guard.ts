import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser, getApiKeyPrincipal, type SessionUser } from './auth'
import { PRESET_ROLES, type Role } from '@/lib/aim/saas-types'

// ─── JSON helpers ────────────────────────────────────────────────────────────

export const ok = <T>(data: T, init?: ResponseInit) => NextResponse.json(data, init)
export const fail = (status: number, error: string, extra?: Record<string, unknown>) =>
  NextResponse.json({ error, ...extra }, { status })

// ─── Role resolution (presets in code + custom roles in DB) ──────────────────

export async function resolveRoleFor(workspaceId: string, roleId: string): Promise<Role | undefined> {
  const preset = PRESET_ROLES.find(r => r.id === roleId)
  if (preset) return preset
  const custom = await db.role.findFirst({ where: { id: roleId, workspaceId } })
  if (!custom) return undefined
  return {
    id: custom.id, name: custom.name, description: custom.description,
    permissions: (custom.permissions ?? []) as string[], preset: false, system: custom.system,
  }
}

// ─── Request context: the 5-layer authorization chain ────────────────────────
// 1. authenticate (session cookie)  2. workspace membership  3. role
// 4. permission  5. resource scoping (assigned-only members)

export interface Ctx {
  user: SessionUser
  workspaceId: string
  member: { id: string; roleId: string; status: string; assignedOnly: boolean }
  role: Role
  can: (permission: string) => boolean
}

type GuardResult = { ctx: Ctx } | { response: NextResponse }

export async function guard(req: Request, permission?: string, workspaceId?: string): Promise<GuardResult> {
  // layer 0 — API key principal (machine access, scopes act as permissions)
  const apiKeyPrincipal = await getApiKeyPrincipal(req)
  if (apiKeyPrincipal) {
    if (permission && !apiKeyPrincipal.scopes.includes(permission) && !apiKeyPrincipal.scopes.includes('*')) {
      return { response: await denied(apiKeyPrincipal.workspaceId, { id: 'api-key', name: 'API key' }, permission, 'API key missing scope') }
    }
    const ctx: Ctx = {
      user: {
        id: 'api-key', email: 'api@sellora.ai', name: 'API key', avatarColor: '#8b5cf6', jobTitle: null,
        emailVerified: true, timezone: 'UTC', language: 'en', notifyPrefs: {}, twoFactorEnabled: false,
        sessionId: apiKeyPrincipal.keyId,
      },
      workspaceId: apiKeyPrincipal.workspaceId,
      member: { id: 'api-key', roleId: 'admin', status: 'active', assignedOnly: false },
      role: { id: 'api', name: 'API key', description: 'Machine access', permissions: apiKeyPrincipal.scopes },
      can: (p) => apiKeyPrincipal.scopes.includes(p) || apiKeyPrincipal.scopes.includes('*'),
    }
    return { ctx }
  }

  // layer 1 — session authentication
  const user = await getSessionUser(req)
  if (!user) return { response: fail(401, 'authentication_required') }

  // layer 2 — workspace membership (explicit workspaceId, else the user's active one)
  let wsId = workspaceId ?? null
  const membership = await db.membership.findFirst({
    where: { userId: user.id, status: 'active', ...(wsId ? { workspaceId: wsId } : {}) },
    orderBy: { joinedAt: 'asc' },
  })
  if (!membership) return { response: fail(403, 'not_a_workspace_member') }
  wsId = membership.workspaceId

  // layer 3 — role resolution
  const role = await resolveRoleFor(wsId, membership.roleId)
  if (!role) return { response: fail(403, 'role_not_found') }

  const ctx: Ctx = {
    user,
    workspaceId: wsId,
    member: { id: membership.id, roleId: membership.roleId, status: membership.status, assignedOnly: membership.assignedOnly },
    role,
    can: (p) => role.permissions.includes(p),
  }

  // layer 4 — permission check
  if (permission && !ctx.can(permission)) {
    return { response: await denied(wsId, user, permission, `Missing permission: ${permission}`) }
  }
  return { ctx }
}

async function denied(workspaceId: string, actor: { id: string; name: string }, permission: string, detail: string) {
  await writeAudit({
    workspaceId, actorId: actor.id, actorName: actor.name, actorType: 'user',
    category: 'security', action: 'Action denied', resource: permission, detail, result: 'denied',
  }).catch(() => {})
  return fail(403, 'permission_denied', { permission })
}

// ─── Audit (server-side, authoritative) ──────────────────────────────────────

export async function writeAudit(input: {
  workspaceId: string
  actorId: string
  actorName: string
  actorType?: 'user' | 'ai'
  aiAgent?: string
  category: string
  action: string
  resource: string
  detail?: string
  result?: 'success' | 'denied' | 'failure'
  req?: Request
}) {
  const dev = input.req ? deviceOf(input.req) : { browser: 'sellora-server', ip: 'internal' }
  await db.auditEvent.create({
    data: {
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      actorName: input.actorName,
      actorType: input.actorType ?? 'user',
      aiAgent: input.aiAgent,
      category: input.category,
      action: input.action,
      resource: input.resource,
      detail: input.detail,
      ip: dev.ip,
      device: dev.browser,
      result: input.result ?? 'success',
    },
  })
}

export function deviceOf(req: Request): { browser: string; ip: string } {
  const ua = req.headers.get('user-agent') ?? ''
  const browser = /Edg/.test(ua) ? 'Edge' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : 'Browser'
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  return { browser, ip }
}

// ─── Resource scoping for assigned-only members ──────────────────────────────

interface Assignable { assigneeId?: string | null }

/** Server-side scoping: restricted members only see resources assigned to them. */
export function scopeForAssignee<T extends Assignable>(ctx: Ctx, items: T[]): T[] {
  if (!ctx.member.assignedOnly) return items
  return items.filter(i => i.assigneeId === ctx.user.id)
}

// ─── Misc helpers ────────────────────────────────────────────────────────────

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return await req.json() as T
  } catch {
    return {} as T
  }
}

export const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
export const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
export const bool = (v: unknown, fallback = false): boolean => (typeof v === 'boolean' ? v : fallback)

export async function getWorkspaceOr404(ctx: Ctx) {
  const ws = await db.workspace.findUnique({ where: { id: ctx.workspaceId } })
  return ws
}

/** Load custom roles of one or more workspaces as Role[] (for client hydration). */
export async function customRolesOf(workspaceId: string | string[]): Promise<Role[]> {
  const rows = await db.role.findMany({ where: { workspaceId: Array.isArray(workspaceId) ? { in: workspaceId } : workspaceId } })
  return rows.map(r => ({
    id: r.id, name: r.name, description: r.description,
    permissions: (r.permissions ?? []) as string[], preset: false, system: r.system,
  }))
}
