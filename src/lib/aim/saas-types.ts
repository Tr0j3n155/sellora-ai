// ─── Sellora AI · Multi-tenant SaaS layer types ──────────────────────────────
// Users, workspaces, members, roles, granular permissions, invitations,
// sessions, audit log, subscriptions. The marketing domain (products, content,
// ads…) lives in types.ts and is always workspace-scoped at runtime.

// ─── Users & auth ────────────────────────────────────────────────────────────

export interface SaasUser {
  id: string
  name: string
  email: string
  /** demo-only scramble of the password — a real backend hashes this server-side */
  password: string
  avatarColor: string
  jobTitle?: string
  emailVerified: boolean
  timezone: string
  language: 'en' | 'ar' | 'fr'
  notifications: {
    productUpdates: boolean
    approvals: boolean
    dailyDigest: boolean
    mentions: boolean
    channel: 'email' | 'in_app' | 'both'
  }
  twoFactor: {
    enabled: boolean
    method: 'authenticator_app' | 'sms'
    secret?: string
    recoveryCodes: string[]
  }
  createdAt: string
}

export type AuthStatus =
  | 'unauthenticated'
  | 'authenticating'
  | 'authenticated'
  | 'session_expired'

export interface UserSession {
  id: string
  userId: string
  device: string
  browser: string
  ip: string
  location: string
  current: boolean
  createdAt: string
  lastActiveAt: string
  expiresAt: string
}

export interface LoginEvent {
  id: string
  userId: string
  time: string
  device: string
  ip: string
  location: string
  result: 'success' | 'failed' | 'logout' | 'revoked'
}

// ─── Workspaces ──────────────────────────────────────────────────────────────

export interface Workspace {
  id: string
  name: string
  businessName: string
  industry: string
  country: string
  currency: string
  timezone: string
  website: string
  description: string
  brandColor: string
  ownerId: string
  createdAt: string
  /** custom (non-preset) roles defined in this workspace */
  customRoles: Role[]
}

export type MemberStatus = 'active' | 'suspended'

export interface WorkspaceMember {
  id: string
  userId: string
  workspaceId: string
  /** preset role id (owner/admin/…) or a Role.id from workspace.customRoles */
  roleId: string
  status: MemberStatus
  /** when true the member only sees resources explicitly assigned to them */
  assignedOnly: boolean
  invitedBy?: string
  joinedAt: string
  lastActiveAt: string
}

export interface Invitation {
  id: string
  workspaceId: string
  email: string
  name: string
  roleId: string
  /** pending | accepted | expired | revoked */
  status: 'pending' | 'accepted' | 'expired' | 'revoked'
  invitedBy: string
  invitedAt: string
  expiresAt: string
  token: string
}

// ─── Roles & granular permissions ────────────────────────────────────────────

export interface PermissionDef { id: string; label: string }
export interface PermissionGroup { group: string; perms: PermissionDef[] }

export const PERMISSION_GROUPS: PermissionGroup[] = [
  { group: 'Workspace', perms: [
    { id: 'workspace.view', label: 'View workspace' },
    { id: 'workspace.update', label: 'Update workspace settings' },
    { id: 'workspace.delete', label: 'Delete workspace' },
  ] },
  { group: 'Members', perms: [
    { id: 'members.view', label: 'View members' },
    { id: 'members.invite', label: 'Invite members' },
    { id: 'members.update', label: 'Change roles & status' },
    { id: 'members.remove', label: 'Remove members' },
  ] },
  { group: 'Roles', perms: [
    { id: 'roles.view', label: 'View roles & permissions' },
    { id: 'roles.create', label: 'Create custom roles' },
    { id: 'roles.update', label: 'Edit roles' },
    { id: 'roles.delete', label: 'Delete roles' },
  ] },
  { group: 'Products', perms: [
    { id: 'products.view', label: 'View products' },
    { id: 'products.create', label: 'Create products' },
    { id: 'products.update', label: 'Edit products' },
    { id: 'products.delete', label: 'Delete products' },
  ] },
  { group: 'Inventory', perms: [
    { id: 'inventory.view', label: 'View inventory' },
    { id: 'inventory.update', label: 'Update inventory' },
    { id: 'inventory.adjust', label: 'Adjust stock levels' },
  ] },
  { group: 'Orders', perms: [
    { id: 'orders.view', label: 'View orders' },
    { id: 'orders.create', label: 'Create orders' },
    { id: 'orders.update', label: 'Update orders' },
    { id: 'orders.cancel', label: 'Cancel orders' },
  ] },
  { group: 'Customers', perms: [
    { id: 'customers.view', label: 'View customers' },
    { id: 'customers.update', label: 'Edit customers' },
    { id: 'customers.delete', label: 'Delete customers' },
  ] },
  { group: 'Leads', perms: [
    { id: 'leads.view', label: 'View leads' },
    { id: 'leads.create', label: 'Create leads' },
    { id: 'leads.update', label: 'Update lead status' },
  ] },
  { group: 'Conversations', perms: [
    { id: 'conversations.view', label: 'View conversations' },
    { id: 'conversations.reply', label: 'Reply to customers' },
    { id: 'conversations.assign', label: 'Assign conversations' },
  ] },
  { group: 'Content', perms: [
    { id: 'content.view', label: 'View content' },
    { id: 'content.create', label: 'Create content' },
    { id: 'content.update', label: 'Edit & schedule content' },
    { id: 'content.publish', label: 'Publish content' },
    { id: 'content.delete', label: 'Delete content' },
    { id: 'media.create', label: 'Upload media assets' },
  ] },
  { group: 'Ads', perms: [
    { id: 'ads.view', label: 'View ads' },
    { id: 'ads.create', label: 'Create campaigns' },
    { id: 'ads.update', label: 'Edit campaigns' },
    { id: 'ads.publish', label: 'Launch campaigns' },
    { id: 'ads.budget', label: 'Change budgets' },
  ] },
  { group: 'AI', perms: [
    { id: 'ai.view', label: 'View AI activity' },
    { id: 'ai.configure', label: 'Configure AI employee' },
    { id: 'ai.execute', label: 'Command the AI employee' },
  ] },
  { group: 'Analytics', perms: [
    { id: 'analytics.view', label: 'View analytics' },
    { id: 'analytics.export', label: 'Export reports' },
  ] },
  { group: 'Integrations', perms: [
    { id: 'integrations.view', label: 'View integrations' },
    { id: 'integrations.connect', label: 'Connect accounts' },
    { id: 'integrations.disconnect', label: 'Disconnect accounts' },
  ] },
  { group: 'Automations', perms: [
    { id: 'automations.view', label: 'View automations' },
    { id: 'automations.manage', label: 'Manage automations & follow-ups' },
  ] },
  { group: 'Billing', perms: [
    { id: 'billing.view', label: 'View billing' },
    { id: 'billing.manage', label: 'Manage subscription' },
  ] },
  { group: 'API', perms: [
    { id: 'api_keys.view', label: 'View API keys' },
    { id: 'api_keys.create', label: 'Create API keys' },
    { id: 'api_keys.revoke', label: 'Revoke API keys' },
  ] },
  { group: 'Audit', perms: [
    { id: 'audit.view', label: 'View audit log' },
  ] },
]

export const ALL_PERMISSIONS: string[] = PERMISSION_GROUPS.flatMap(g => g.perms.map(p => p.id))

export interface Role {
  id: string
  name: string
  description: string
  permissions: string[]
  preset?: boolean
  /** system roles (owner) can never be edited or deleted */
  system?: boolean
}

const P = {
  ws: ['workspace.view', 'workspace.update'],
  members: ['members.view', 'members.invite', 'members.update', 'members.remove'],
  roles: ['roles.view', 'roles.create', 'roles.update', 'roles.delete'],
  productsAll: ['products.view', 'products.create', 'products.update', 'products.delete'],
  productsView: ['products.view'],
  inventoryAll: ['inventory.view', 'inventory.update', 'inventory.adjust'],
  inventoryView: ['inventory.view'],
  ordersAll: ['orders.view', 'orders.create', 'orders.update', 'orders.cancel'],
  customersAll: ['customers.view', 'customers.update', 'customers.delete'],
  leadsAll: ['leads.view', 'leads.create', 'leads.update'],
  convAll: ['conversations.view', 'conversations.reply', 'conversations.assign'],
  convReply: ['conversations.view', 'conversations.reply'],
  contentAll: ['content.view', 'content.create', 'content.update', 'content.publish', 'content.delete', 'media.create'],
  contentNoPublish: ['content.view', 'content.create', 'content.update', 'content.delete'],
  adsAll: ['ads.view', 'ads.create', 'ads.update', 'ads.publish', 'ads.budget'],
  adsNoBudget: ['ads.view', 'ads.create', 'ads.update', 'ads.publish'],
  aiAll: ['ai.view', 'ai.configure', 'ai.execute'],
  aiUse: ['ai.view', 'ai.execute'],
  analyticsAll: ['analytics.view', 'analytics.export'],
  analyticsView: ['analytics.view'],
  integrationsAll: ['integrations.view', 'integrations.connect', 'integrations.disconnect'],
  integrationsView: ['integrations.view'],
  automationsAll: ['automations.view', 'automations.manage'],
  billingAll: ['billing.view', 'billing.manage'],
  billingView: ['billing.view'],
  apiAll: ['api_keys.view', 'api_keys.create', 'api_keys.revoke'],
  auditView: ['audit.view'],
}

export const PRESET_ROLES: Role[] = [
  {
    id: 'owner', name: 'Owner', preset: true, system: true,
    description: 'Full access to the workspace, including billing, ownership and deletion.',
    permissions: [...ALL_PERMISSIONS],
  },
  {
    id: 'admin', name: 'Admin', preset: true,
    description: 'Almost full access. Can manage everything except ownership transfer, workspace deletion and billing.',
    permissions: [
      ...P.ws, ...P.members, ...P.roles, ...P.productsAll, ...P.inventoryAll, ...P.ordersAll,
      ...P.customersAll, ...P.leadsAll, ...P.convAll, ...P.contentAll, ...P.adsAll, ...P.aiAll,
      ...P.analyticsAll, ...P.integrationsAll, ...P.automationsAll, ...P.apiAll, ...P.auditView,
      'billing.view',
    ],
  },
  {
    id: 'marketing_manager', name: 'Marketing Manager', preset: true,
    description: 'Runs social accounts, content calendar, campaigns and ads. No billing, members, inventory or orders.',
    permissions: [
      ...P.ws, ...P.productsView, 'customers.view', ...P.contentAll, ...P.adsNoBudget,
      ...P.integrationsAll, ...P.aiUse, ...P.analyticsView,
    ],
  },
  {
    id: 'sales_manager', name: 'Sales Manager', preset: true,
    description: 'Owns the pipeline: leads, customers, conversations, WhatsApp, orders and sales automations.',
    permissions: [
      ...P.ws, ...P.productsView, ...P.inventoryView, ...P.ordersAll, ...P.customersAll,
      ...P.leadsAll, ...P.convAll, ...P.automationsAll, ...P.aiUse, ...P.analyticsView, 'ads.view',
    ],
  },
  {
    id: 'sales_agent', name: 'Sales Agent', preset: true,
    description: 'Works assigned leads, conversations and orders. Cannot manage integrations, ads, AI or settings.',
    permissions: [
      'workspace.view', ...P.productsView, ...P.inventoryView, 'orders.view', 'orders.create',
      'leads.view', 'leads.create', 'leads.update', 'customers.view', 'customers.update',
      ...P.convReply,
    ],
  },
  {
    id: 'content_manager', name: 'Content Manager', preset: true,
    description: 'Creates AI content and images, manages the calendar and schedules posts. No sales, inventory, billing or team.',
    permissions: [
      'workspace.view', ...P.productsView, ...P.contentNoPublish, ...P.integrationsView, ...P.aiUse,
      ...P.analyticsView,
    ],
  },
  {
    id: 'support_agent', name: 'Support Agent', preset: true,
    description: 'Answers assigned conversations, checks products and stock, keeps notes on customer profiles.',
    permissions: [
      'workspace.view', ...P.productsView, ...P.inventoryView, 'customers.view', 'customers.update', ...P.convReply,
    ],
  },
  {
    id: 'analyst', name: 'Analyst', preset: true,
    description: 'Read-only: analytics, reports, campaigns, sales and customer data. Cannot modify anything.',
    permissions: [
      'workspace.view', ...P.productsView, ...P.inventoryView, 'orders.view', 'customers.view',
      'leads.view', 'conversations.view', 'content.view', 'ads.view', ...P.analyticsAll, 'ai.view',
    ],
  },
]

export const PRESET_ROLE_OPTIONS = PRESET_ROLES.filter(r => !r.system)

export function resolveRole(roleId: string, workspace: Workspace): Role | undefined {
  const preset = PRESET_ROLES.find(r => r.id === roleId)
  if (preset) return preset
  return workspace.customRoles.find(r => r.id === roleId)
}

// ─── Resource assignment ─────────────────────────────────────────────────────

export type AssignableResource = 'customer' | 'conversation' | 'content' | 'campaign'

export interface Assignment {
  id: string
  workspaceId: string
  resourceType: AssignableResource
  resourceId: string
  assignedToUserId: string
  assignedByUserId: string
  assignedAt: string
}

// ─── Audit log ───────────────────────────────────────────────────────────────

export type AuditCategory =
  | 'auth' | 'members' | 'roles' | 'products' | 'inventory' | 'orders'
  | 'content' | 'ads' | 'ai' | 'integrations' | 'api_keys' | 'billing'
  | 'workspace' | 'security'

export interface AuditEvent {
  id: string
  workspaceId: string
  /** user id, or 'ai' for autonomous AI actions */
  actorId: string
  actorName: string
  actorType: 'user' | 'ai'
  aiAgent?: string
  category: AuditCategory
  action: string
  resource: string
  detail?: string
  ip?: string
  device?: string
  timestamp: string
  result: 'success' | 'denied' | 'failure'
}

// ─── Billing (per workspace, never per user) ─────────────────────────────────

export type PlanId = 'starter' | 'growth' | 'pro' | 'enterprise'

export interface PlanDef {
  id: PlanId
  name: string
  priceMonthly: number
  seats: number
  aiActionsLimit: number
  messagesLimit: number
  postsLimit: number
  highlight?: string
}

export const PLANS: PlanDef[] = [
  { id: 'starter', name: 'Starter', priceMonthly: 149, seats: 3, aiActionsLimit: 500, messagesLimit: 2000, postsLimit: 60, highlight: 'For new stores' },
  { id: 'growth', name: 'Growth', priceMonthly: 399, seats: 10, aiActionsLimit: 5000, messagesLimit: 20000, postsLimit: 400, highlight: 'Most popular' },
  { id: 'pro', name: 'Pro', priceMonthly: 899, seats: 25, aiActionsLimit: 25000, messagesLimit: 100000, postsLimit: 2000, highlight: 'Advanced automation' },
  { id: 'enterprise', name: 'Enterprise', priceMonthly: 1999, seats: 100, aiActionsLimit: 150000, messagesLimit: 1000000, postsLimit: 20000, highlight: 'For agencies & groups' },
]

export interface Invoice {
  id: string
  date: string
  amount: number
  currency: string
  status: 'paid' | 'open' | 'void'
  plan: PlanId
}

export interface Subscription {
  workspaceId: string
  plan: PlanId
  status: 'active' | 'trialing' | 'past_due'
  currency: string
  renewalDate: string
  paymentMethod?: { brand: string; last4: string; expiry: string }
  usage: { aiActions: number; messages: number; posts: number }
  invoices: Invoice[]
}

// ─── API keys ────────────────────────────────────────────────────────────────

export interface ApiKey {
  id: string
  workspaceId: string
  name: string
  prefix: string
  /** shown once at creation — demo only */
  secret?: string
  scopes: string[]
  createdBy: string
  createdAt: string
  lastUsed?: string
  revoked?: boolean
}

// ─── View permissions (nav filtering) ────────────────────────────────────────

export const VIEW_PERMISSION: Record<string, string> = {
  dashboard: 'workspace.view',
  agent: 'ai.view',
  social: 'content.view',
  studio: 'content.view',
  ads: 'ads.view',
  inbox: 'conversations.view',
  whatsapp: 'conversations.view',
  comments: 'conversations.view',
  leads: 'leads.view',
  customers: 'customers.view',
  products: 'products.view',
  orders: 'orders.view',
  followups: 'automations.view',
  analytics: 'analytics.view',
  approvals: 'ai.view',
  integrations: 'integrations.view',
  settings: 'workspace.view',
  team: 'members.view',
  roles: 'roles.view',
  audit: 'audit.view',
  account: 'workspace.view',
  workspace: 'workspace.view',
  calendar: 'content.view',
  media: 'content.view',
  accounts: 'integrations.view',
  inventory: 'inventory.view',
  workspaces: 'workspace.view',
}
