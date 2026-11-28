'use client'

// ─── Sellora AI · SaaS layer store (production backend-backed) ───────────────
// Authentication, sessions, workspaces, members, roles, granular permissions,
// invitations, audit log, billing and API keys now live in the database and are
// served by /api routes. This store is the client mirror: it hydrates from the
// server, applies optimistic updates, and the server re-authorizes every call
// (session → membership → role → permission → resource scope).
// The marketing domain stays in useAim (one active workspace slice); switching
// workspaces loads that workspace's server snapshot for complete isolation.

import { create } from 'zustand'
import { api, ApiError } from './api'
import type {
  ApiKey, AuditCategory, AuditEvent, AuthStatus, Invitation, LoginEvent,
  PlanId, Role, SaasUser, Subscription, UserSession, Workspace, WorkspaceMember,
} from './saas-types'
import { PLANS, PRESET_ROLES, resolveRole } from './saas-types'

export interface WorkspaceInput {
  name: string; businessName: string; industry: string; country: string
  currency: string; timezone: string; website: string; description: string
}

export interface OnboardingExtras {
  products?: { name: string; price: string; category: string }[]
  profile?: { targetAudience?: string; brandVoice?: string; goals?: string[] }
  aiConfig?: { autonomy?: string }
  invites?: { email: string; name: string; role: string }[]
  socials?: string[]
}

interface SaasState {
  // data (server mirror)
  users: SaasUser[]
  workspaces: Workspace[]
  members: WorkspaceMember[]
  invitations: Invitation[]
  sessions: UserSession[]
  loginHistory: LoginEvent[]
  audit: AuditEvent[]
  apiKeys: ApiKey[]
  subscriptions: Subscription[]

  // auth
  authStatus: AuthStatus
  hydrated: boolean
  switching: boolean
  currentUserId: string | null
  currentWorkspaceId: string | null
  pendingTwoFactorUserId: string | null // holds the HMAC pending token
  authError: string | null
  authNotice: string | null
  pendingResetEmail: string | null

  // ── selectors ──
  currentUser: () => SaasUser | undefined
  currentWorkspace: () => Workspace | undefined
  currentMember: () => WorkspaceMember | undefined
  memberRole: (member: WorkspaceMember) => Role | undefined
  workspacesOf: (userId: string) => Workspace[]
  membersOf: (workspaceId: string) => WorkspaceMember[]
  can: (permission: string) => boolean
  isOwner: () => boolean
  myMembershipOf: (workspaceId: string) => WorkspaceMember | undefined
  subscriptionOf: (workspaceId: string) => Subscription

  // ── auth ──
  login: (email: string, password: string, remember: boolean) => Promise<{ ok: boolean; needs2FA?: boolean; error?: string }>
  confirmTwoFactor: (code: string) => Promise<{ ok: boolean; error?: string }>
  signup: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  verifyEmail: (code: string) => Promise<void>
  resendVerification: () => Promise<void>
  requestPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>
  resetPassword: (token: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>
  changePassword: (current: string, next: string) => Promise<{ ok: boolean; error?: string }>
  logout: (allDevices?: boolean) => Promise<void>
  revokeSession: (id: string) => Promise<void>
  simulateSessionExpiry: () => void
  setAuthNotice: (n: string | null) => void

  // ── profile ──
  updateUserProfile: (patch: Partial<Pick<SaasUser, 'name' | 'timezone' | 'language' | 'notifications' | 'avatarColor' | 'jobTitle'>>) => Promise<void>

  // ── two factor ──
  beginTwoFactorSetup: () => Promise<{ secret: string; recoveryCodes: string[]; otpauthUri: string } | null>
  confirmTwoFactorSetup: (code: string) => Promise<boolean>
  disableTwoFactor: (password: string) => Promise<{ ok: boolean; error?: string }>

  // ── workspaces ──
  switchWorkspace: (workspaceId: string) => Promise<boolean>
  createWorkspace: (input: WorkspaceInput, extras?: OnboardingExtras) => Promise<Workspace | null>
  updateWorkspace: (workspaceId: string, patch: Partial<Pick<Workspace, 'name' | 'businessName' | 'industry' | 'country' | 'currency' | 'timezone' | 'website' | 'description' | 'brandColor'>>) => Promise<boolean>
  deleteWorkspace: (workspaceId: string) => Promise<boolean>

  // ── members & invitations ──
  inviteMember: (workspaceId: string, input: { email: string; name: string; roleId: string }) => Promise<{ ok: boolean; error?: string }>
  acceptInvitation: (token: string, password?: string) => Promise<{ ok: boolean; error?: string; workspaceName?: string }>
  simulateInvitationAccept: (invitationId: string) => Promise<{ ok: boolean; error?: string }>
  revokeInvitation: (id: string) => Promise<void>
  resendInvitation: (id: string) => Promise<void>
  updateMember: (memberId: string, patch: Partial<Pick<WorkspaceMember, 'roleId' | 'status' | 'assignedOnly'>>) => Promise<{ ok: boolean; error?: string }>
  removeMember: (memberId: string) => Promise<{ ok: boolean; error?: string }>

  // ── roles ──
  createRole: (workspaceId: string, input: { name: string; description: string; permissions: string[] }) => Promise<{ ok: boolean; error?: string; role?: Role }>
  updateRole: (workspaceId: string, roleId: string, input: { name: string; description: string; permissions: string[] }) => Promise<{ ok: boolean; error?: string }>
  deleteRole: (workspaceId: string, roleId: string) => Promise<{ ok: boolean; error?: string }>

  // ── assignments ──
  setAssignee: (resourceType: 'customer' | 'conversation' | 'content' | 'campaign', resourceId: string, userId: string | null) => Promise<boolean>
  assigneeName: (userId: string | null | undefined) => string | undefined

  // ── billing & api ──
  changePlan: (workspaceId: string, plan: PlanId) => Promise<boolean>
  createApiKey: (workspaceId: string, name: string, scopes: string[]) => Promise<{ ok: boolean; error?: string; secret?: string }>
  revokeApiKey: (id: string) => Promise<boolean>

  // ── guards & audit ──
  requirePermission: (permission: string, action: string, resource?: string) => boolean
  logAudit: (input: { category: AuditCategory; action: string; resource: string; detail?: string; result?: 'success' | 'denied' | 'failure'; actorType?: 'user' | 'ai' }) => void
  logAiAction: (action: string, resource: string, detail?: string, result?: 'success' | 'denied' | 'failure') => void
}

// ─── helpers ─────────────────────────────────────────────────────────────────

const DIRECTORY_DEFAULTS = {
  password: '', emailVerified: false, timezone: 'Asia/Dubai', language: 'en' as const,
  notifications: { productUpdates: true, approvals: true, dailyDigest: false, mentions: true, channel: 'both' as const },
  twoFactor: { enabled: false, method: 'authenticator_app' as const, recoveryCodes: [] as string[] },
}

function directoryToSaasUser(d: { id: string; name: string; email: string; avatarColor: string; jobTitle?: string }): SaasUser {
  return { ...DIRECTORY_DEFAULTS, id: d.id, name: d.name, email: d.email, avatarColor: d.avatarColor, jobTitle: d.jobTitle, createdAt: new Date(0).toISOString() }
}

function localAudit(st: SaasState, input: { category: AuditCategory; action: string; resource: string; detail?: string; result?: 'success' | 'denied' | 'failure'; actorType?: 'user' | 'ai' }): AuditEvent {
  const user = st.currentUser()
  const isAi = input.actorType === 'ai'
  return {
    id: `aud-local-${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: st.currentWorkspaceId ?? 'global',
    actorId: isAi ? 'ai' : user?.id ?? 'anonymous',
    actorName: isAi ? 'Aimee (AI Employee)' : user?.name ?? 'Anonymous',
    actorType: input.actorType ?? 'user',
    aiAgent: isAi ? 'Aimee' : undefined,
    category: input.category, action: input.action, resource: input.resource, detail: input.detail,
    ip: isAi ? 'internal' : '—', device: isAi ? 'sellora-ai-runtime' : typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 40) : 'Browser',
    timestamp: new Date().toISOString(), result: input.result ?? 'success',
  }
}

function deniedEvent(permission: string, action: string) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('aim-denied', { detail: { permission, action } }))
}

export const useSaas = create<SaasState>((set, get) => ({
  users: [], workspaces: [], members: [], invitations: [], sessions: [], loginHistory: [],
  audit: [], apiKeys: [], subscriptions: [],

  authStatus: 'unauthenticated',
  hydrated: false,
  switching: false,
  currentUserId: null,
  currentWorkspaceId: null,
  pendingTwoFactorUserId: null,
  authError: null,
  authNotice: null,
  pendingResetEmail: null,

  // ── selectors ────────────────────────────────────────────────────────────
  currentUser: () => get().users.find(u => u.id === get().currentUserId),
  currentWorkspace: () => get().workspaces.find(w => w.id === get().currentWorkspaceId),
  currentMember: () => {
    const s = get()
    if (!s.currentUserId || !s.currentWorkspaceId) return undefined
    return s.members.find(m => m.userId === s.currentUserId && m.workspaceId === s.currentWorkspaceId)
  },
  memberRole: (member) => {
    const ws = get().workspaces.find(w => w.id === member.workspaceId)
    if (!ws) return undefined
    return resolveRole(member.roleId, ws)
  },
  workspacesOf: (userId) => {
    const s = get()
    const ids = new Set(s.members.filter(m => m.userId === userId && m.status === 'active').map(m => m.workspaceId))
    return s.workspaces.filter(w => ids.has(w.id))
  },
  membersOf: (workspaceId) => get().members.filter(m => m.workspaceId === workspaceId),
  isOwner: () => get().currentMember()?.roleId === 'owner',
  myMembershipOf: (workspaceId) => {
    const s = get()
    return s.members.find(m => m.userId === s.currentUserId && m.workspaceId === workspaceId)
  },
  can: (permission) => {
    const s = get()
    if (s.authStatus !== 'authenticated') return false
    const member = s.currentMember()
    if (!member) return false
    if (member.status !== 'active') return false
    const ws = s.currentWorkspace()
    if (!ws) return false
    if (member.roleId === 'owner') return true
    const role = s.memberRole(member)
    if (!role) return false
    return role.permissions.includes(permission)
  },
  subscriptionOf: (workspaceId) => get().subscriptions.find(s => s.workspaceId === workspaceId) ?? {
    workspaceId, plan: 'starter', status: 'trialing', currency: 'USD',
    renewalDate: new Date(Date.now() + 14 * 864e5).toISOString(),
    usage: { aiActions: 0, messages: 0, posts: 0 }, invoices: [],
  },

  // ── audit (client mirror; the server records the authoritative trail) ────
  logAudit: (input) => set(st => ({ audit: [localAudit(st, input), ...st.audit].slice(0, 400) })),
  logAiAction: (action, resource, detail, result) =>
    get().logAudit({ category: 'ai', action, resource, detail, result, actorType: 'ai' }),

  // ── guards ───────────────────────────────────────────────────────────────
  requirePermission: (permission, action, resource) => {
    const s = get()
    if (s.can(permission)) return true
    set(st => ({ audit: [localAudit(st, { category: 'security', action: `${action} denied`, resource: resource ?? '—', detail: `Missing permission: ${permission}`, result: 'denied' }), ...st.audit].slice(0, 400) }))
    deniedEvent(permission, action)
    return false
  },

  // ── auth ─────────────────────────────────────────────────────────────────
  login: async (email, password, remember) => {
    set({ authError: null, authStatus: 'authenticating' })
    try {
      const res = await api<{ ok: boolean; needs2FA?: boolean; pendingToken?: string; workspaceId?: string | null }>('/api/auth/login', { method: 'POST', body: { email, password, remember } })
      if (res.needs2FA) {
        set({ pendingTwoFactorUserId: res.pendingToken ?? 'pending' })
        return { ok: true, needs2FA: true }
      }
      await bootstrap(set, get, res.workspaceId ?? undefined)
      return { ok: true }
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Could not sign in. Try again.'
      set({ authStatus: 'unauthenticated', authError: msg })
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'invalid' : 'network' }
    }
  },

  confirmTwoFactor: async (code) => {
    const pendingToken = get().pendingTwoFactorUserId
    if (!pendingToken) return { ok: false, error: 'no_pending' }
    set({ authStatus: 'authenticating' })
    try {
      const res = await api<{ ok: boolean; workspaceId?: string | null }>('/api/auth/2fa', { method: 'POST', body: { action: 'confirm_login', pendingToken, code } })
      set({ pendingTwoFactorUserId: null })
      await bootstrap(set, get, res.workspaceId ?? undefined)
      return { ok: true }
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Verification failed.'
      set({ authStatus: 'unauthenticated', authError: msg })
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'invalid_code' : 'network' }
    }
  },

  signup: async (name, email, password) => {
    set({ authError: null, authStatus: 'authenticating' })
    try {
      const res = await api<{ ok: boolean; devVerificationCode?: string }>('/api/auth/signup', { method: 'POST', body: { name, email, password } })
      await bootstrap(set, get)
      set({ authNotice: res.devVerificationCode ? `Demo inbox: your email verification code is ${res.devVerificationCode} (no SMTP in this environment).` : null })
      return { ok: true }
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Could not create the account.'
      const code = e instanceof ApiError ? e.code ?? 'error' : 'network'
      set({ authStatus: 'unauthenticated', authError: msg })
      return { ok: false, error: code === 'exists' ? 'exists' : code }
    }
  },

  verifyEmail: async (code) => {
    try {
      await api('/api/profile', { method: 'POST', body: { code } })
      set(st => ({ users: st.users.map(u => u.id === st.currentUserId ? { ...u, emailVerified: true } : u), authError: null }))
      get().logAudit({ category: 'security', action: 'Email verified', resource: get().currentUser()?.email ?? '—' })
    } catch (e) {
      set({ authError: e instanceof ApiError ? e.message : 'Verification failed.' })
    }
  },

  resendVerification: async () => {
    const user = get().currentUser()
    if (user) get().logAudit({ category: 'security', action: 'Verification email resent', resource: user.email })
  },

  requestPasswordReset: async (email) => {
    set({ authStatus: 'authenticating' })
    try {
      const res = await api<{ ok: boolean; devResetToken?: string }>('/api/auth/password', { method: 'POST', body: { action: 'request_reset', email } })
      set({ authStatus: 'unauthenticated', pendingResetEmail: email.trim().toLowerCase(), authError: null, authNotice: res.devResetToken ? `Demo inbox: your reset token is ${res.devResetToken}` : 'If that email exists, a reset link is on its way.' })
      return { ok: true }
    } catch (e) {
      set({ authStatus: 'unauthenticated', authError: e instanceof ApiError ? e.message : 'Something went wrong.' })
      return { ok: false }
    }
  },

  resetPassword: async (token, newPassword) => {
    try {
      await api('/api/auth/password', { method: 'POST', body: { action: 'reset', token, newPassword } })
      set({ pendingResetEmail: null, authNotice: null })
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'invalid_token' : 'network' }
    }
  },

  changePassword: async (current, next) => {
    try {
      await api('/api/auth/password', { method: 'POST', body: { action: 'change', current, next } })
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'error' : 'network' }
    }
  },

  logout: async (allDevices) => {
    try {
      await api('/api/auth/logout', { method: 'POST', body: { allDevices } })
    } catch { /* cookie may already be gone */ }
    set({ authStatus: 'unauthenticated', currentUserId: null, currentWorkspaceId: null, pendingTwoFactorUserId: null, authError: null, authNotice: null })
    if (typeof window !== 'undefined') window.location.hash = ''
  },

  revokeSession: async (id) => {
    const target = get().sessions.find(x => x.id === id)
    try {
      await api('/api/auth/sessions', { method: 'POST', body: { action: 'revoke', id } })
      set(st => ({ sessions: st.sessions.filter(x => x.id !== id) }))
      get().logAudit({ category: 'security', action: 'Session revoked', resource: target ? `${target.device} (${target.location})` : id })
    } catch { /* keep UI consistent */ }
  },

  simulateSessionExpiry: () => {
    set({ authStatus: 'session_expired', authNotice: 'Your session has expired. Please sign in again.', currentUserId: null, currentWorkspaceId: null })
  },

  setAuthNotice: (n) => set({ authNotice: n }),

  updateUserProfile: async (patch) => {
    set(st => ({ users: st.users.map(u => u.id === st.currentUserId ? { ...u, ...patch } : u) }))
    try {
      await api('/api/profile', { method: 'PATCH', body: patch })
    } catch { /* optimistic; server-side failure surfaces on next boot */ }
  },

  // ── two factor ───────────────────────────────────────────────────────────
  beginTwoFactorSetup: async () => {
    const s = get()
    if (!s.isOwner() && !s.can('workspace.update')) return null
    try {
      return await api<{ secret: string; recoveryCodes: string[]; otpauthUri: string }>('/api/auth/2fa', { method: 'POST', body: { action: 'begin' } })
    } catch {
      return null
    }
  },
  confirmTwoFactorSetup: async (code) => {
    try {
      await api('/api/auth/2fa', { method: 'POST', body: { action: 'confirm', code } })
      set(st => ({ users: st.users.map(u => u.id === st.currentUserId ? { ...u, twoFactor: { ...u.twoFactor, enabled: true } } : u) }))
      get().logAudit({ category: 'security', action: 'Two-factor authentication enabled', resource: get().currentUser()?.email ?? '—' })
      return true
    } catch {
      return false
    }
  },
  disableTwoFactor: async (password) => {
    try {
      await api('/api/auth/2fa', { method: 'POST', body: { action: 'disable', password } })
      set(st => ({ users: st.users.map(u => u.id === st.currentUserId ? { ...u, twoFactor: { enabled: false, method: 'authenticator_app' as const, recoveryCodes: [] } } : u) }))
      get().logAudit({ category: 'security', action: 'Two-factor authentication disabled', resource: get().currentUser()?.email ?? '—' })
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof ApiError && e.code === 'wrong_current' ? 'wrong_current' : 'error' }
    }
  },

  // ── workspaces ───────────────────────────────────────────────────────────
  switchWorkspace: async (workspaceId) => {
    const s = get()
    const member = s.myMembershipOf(workspaceId)
    if (!member || member.status !== 'active') {
      get().logAudit({ category: 'workspace', action: 'Workspace switch denied', resource: workspaceId, detail: 'Not a member of this workspace', result: 'denied' })
      return false
    }
    const alreadyLive = s.currentWorkspaceId === workspaceId && isLiveSlice(workspaceId)
    if (alreadyLive) {
      set({ currentWorkspaceId: workspaceId })
      useAim.setState({ selectedCustomerId: null, selectedConversationId: null, view: 'dashboard' })
      return true
    }
    set({ switching: true })
    const gen = ++dataFetchGen
    try {
      const data = await api<Record<string, unknown>>(`/api/workspaces/${workspaceId}/data`)
      if (gen !== dataFetchGen) return true // a newer switch superseded this one — discard
      hydrateAimFromSnapshot(data)
      set(st => ({
        currentWorkspaceId: workspaceId,
        switching: false,
        members: st.members.map(m => m.workspaceId === workspaceId && m.userId === st.currentUserId ? { ...m, lastActiveAt: new Date().toISOString() } : m),
      }))
      return true
    } catch {
      if (gen === dataFetchGen) set({ switching: false })
      deniedEvent('workspace.view', 'Open workspace')
      return false
    }
  },

  createWorkspace: async (input, extras) => {
    const s = get()
    const user = s.currentUser()
    if (!user) return null
    try {
      const res = await api<{ workspace: Workspace }>('/api/workspaces', {
        method: 'POST',
        body: {
          ...input,
          products: extras?.products ?? [],
          profile: extras?.profile ?? {},
          aiConfig: extras?.aiConfig ?? {},
          invites: (extras?.invites ?? []).map(i => ({ email: i.email, name: i.name, roleId: 'sales_agent' })),
          socials: extras?.socials ?? [],
        },
      })
      const ws = res.workspace
      set(st => ({ audit: [localAudit(st, { category: 'workspace', action: 'Workspace created', resource: ws.name, detail: `Industry: ${ws.industry} · ${ws.country}` }), ...st.audit].slice(0, 400) }))
      await refreshOrg(set, get)
      await get().switchWorkspace(ws.id)
      return ws
    } catch (e) {
      deniedEvent('workspace.create', 'Create workspace')
      void e
      return null
    }
  },

  updateWorkspace: async (workspaceId, patch) => {
    const s = get()
    if (s.currentWorkspaceId !== workspaceId) return false
    if (!s.requirePermission('workspace.update', 'Update workspace settings', s.currentWorkspace()?.name)) return false
    try {
      await api(`/api/workspaces/${workspaceId}`, { method: 'PATCH', body: patch })
      set(st => ({ workspaces: st.workspaces.map(w => w.id === workspaceId ? { ...w, ...patch } : w) }))
      return true
    } catch {
      deniedEvent('workspace.update', 'Update workspace settings')
      return false
    }
  },

  deleteWorkspace: async (workspaceId) => {
    const s = get()
    const ws = s.workspaces.find(w => w.id === workspaceId)
    if (!ws) return false
    if (s.currentWorkspaceId !== workspaceId) return false
    if (!s.isOwner()) { s.requirePermission('workspace.delete', 'Delete workspace', ws.name); return false }
    try {
      const res = await api<{ nextWorkspaceId: string | null }>(`/api/workspaces/${workspaceId}`, { method: 'DELETE' })
      await refreshOrg(set, get)
      const next = res.nextWorkspaceId
      set({ currentWorkspaceId: next })
      if (next) await get().switchWorkspace(next)
      return true
    } catch {
      deniedEvent('workspace.delete', 'Delete workspace')
      return false
    }
  },

  // ── members & invitations ────────────────────────────────────────────────
  inviteMember: async (workspaceId, input) => {
    const s = get()
    if (s.currentWorkspaceId !== workspaceId) return { ok: false, error: 'denied' }
    if (!s.requirePermission('members.invite', 'Invite member', input.email)) return { ok: false, error: 'denied' }
    try {
      const res = await api<{ invitation: Invitation }>(`/api/workspaces/${workspaceId}/members`, { method: 'POST', body: input })
      set(st => ({ invitations: [res.invitation, ...st.invitations] }))
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'denied' : 'network' }
    }
  },

  acceptInvitation: async (token, password) => {
    try {
      const res = await api<{ ok: boolean; workspaceName?: string }>('/api/invitations/accept', { method: 'POST', body: { token, password } })
      await bootstrap(set, get, undefined, true)
      return { ok: true, workspaceName: res.workspaceName }
    } catch (e) {
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'invalid_token' : 'network' }
    }
  },

  simulateInvitationAccept: async (invitationId) => {
    const inv = get().invitations.find(i => i.id === invitationId)
    if (!inv) return { ok: false, error: 'not_found' }
    const keepUser = get().currentUserId
    const result = await get().acceptInvitation(inv.token, 'demo1234')
    if (result.ok && keepUser) {
      // demo shortcut: the invited person joins, but the current user stays logged in
      await refreshOrg(set, get)
      set({ currentUserId: keepUser, currentWorkspaceId: get().currentWorkspaceId })
      await get().switchWorkspace(get().currentWorkspaceId ?? inv.workspaceId)
    }
    return result
  },

  revokeInvitation: async (id) => {
    const s = get()
    const inv = s.invitations.find(i => i.id === id)
    if (!inv) return
    if (!s.requirePermission('members.invite', 'Revoke invitation', inv.email)) return
    try {
      await api(`/api/invitations/${id}`, { method: 'POST', body: { action: 'revoke' } })
      set(st => ({ invitations: st.invitations.map(i => i.id === id ? { ...i, status: 'revoked' as const } : i) }))
    } catch { /* server state surfaces on refresh */ }
  },

  resendInvitation: async (id) => {
    const s = get()
    const inv = s.invitations.find(i => i.id === id)
    if (!inv) return
    if (!s.requirePermission('members.invite', 'Resend invitation', inv.email)) return
    try {
      const res = await api<{ invitation: Invitation }>(`/api/invitations/${id}`, { method: 'POST', body: { action: 'resend' } })
      set(st => ({ invitations: st.invitations.map(i => i.id === id ? res.invitation : i) }))
    } catch { /* noop */ }
  },

  updateMember: async (memberId, patch) => {
    const s = get()
    const member = s.members.find(m => m.id === memberId)
    if (!member || member.workspaceId !== s.currentWorkspaceId) return { ok: false, error: 'not_found' }
    if (member.roleId === 'owner' && (patch.roleId || patch.status === 'suspended' || patch.assignedOnly !== undefined))
      return { ok: false, error: 'owner_immutable' }
    if (!s.requirePermission('members.update', 'Update member', s.users.find(u => u.id === member.userId)?.name ?? memberId)) return { ok: false, error: 'denied' }
    const prevRole = s.memberRole(member)?.name
    set(st => ({ members: st.members.map(m => m.id === memberId ? { ...m, ...patch } : m) }))
    try {
      await api(`/api/members/${memberId}`, { method: 'PATCH', body: patch })
      if (patch.roleId && patch.roleId !== member.roleId) {
        const ws = s.workspaces.find(w => w.id === member.workspaceId)
        get().logAudit({ category: 'roles', action: 'Changed member role', resource: s.users.find(u => u.id === member.userId)?.name ?? memberId, detail: `${prevRole} → ${resolveRole(patch.roleId, ws!)?.name ?? patch.roleId}` })
      }
      if (patch.status) get().logAudit({ category: 'members', action: patch.status === 'suspended' ? 'Member suspended' : 'Member reactivated', resource: s.users.find(u => u.id === member.userId)?.name ?? memberId })
      if (patch.assignedOnly !== undefined) get().logAudit({ category: 'members', action: patch.assignedOnly ? 'Restricted member to assigned resources' : 'Removed assigned-only restriction', resource: s.users.find(u => u.id === member.userId)?.name ?? memberId })
      return { ok: true }
    } catch (e) {
      // revert optimistic patch on denial
      set(st => ({ members: st.members.map(m => m.id === memberId ? member : m) }))
      if (e instanceof ApiError && e.status === 403) deniedEvent('members.update', 'Update member')
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'denied' : 'network' }
    }
  },

  removeMember: async (memberId) => {
    const s = get()
    const member = s.members.find(m => m.id === memberId)
    if (!member || member.workspaceId !== s.currentWorkspaceId) return { ok: false, error: 'not_found' }
    if (member.roleId === 'owner') return { ok: false, error: 'owner_immutable' }
    if (!s.requirePermission('members.remove', 'Remove member', s.users.find(u => u.id === member.userId)?.name ?? memberId)) return { ok: false, error: 'denied' }
    try {
      await api(`/api/members/${memberId}`, { method: 'DELETE' })
      set(st => ({ members: st.members.filter(m => m.id !== memberId) }))
      get().logAudit({ category: 'members', action: 'Member removed', resource: s.users.find(u => u.id === member.userId)?.name ?? memberId })
      return { ok: true }
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) deniedEvent('members.remove', 'Remove member')
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'denied' : 'network' }
    }
  },

  // ── roles ────────────────────────────────────────────────────────────────
  createRole: async (workspaceId, input) => {
    const s = get()
    if (s.currentWorkspaceId !== workspaceId) return { ok: false, error: 'denied' }
    if (!s.requirePermission('roles.create', 'Create role', input.name)) return { ok: false, error: 'denied' }
    try {
      const res = await api<{ role: Role }>(`/api/workspaces/${workspaceId}/roles`, { method: 'POST', body: input })
      set(st => ({ workspaces: st.workspaces.map(w => w.id === workspaceId ? { ...w, customRoles: [...w.customRoles, res.role] } : w) }))
      get().logAudit({ category: 'roles', action: 'Created custom role', resource: input.name, detail: `${input.permissions.length} permissions granted` })
      return { ok: true, role: res.role }
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) deniedEvent('roles.create', 'Create role')
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'denied' : 'network' }
    }
  },

  updateRole: async (workspaceId, roleId, input) => {
    const s = get()
    if (s.currentWorkspaceId !== workspaceId) return { ok: false, error: 'denied' }
    if (!s.requirePermission('roles.update', 'Edit role', input.name)) return { ok: false, error: 'denied' }
    try {
      await api(`/api/roles/${roleId}`, { method: 'PATCH', body: input })
      set(st => ({ workspaces: st.workspaces.map(w => w.id === workspaceId ? { ...w, customRoles: w.customRoles.map(r => r.id === roleId ? { ...r, ...input, permissions: [...input.permissions] } : r) } : w) }))
      get().logAudit({ category: 'roles', action: 'Updated custom role', resource: input.name, detail: `${input.permissions.length} permissions granted` })
      return { ok: true }
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) deniedEvent('roles.update', 'Edit role')
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'denied' : 'network' }
    }
  },

  deleteRole: async (workspaceId, roleId) => {
    const s = get()
    if (s.currentWorkspaceId !== workspaceId) return { ok: false, error: 'denied' }
    if (!s.requirePermission('roles.delete', 'Delete role', roleId)) return { ok: false, error: 'denied' }
    if (s.members.some(m => m.workspaceId === workspaceId && m.roleId === roleId))
      return { ok: false, error: 'in_use' }
    try {
      await api(`/api/roles/${roleId}`, { method: 'DELETE' })
      set(st => ({ workspaces: st.workspaces.map(w => w.id === workspaceId ? { ...w, customRoles: w.customRoles.filter(r => r.id !== roleId) } : w) }))
      get().logAudit({ category: 'roles', action: 'Deleted custom role', resource: s.workspaces.find(w => w.id === workspaceId)?.customRoles.find(r => r.id === roleId)?.name ?? roleId })
      return { ok: true }
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) deniedEvent('roles.delete', 'Delete role')
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'denied' : 'network' }
    }
  },

  // ── assignments ──────────────────────────────────────────────────────────
  setAssignee: async (resourceType, resourceId, userId) => {
    const s = get()
    const perm = resourceType === 'customer' ? 'customers.update'
      : resourceType === 'conversation' ? 'conversations.assign'
      : resourceType === 'content' ? 'content.update' : 'ads.update'
    if (!s.requirePermission(perm, 'Assign resource', resourceId)) return false
    const by = s.currentUserId!
    const at = new Date().toISOString()
    useAim.setState(st => {
      const assign = <T extends { assigneeId?: string; assignedBy?: string; assignedAt?: string }>(x: T): T => ({ ...x, assigneeId: userId ?? undefined, assignedBy: userId ? by : undefined, assignedAt: userId ? at : undefined })
      switch (resourceType) {
        case 'customer': return { customers: st.customers.map(c => c.id === resourceId ? assign(c) : c) }
        case 'conversation': return { conversations: st.conversations.map(c => c.id === resourceId ? assign(c) : c) }
        case 'content': return { content: st.content.map(c => c.id === resourceId ? assign(c) : c) }
        default: return { campaigns: st.campaigns.map(c => c.id === resourceId ? assign(c) : c) }
      }
    })
    const assignee = userId ? s.users.find(u => u.id === userId)?.name : 'Unassigned'
    get().logAudit({ category: resourceType === 'customer' || resourceType === 'conversation' ? 'members' : 'content', action: 'Resource assigned', resource: `${resourceType} ${resourceId}`, detail: `Assigned to: ${assignee}` })
    try {
      const path = resourceType === 'customer' ? `/api/customers/${resourceId}`
        : resourceType === 'conversation' ? `/api/conversations/${resourceId}`
        : resourceType === 'content' ? `/api/content/${resourceId}` : `/api/campaigns/${resourceId}`
      await api(path, { method: 'PATCH', body: { assigneeId: userId } })
      return true
    } catch {
      deniedEvent(perm, 'Assign resource')
      return false
    }
  },

  assigneeName: (userId) => {
    if (!userId) return undefined
    return get().users.find(u => u.id === userId)?.name
  },

  // ── billing & api ────────────────────────────────────────────────────────
  changePlan: async (workspaceId, plan) => {
    const s = get()
    if (s.currentWorkspaceId !== workspaceId) return false
    if (!s.requirePermission('billing.manage', 'Change subscription plan', s.currentWorkspace()?.name)) return false
    const target = PLANS.find(p => p.id === plan)!
    set(st => ({ subscriptions: st.subscriptions.map(x => x.workspaceId === workspaceId ? { ...x, plan, status: 'active', invoices: [{ id: `bill-${Math.random().toString(36).slice(2, 8)}`, date: new Date().toISOString(), amount: target.priceMonthly, currency: x.currency, status: 'open' as const, plan }, ...x.invoices] } : x) }))
    try {
      const res = await api<{ subscription: Subscription }>(`/api/workspaces/${workspaceId}/billing`, { method: 'POST', body: { plan } })
      set(st => ({ subscriptions: st.subscriptions.map(x => x.workspaceId === workspaceId ? res.subscription : x) }))
      get().logAudit({ category: 'billing', action: 'Plan changed', resource: `${target.name} ($${target.priceMonthly}/mo)` })
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) deniedEvent('billing.manage', 'Change subscription plan')
      return false
    }
  },

  createApiKey: async (workspaceId, name, scopes) => {
    const s = get()
    if (s.currentWorkspaceId !== workspaceId) return { ok: false, error: 'denied' }
    if (!s.requirePermission('api_keys.create', 'Create API key', name)) return { ok: false, error: 'denied' }
    try {
      const res = await api<{ apiKey: ApiKey; secret: string }>(`/api/workspaces/${workspaceId}/api-keys`, { method: 'POST', body: { action: 'create', name, scopes } })
      set(st => ({ apiKeys: [res.apiKey, ...st.apiKeys] }))
      get().logAudit({ category: 'api_keys', action: 'Created API key', resource: name, detail: `Scopes: ${scopes.join(', ') || '—'}` })
      return { ok: true, secret: res.secret }
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) deniedEvent('api_keys.create', 'Create API key')
      return { ok: false, error: e instanceof ApiError ? e.code ?? 'denied' : 'network' }
    }
  },

  revokeApiKey: async (id) => {
    const s = get()
    const key = s.apiKeys.find(k => k.id === id)
    if (!key) return false
    if (!s.requirePermission('api_keys.revoke', 'Revoke API key', key.name)) return false
    try {
      await api(`/api/workspaces/${key.workspaceId}/api-keys`, { method: 'POST', body: { action: 'revoke', keyId: id } })
      set(st => ({ apiKeys: st.apiKeys.map(k => k.id === id ? { ...k, revoked: true, secret: undefined } : k) }))
      get().logAudit({ category: 'api_keys', action: 'Revoked API key', resource: key.name })
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) deniedEvent('api_keys.revoke', 'Revoke API key')
      return false
    }
  },
}))

// ─── hydration machinery ─────────────────────────────────────────────────────

import { useAim } from './store'
import type { WorkspaceData } from './workspace-data'

type SetFn = (partial: Partial<SaasState> | ((st: SaasState) => Partial<SaasState>)) => void
type GetFn = () => SaasState

async function refreshOrg(set: SetFn, get: GetFn) {
  const data = await api<Record<string, unknown>>('/api/auth/me')
  applyOrg(set, data)
  return data
}

function applyOrg(set: SetFn, data: Record<string, unknown>) {
  if (!data.authenticated) return
  const self = data.user as SaasUser
  const directory = (data.directory ?? []) as { id: string; name: string; email: string; avatarColor: string; jobTitle?: string }[]
  const users = [self, ...directory.filter(d => d.id !== self.id).map(directoryToSaasUser)]
  set({
    users,
    workspaces: (data.workspaces ?? []) as Workspace[],
    members: (data.members ?? []) as WorkspaceMember[],
    invitations: (data.invitations ?? []) as Invitation[],
    sessions: (data.sessions ?? []) as UserSession[],
    loginHistory: (data.loginHistory ?? []) as LoginEvent[],
    audit: (data.audit ?? []) as AuditEvent[],
    apiKeys: (data.apiKeys ?? []) as ApiKey[],
    subscriptions: (data.subscriptions ?? []) as Subscription[],
    currentUserId: self.id,
    currentWorkspaceId: (data.currentWorkspaceId as string | null) ?? null,
  })
}

/** Boot / rehydrate: who am I, and what's in my active workspace? */
async function bootstrap(set: SetFn, get: GetFn, preferredWorkspaceId?: string, forceDataReload = false) {
  const data = await refreshOrg(set, get)
  if (!data.authenticated) {
    set({ hydrated: true, authStatus: 'unauthenticated' })
    return
  }
  const self = data.user as SaasUser
  const targetWs = preferredWorkspaceId ?? (data.currentWorkspaceId as string | null)
  set({ hydrated: true, authStatus: 'authenticated', authError: null })
  if (targetWs) {
    if (forceDataReload || !isLiveSlice(targetWs)) await get().switchWorkspace(targetWs)
  } else {
    useAim.setState({ selectedCustomerId: null, selectedConversationId: null })
  }
  void self
}

/** Merge a server workspace snapshot into the domain store. */
function hydrateAimFromSnapshot(data: Record<string, unknown>) {
  const aim = useAim.getState()
  aim.hydrateWorkspace(data as unknown as WorkspaceData & { workspace?: Workspace })
}

/** Whether the live domain slice has already been loaded for this workspace. */
let liveSliceWorkspaceId: string | null = null
let dataFetchGen = 0
function isLiveSlice(workspaceId: string): boolean {
  return liveSliceWorkspaceId === workspaceId
}

/** Called by hydrateWorkspace so the module knows which slice is live. */
export function markLiveSlice(workspaceId: string) {
  liveSliceWorkspaceId = workspaceId
}

// ─── boot ────────────────────────────────────────────────────────────────────
if (typeof window !== 'undefined') {
  // purge stale demo-era localStorage artifacts
  try { localStorage.removeItem('sellora-saas-v1') } catch { /* ignore */ }
  const kick = () => {
    bootstrap(
      (partial) => useSaas.setState(partial as Partial<SaasState>),
      () => useSaas.getState(),
    ).catch(() => {
      useSaas.setState({ hydrated: true, authStatus: 'unauthenticated' })
    })
  }
  kick()
  // 'aim-unauthorized' → session died server-side (expiry/revocation)
  window.addEventListener('aim-unauthorized', () => {
    const s = useSaas.getState()
    if (s.authStatus === 'authenticated') {
      useSaas.setState({ authStatus: 'session_expired', authNotice: 'Your session has expired. Please sign in again.', currentUserId: null, currentWorkspaceId: null, switching: false })
    }
  })
}

// ─── assigned-only scoping helper (team-based access) ───────────────────────

interface Assignable { id: string; assigneeId?: string }

/** Filter resources for members restricted to assigned-only access. */
export function scopeForAssignee<T extends Assignable>(items: T[]): T[] {
  const s = useSaas.getState()
  const member = s.currentMember()
  if (!member || !member.assignedOnly || s.authStatus !== 'authenticated') return items
  return items.filter(i => i.assigneeId === s.currentUserId)
}

export { ALL_PERMISSIONS } from './saas-types'
