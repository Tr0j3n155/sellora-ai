// ─── Sellora AI · SaaS layer seed data ───────────────────────────────────────
// Demo multi-tenant reality: one user (Mohamed) owns three workspaces; each
// workspace has its own team, roles, billing, API keys and isolated data.

import type {
  ApiKey, AuditEvent, Invitation, LoginEvent, SaasUser, Subscription, UserSession, Workspace, WorkspaceMember,
} from './saas-types'

const t = (iso: string) => iso

export const SEED_USERS: SaasUser[] = [
  {
    id: 'u-mohamed', name: 'Mohamed Haddad', email: 'mohamed@lunabloom.ae', password: 'demo1234',
    avatarColor: '#8b5cf6', jobTitle: 'Founder', emailVerified: true, timezone: 'Asia/Dubai', language: 'en',
    notifications: { productUpdates: true, approvals: true, dailyDigest: true, mentions: true, channel: 'both' },
    twoFactor: { enabled: false, method: 'authenticator_app', recoveryCodes: [] },
    createdAt: t('2026-01-12T08:00:00Z'),
  },
  {
    id: 'u-ahmed', name: 'Ahmed Khalil', email: 'ahmed@lunabloom.ae', password: 'demo1234',
    avatarColor: '#10b981', jobTitle: 'Sales Agent', emailVerified: true, timezone: 'Asia/Dubai', language: 'en',
    notifications: { productUpdates: false, approvals: false, dailyDigest: true, mentions: true, channel: 'in_app' },
    twoFactor: { enabled: false, method: 'authenticator_app', recoveryCodes: [] },
    createdAt: t('2026-02-03T09:30:00Z'),
  },
  {
    id: 'u-sara', name: 'Sara Nabil', email: 'sara@lunabloom.ae', password: 'demo1234',
    avatarColor: '#f59e0b', jobTitle: 'Marketing Manager', emailVerified: false, timezone: 'Asia/Dubai', language: 'en',
    notifications: { productUpdates: true, approvals: true, dailyDigest: false, mentions: true, channel: 'email' },
    twoFactor: { enabled: false, method: 'authenticator_app', recoveryCodes: [] },
    createdAt: t('2026-02-20T11:15:00Z'),
  },
  {
    id: 'u-lina', name: 'Lina Farouk', email: 'lina@velour.sa', password: 'demo1234',
    avatarColor: '#ec4899', jobTitle: 'Content Lead', emailVerified: true, timezone: 'Asia/Riyadh', language: 'en',
    notifications: { productUpdates: true, approvals: false, dailyDigest: true, mentions: false, channel: 'email' },
    twoFactor: { enabled: false, method: 'authenticator_app', recoveryCodes: [] },
    createdAt: t('2026-03-01T10:00:00Z'),
  },
  {
    id: 'u-tarek', name: 'Tarek Selim', email: 'tarek@northlight.ae', password: 'demo1234',
    avatarColor: '#0ea5e9', jobTitle: 'Analyst', emailVerified: true, timezone: 'Asia/Dubai', language: 'en',
    notifications: { productUpdates: false, approvals: false, dailyDigest: true, mentions: false, channel: 'in_app' },
    twoFactor: { enabled: false, method: 'authenticator_app', recoveryCodes: [] },
    createdAt: t('2026-04-18T14:00:00Z'),
  },
]

export const SEED_WORKSPACES: Workspace[] = [
  {
    id: 'ws-store', name: 'Mohamed Store', businessName: 'Luna & Bloom', industry: 'Beauty & Lifestyle',
    country: 'United Arab Emirates', currency: 'AED', timezone: 'Asia/Dubai', website: 'https://lunabloom.ae',
    description: 'Dubai boutique for botanical skincare and artisan candles. The original Luna & Bloom demo business.',
    brandColor: '#8b5cf6', ownerId: 'u-mohamed', createdAt: t('2026-01-12T08:05:00Z'), customRoles: [],
  },
  {
    id: 'ws-fashion', name: 'Fashion Brand', businessName: 'Velour Abbaya', industry: 'Fashion & Apparel',
    country: 'Saudi Arabia', currency: 'SAR', timezone: 'Asia/Riyadh', website: 'https://velour.sa',
    description: 'Modest luxury fashion label — hand-finished silk and linen abayas designed in Riyadh.',
    brandColor: '#d4af37', ownerId: 'u-mohamed', createdAt: t('2026-06-01T09:00:00Z'),
    customRoles: [
      {
        id: 'role-atelier', name: 'Atelier Reporter', description: 'Read-only reporting for the atelier team during season launches.',
        permissions: ['workspace.view', 'products.view', 'inventory.view', 'orders.view', 'analytics.view'],
        preset: false,
      },
    ],
  },
  {
    id: 'ws-agency', name: 'Marketing Agency', businessName: 'Northlight Media', industry: 'Marketing & Advertising',
    country: 'United Arab Emirates', currency: 'AED', timezone: 'Asia/Dubai', website: 'https://northlight.ae',
    description: 'Dubai-based marketing agency running social, content and paid growth for GCC brands.',
    brandColor: '#0f766e', ownerId: 'u-mohamed', createdAt: t('2026-06-15T10:00:00Z'), customRoles: [],
  },
]

export const SEED_MEMBERS: WorkspaceMember[] = [
  { id: 'mem-1', userId: 'u-mohamed', workspaceId: 'ws-store', roleId: 'owner', status: 'active', assignedOnly: false, joinedAt: t('2026-01-12T08:05:00Z'), lastActiveAt: t('2026-09-18T07:41:00Z') },
  { id: 'mem-2', userId: 'u-ahmed', workspaceId: 'ws-store', roleId: 'sales_agent', status: 'active', assignedOnly: true, invitedBy: 'u-mohamed', joinedAt: t('2026-02-04T10:00:00Z'), lastActiveAt: t('2026-09-17T16:22:00Z') },
  { id: 'mem-3', userId: 'u-sara', workspaceId: 'ws-store', roleId: 'marketing_manager', status: 'active', assignedOnly: false, invitedBy: 'u-mohamed', joinedAt: t('2026-02-21T09:00:00Z'), lastActiveAt: t('2026-09-17T12:05:00Z') },
  { id: 'mem-4', userId: 'u-mohamed', workspaceId: 'ws-fashion', roleId: 'owner', status: 'active', assignedOnly: false, joinedAt: t('2026-06-01T09:00:00Z'), lastActiveAt: t('2026-09-16T20:10:00Z') },
  { id: 'mem-5', userId: 'u-lina', workspaceId: 'ws-fashion', roleId: 'content_manager', status: 'active', assignedOnly: false, invitedBy: 'u-mohamed', joinedAt: t('2026-06-02T11:30:00Z'), lastActiveAt: t('2026-09-17T09:44:00Z') },
  { id: 'mem-6', userId: 'u-mohamed', workspaceId: 'ws-agency', roleId: 'owner', status: 'active', assignedOnly: false, joinedAt: t('2026-06-15T10:00:00Z'), lastActiveAt: t('2026-09-15T18:30:00Z') },
  { id: 'mem-7', userId: 'u-tarek', workspaceId: 'ws-agency', roleId: 'analyst', status: 'active', assignedOnly: false, invitedBy: 'u-mohamed', joinedAt: t('2026-04-19T08:20:00Z'), lastActiveAt: t('2026-09-14T15:00:00Z') },
]

export const SEED_INVITATIONS: Invitation[] = [
  { id: 'inv-1', workspaceId: 'ws-store', email: 'saleha@example.com', name: 'Saleha Amin', roleId: 'marketing_manager', status: 'pending', invitedBy: 'u-mohamed', invitedAt: t('2026-09-16T10:00:00Z'), expiresAt: t('2026-09-23T10:00:00Z'), token: 'invite-7f3k92' },
  { id: 'inv-2', workspaceId: 'ws-store', email: 'zeinab@example.com', name: 'Zeinab Rahal', roleId: 'support_agent', status: 'expired', invitedBy: 'u-mohamed', invitedAt: t('2026-08-01T10:00:00Z'), expiresAt: t('2026-08-08T10:00:00Z'), token: 'invite-expired1' },
  { id: 'inv-3', workspaceId: 'ws-agency', email: 'farida@example.com', name: 'Farida Osei', roleId: 'marketing_manager', status: 'revoked', invitedBy: 'u-mohamed', invitedAt: t('2026-07-11T10:00:00Z'), expiresAt: t('2026-07-18T10:00:00Z'), token: 'invite-revoked1' },
]

export const SEED_SESSIONS: UserSession[] = [
  { id: 'ses-1', userId: 'u-mohamed', device: 'MacBook Pro', browser: 'Chrome 129', ip: '94.200.71.44', location: 'Dubai, AE', current: true, createdAt: t('2026-09-18T07:02:00Z'), lastActiveAt: t('2026-09-18T07:41:00Z'), expiresAt: t('2026-10-18T07:02:00Z') },
  { id: 'ses-2', userId: 'u-mohamed', device: 'iPad Air', browser: 'Safari 18', ip: '94.200.71.45', location: 'Dubai, AE', current: false, createdAt: t('2026-09-16T21:10:00Z'), lastActiveAt: t('2026-09-17T06:55:00Z'), expiresAt: t('2026-09-19T21:10:00Z') },
  { id: 'ses-3', userId: 'u-mohamed', device: 'iPhone 15 Pro', browser: 'Sellora PWA', ip: '37.105.11.201', location: 'Cairo, EG', current: false, createdAt: t('2026-09-14T18:32:00Z'), lastActiveAt: t('2026-09-15T07:20:00Z'), expiresAt: t('2026-09-21T18:32:00Z') },
]

export const SEED_LOGIN_HISTORY: LoginEvent[] = [
  { id: 'lh-1', userId: 'u-mohamed', time: t('2026-09-18T07:02:00Z'), device: 'MacBook Pro · Chrome', ip: '94.200.71.44', location: 'Dubai, AE', result: 'success' },
  { id: 'lh-2', userId: 'u-mohamed', time: t('2026-09-17T06:50:00Z'), device: 'iPad Air · Safari', ip: '94.200.71.45', location: 'Dubai, AE', result: 'success' },
  { id: 'lh-3', userId: 'u-mohamed', time: t('2026-09-16T23:44:00Z'), device: 'Unknown device · Firefox', ip: '185.220.101.7', location: 'Frankfurt, DE', result: 'failed' },
  { id: 'lh-4', userId: 'u-mohamed', time: t('2026-09-15T07:18:00Z'), device: 'iPhone 15 Pro · PWA', ip: '37.105.11.201', location: 'Cairo, EG', result: 'success' },
  { id: 'lh-5', userId: 'u-mohamed', time: t('2026-09-12T19:03:00Z'), device: 'MacBook Pro · Chrome', ip: '94.200.71.44', location: 'Dubai, AE', result: 'logout' },
]

export const SEED_AUDIT: AuditEvent[] = [
  { id: 'aud-1', workspaceId: 'ws-store', actorId: 'u-mohamed', actorName: 'Mohamed Haddad', actorType: 'user', category: 'auth', action: 'Logged in', resource: 'Session ses-1', ip: '94.200.71.44', device: 'MacBook Pro · Chrome', timestamp: t('2026-09-18T07:02:00Z'), result: 'success' },
  { id: 'aud-2', workspaceId: 'ws-store', actorId: 'u-mohamed', actorName: 'Mohamed Haddad', actorType: 'user', category: 'members', action: 'Invited member', resource: 'saleha@example.com', detail: 'Role: Marketing Manager', timestamp: t('2026-09-16T10:00:00Z'), result: 'success' },
  { id: 'aud-3', workspaceId: 'ws-store', actorId: 'ai', actorName: 'Aimee (AI Employee)', actorType: 'ai', aiAgent: 'Aimee', category: 'ai', action: 'AI created content', resource: '5 Instagram posts', detail: 'Command: "Create 5 posts for next week"', timestamp: t('2026-09-16T09:14:00Z'), result: 'success' },
  { id: 'aud-4', workspaceId: 'ws-store', actorId: 'u-mohamed', actorName: 'Mohamed Haddad', actorType: 'user', category: 'content', action: 'Approved & published', resource: 'Post "Rose mist restock"', timestamp: t('2026-09-16T09:40:00Z'), result: 'success' },
  { id: 'aud-5', workspaceId: 'ws-store', actorId: 'ai', actorName: 'Aimee (AI Employee)', actorType: 'ai', aiAgent: 'Aimee', category: 'orders', action: 'AI created order', resource: 'Order #10482', detail: 'WhatsApp sale — confirmed by customer', timestamp: t('2026-09-17T19:42:00Z'), result: 'success' },
  { id: 'aud-6', workspaceId: 'ws-store', actorId: 'u-sara', actorName: 'Sara Nabil', actorType: 'user', category: 'ads', action: 'Campaign budget change denied', resource: 'Campaign "Rose Mist Glow"', detail: 'Missing permission ads.budget', timestamp: t('2026-09-17T11:05:00Z'), result: 'denied' },
  { id: 'aud-7', workspaceId: 'ws-store', actorId: 'u-ahmed', actorName: 'Ahmed Khalil', actorType: 'user', category: 'orders', action: 'Created order', resource: 'Order #10479', detail: 'Assigned conversation · WhatsApp', timestamp: t('2026-09-17T14:20:00Z'), result: 'success' },
  { id: 'aud-8', workspaceId: 'ws-store', actorId: 'u-mohamed', actorName: 'Mohamed Haddad', actorType: 'user', category: 'integrations', action: 'Connected account', resource: 'TikTok · @lunabloom', timestamp: t('2026-09-15T16:30:00Z'), result: 'success' },
  { id: 'aud-9', workspaceId: 'ws-store', actorId: 'u-mohamed', actorName: 'Mohamed Haddad', actorType: 'user', category: 'roles', action: 'Changed member role', resource: 'Sara Nabil', detail: 'Sales Agent → Marketing Manager', timestamp: t('2026-09-10T09:00:00Z'), result: 'success' },
  { id: 'aud-10', workspaceId: 'ws-store', actorId: 'u-mohamed', actorName: 'Mohamed Haddad', actorType: 'user', category: 'billing', action: 'Plan changed', resource: 'Starter → Growth', detail: 'Monthly AED-equivalent $399', timestamp: t('2026-09-01T08:00:00Z'), result: 'success' },
  { id: 'aud-11', workspaceId: 'ws-store', actorId: 'u-mohamed', actorName: 'Mohamed Haddad', actorType: 'user', category: 'api_keys', action: 'Created API key', resource: 'Zapier sync key', detail: 'Scopes: read products, read orders', timestamp: t('2026-08-28T13:00:00Z'), result: 'success' },
  { id: 'aud-12', workspaceId: 'ws-store', actorId: 'u-mohamed', actorName: 'Mohamed Haddad', actorType: 'user', category: 'products', action: 'Updated product', resource: 'Rose Mist Toner', detail: 'Price AED 89 → 95, inventory sync', timestamp: t('2026-09-17T10:15:00Z'), result: 'success' },
  { id: 'aud-13', workspaceId: 'ws-fashion', actorId: 'u-lina', actorName: 'Lina Farouk', actorType: 'user', category: 'content', action: 'Scheduled content', resource: 'Story "Eid box countdown"', timestamp: t('2026-09-16T10:10:00Z'), result: 'success' },
  { id: 'aud-14', workspaceId: 'ws-agency', actorId: 'u-tarek', actorName: 'Tarek Selim', actorType: 'user', category: 'ads', action: 'Exported report', resource: 'Campaign performance — September', timestamp: t('2026-09-14T15:05:00Z'), result: 'success' },
  { id: 'aud-15', workspaceId: 'ws-agency', actorId: 'u-tarek', actorName: 'Tarek Selim', actorType: 'user', category: 'ads', action: 'Launch campaign denied', resource: '"Sprint — Dubai decision makers"', detail: 'Missing permission ads.publish', timestamp: t('2026-09-16T09:00:00Z'), result: 'denied' },
]

export const SEED_SUBSCRIPTIONS: Subscription[] = [
  {
    workspaceId: 'ws-store', plan: 'growth', status: 'active', currency: 'AED', renewalDate: t('2026-10-12T00:00:00Z'),
    paymentMethod: { brand: 'Visa', last4: '4242', expiry: '08/28' },
    usage: { aiActions: 2841, messages: 11230, posts: 214 },
    invoices: [
      { id: 'inv-store-3', date: t('2026-09-12T00:00:00Z'), amount: 399, currency: 'AED', status: 'paid', plan: 'growth' },
      { id: 'inv-store-2', date: t('2026-08-12T00:00:00Z'), amount: 399, currency: 'AED', status: 'paid', plan: 'growth' },
      { id: 'inv-store-1', date: t('2026-07-12T00:00:00Z'), amount: 149, currency: 'AED', status: 'paid', plan: 'starter' },
    ],
  },
  {
    workspaceId: 'ws-fashion', plan: 'starter', status: 'trialing', currency: 'SAR', renewalDate: t('2026-10-01T00:00:00Z'),
    usage: { aiActions: 214, messages: 640, posts: 31 },
    invoices: [],
  },
  {
    workspaceId: 'ws-agency', plan: 'pro', status: 'active', currency: 'AED', renewalDate: t('2026-10-15T00:00:00Z'),
    paymentMethod: { brand: 'Mastercard', last4: '8210', expiry: '11/27' },
    usage: { aiActions: 9410, messages: 41220, posts: 688 },
    invoices: [
      { id: 'inv-ag-4', date: t('2026-09-15T00:00:00Z'), amount: 899, currency: 'AED', status: 'paid', plan: 'pro' },
      { id: 'inv-ag-3', date: t('2026-08-15T00:00:00Z'), amount: 899, currency: 'AED', status: 'paid', plan: 'pro' },
      { id: 'inv-ag-2', date: t('2026-07-15T00:00:00Z'), amount: 899, currency: 'AED', status: 'paid', plan: 'pro' },
      { id: 'inv-ag-1', date: t('2026-06-15T00:00:00Z'), amount: 899, currency: 'AED', status: 'paid', plan: 'pro' },
    ],
  },
]

export const SEED_API_KEYS: ApiKey[] = [
  { id: 'key-1', workspaceId: 'ws-store', name: 'Zapier order sync', prefix: 'sk_live_a41f', scopes: ['products.view', 'orders.view'], createdBy: 'u-mohamed', createdAt: t('2026-08-28T13:00:00Z'), lastUsed: t('2026-09-17T22:00:00Z') },
  { id: 'key-2', workspaceId: 'ws-store', name: 'Old dashboard import', prefix: 'sk_live_9d02', scopes: ['products.view'], createdBy: 'u-mohamed', createdAt: t('2026-02-15T09:00:00Z'), revoked: true },
  { id: 'key-3', workspaceId: 'ws-agency', name: 'Client reporting export', prefix: 'sk_live_c77b', scopes: ['analytics.view', 'orders.view'], createdBy: 'u-mohamed', createdAt: t('2026-07-02T12:00:00Z'), lastUsed: t('2026-09-14T15:10:00Z') },
]

/** Quick-login chips shown on the demo login screen. */
export const DEMO_ACCOUNTS = [
  { email: 'mohamed@lunabloom.ae', label: 'Mohamed — Owner, 3 workspaces', password: 'demo1234' },
  { email: 'ahmed@lunabloom.ae', label: 'Ahmed — Sales Agent (assigned only)', password: 'demo1234' },
  { email: 'sara@lunabloom.ae', label: 'Sara — Marketing Manager', password: 'demo1234' },
  { email: 'lina@velour.sa', label: 'Lina — Content Manager, Fashion Brand', password: 'demo1234' },
  { email: 'tarek@northlight.ae', label: 'Tarek — Analyst, Marketing Agency', password: 'demo1234' },
]
