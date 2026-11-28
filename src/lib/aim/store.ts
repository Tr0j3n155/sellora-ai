'use client'

import { create } from 'zustand'
import * as seed from './data'
import type {
  AccountGroup, AdCampaign, AiActivity, AiConfig, AiTask, Approval, AppNotification, BusinessProfile, CommentItem,
  ContentDestination, ContentItem, Conversation, ConversationStatus, Customer, DayMetric, FollowUpEnrollment,
  FollowUpSequence, GeneratedImage, Insight, InventoryRecord, MediaAsset, Order, PipelineStage, Product,
  SocialIntegration, Warehouse, ProductVariant, MediaFolder,
} from './types'
import { generatePostsForWeek, uid, nowIso, taskFromCommand, parseCommand, type ParsedCommand } from './engine'
import { useSaas, markLiveSlice } from './saas'
import { api, tempId, isTempId } from './api'
import { toast } from '@/hooks/use-toast'
import type { WorkspaceData } from './workspace-data'

export type ViewId =
  | 'landing' | 'dashboard' | 'agent' | 'social' | 'studio' | 'inbox' | 'whatsapp'
  | 'comments' | 'leads' | 'customers' | 'products' | 'orders' | 'followups'
  | 'ads' | 'analytics' | 'approvals' | 'integrations' | 'settings'
  | 'team' | 'roles' | 'audit' | 'account' | 'workspace'
  | 'calendar' | 'media' | 'accounts' | 'inventory' | 'workspaces'

interface AimState {
  // data (server-backed workspace snapshot)
  integrations: SocialIntegration[]
  accountGroups: AccountGroup[]
  products: Product[]
  content: ContentItem[]
  images: GeneratedImage[]
  customers: Customer[]
  conversations: Conversation[]
  comments: CommentItem[]
  orders: Order[]
  sequences: FollowUpSequence[]
  enrollments: FollowUpEnrollment[]
  campaigns: AdCampaign[]
  metrics: DayMetric[]
  insights: Insight[]
  approvals: Approval[]
  tasks: AiTask[]
  activities: AiActivity[]
  profile: BusinessProfile
  aiConfig: AiConfig
  warehouses: Warehouse[]
  variants: ProductVariant[]
  inventory: InventoryRecord[]
  media: MediaAsset[]
  mediaFolders: MediaFolder[]
  notifications: AppNotification[]

  // ui
  view: ViewId
  entered: boolean
  selectedCustomerId: string | null
  selectedConversationId: string | null
  selectedProductId: string | null
  inboxChannelFilter: string

  // hydration
  hydrateWorkspace: (data: WorkspaceData) => void
  setInsights: (list: Insight[]) => void

  // actions — ui
  enter: () => void
  setView: (v: ViewId) => void
  selectCustomer: (id: string | null) => void
  selectConversation: (id: string | null) => void
  selectProduct: (id: string | null) => void
  setInboxChannelFilter: (f: string) => void

  // actions — integrations
  connectIntegration: (id: string) => void
  disconnectIntegration: (id: string) => void
  applyHealthReports: (reports: { accountId: string; state: 'healthy' | 'degraded' | 'invalid'; detail: string }[]) => void
  addSandboxAccount: (platform: string, onDone?: () => void) => void
  syncIntegration: (id: string) => void

  // actions — products
  updateProduct: (id: string, patch: Partial<Product>) => void
  addProduct: (p: Product) => void

  // actions — content
  addContent: (items: ContentItem[]) => void
  updateContent: (id: string, patch: Partial<ContentItem>) => void
  duplicateContent: (id: string) => void
  deleteContent: (id: string) => void
  scheduleContent: (id: string, when: string) => void
  publishContent: (id: string, destinations?: { accountId: string; payload?: Record<string, unknown> }[]) => void
  retryDestination: (destinationId: string) => void

  // actions — images
  addImage: (img: GeneratedImage) => void

  // actions — crm
  updateCustomer: (id: string, patch: Partial<Customer>) => void
  advanceStage: (id: string) => void

  // actions — conversations
  addConversationMessage: (convId: string, from: 'customer' | 'ai' | 'owner', text: string) => void
  markConversationRead: (convId: string) => void
  setConversationStatus: (convId: string, status: ConversationStatus) => void

  // actions — crm (pipeline drag & drop)
  setLeadStage: (customerId: string, stage: PipelineStage) => void

  // actions — comments
  setCommentStatus: (id: string, status: CommentItem['status']) => void
  updateComment: (id: string, patch: Partial<CommentItem>) => void

  // actions — orders
  updateOrderStatus: (id: string, status: Order['status']) => void
  addOrder: (o: Order) => void

  // actions — follow-ups
  toggleSequence: (id: string) => void
  updateSequence: (id: string, patch: Partial<FollowUpSequence>) => void
  addEnrollment: (e: FollowUpEnrollment) => void

  // actions — ads
  addCampaign: (c: AdCampaign) => void
  updateCampaign: (id: string, patch: Partial<AdCampaign>) => void

  // actions — notifications
  markNotificationRead: (id: string) => void
  markAllNotificationsRead: () => void
  addNotification: (n: Omit<AppNotification, 'id' | 'at' | 'read'>) => void

  // actions — realtime (server push via socket.io; dedup-safe, permission-aware)
  receiveRealtime: (event: string, payload: unknown) => void

  // actions — media library
  updateMedia: (id: string, patch: Partial<MediaAsset>) => void
  deleteMedia: (id: string) => void
  addMedia: (m: MediaAsset) => void

  // actions — inventory
  adjustInventory: (id: string, delta: number) => void
  setInventoryThreshold: (id: string, threshold: number) => void

  // actions — social accounts (multi-account management)
  setDefaultAccount: (id: string) => void
  toggleAccountDisabled: (id: string) => void
  removeAccount: (id: string) => void
  setAccountGroup: (id: string, groupId: string | null) => void

  // actions — approvals
  addApproval: (a: Approval) => void
  resolveApproval: (id: string, decision: 'approved' | 'rejected', preview?: string) => void
  updateApproval: (id: string, patch: Partial<Approval>) => void

  // actions — ai
  runCommand: (command: string) => ParsedCommand
  advanceTask: (id: string) => void
  completeTask: (id: string, result?: string) => void
  addActivity: (a: Omit<AiActivity, 'id' | 'time'>) => void
  updateProfile: (patch: Partial<BusinessProfile>) => void
  updateAiConfig: (patch: Partial<AiConfig>) => void
  addInsight: (i: Insight) => void
}

// ─── optimistic-sync plumbing ────────────────────────────────────────────────

const tempMap = new Map<string, string>()
const resolveId = (id: string) => tempMap.get(id) ?? id

async function serverSync(fn: () => Promise<unknown>, onFail?: () => void) {
  try {
    await fn()
  } catch (e) {
    onFail?.()
    if (typeof window !== 'undefined' && e instanceof Error && !(e as { status?: number }).status) {
      // network-level failure — surface once the API layer hasn't already toasted
      window.dispatchEvent(new CustomEvent('aim-error', { detail: e.message }))
    }
    // 403s were already surfaced as aim-denied toasts by the api layer
  }
}

export const useAim = create<AimState>((set, get) => ({
  integrations: [],
  accountGroups: [],
  products: [],
  content: [],
  images: [],
  customers: [],
  conversations: [],
  comments: [],
  orders: [],
  sequences: [],
  enrollments: [],
  campaigns: [],
  metrics: seed.metrics,
  insights: [],
  approvals: [],
  tasks: [],
  activities: [],
  profile: seed.businessProfile,
  aiConfig: seed.aiConfig,
  warehouses: [],
  variants: [],
  inventory: [],
  media: [],
  mediaFolders: [],
  notifications: [],

  view: 'landing',
  entered: false,
  selectedCustomerId: null,
  selectedConversationId: null,
  selectedProductId: null,
  inboxChannelFilter: 'all',

  hydrateWorkspace: (data) => {
    const wsMeta = (data as WorkspaceData & { workspace?: { id: string } }).workspace
    if (wsMeta?.id) markLiveSlice(wsMeta.id)
    set({
      integrations: data.integrations ?? [],
      accountGroups: data.accountGroups ?? [],
      products: data.products ?? [],
      content: data.content ?? [],
      images: data.images ?? [],
      customers: data.customers ?? [],
      conversations: data.conversations ?? [],
      comments: data.comments ?? [],
      orders: data.orders ?? [],
      sequences: data.sequences ?? [],
      enrollments: data.enrollments ?? [],
      campaigns: data.campaigns ?? [],
      metrics: data.metrics?.length ? data.metrics : seed.metrics,
      insights: data.insights ?? [],
      approvals: data.approvals ?? [],
      tasks: data.tasks ?? [],
      activities: data.activities ?? [],
      profile: data.profile ?? seed.businessProfile,
      aiConfig: data.aiConfig ?? seed.aiConfig,
      warehouses: data.warehouses ?? [],
      variants: data.variants ?? [],
      inventory: data.inventory ?? [],
      media: data.media ?? [],
      mediaFolders: data.mediaFolders ?? [],
      notifications: data.notifications ?? [],
      selectedCustomerId: null,
      selectedConversationId: null,
      view: 'dashboard',
    })
    tempMap.clear()
  },

  setInsights: (list) => set({ insights: list }),

  enter: () => set({ entered: true, view: 'dashboard' }),
  setView: (v) => set({ view: v }),
  selectCustomer: (id) => set({ selectedCustomerId: id }),
  selectConversation: (id) => set({ selectedConversationId: id }),
  selectProduct: (id) => set({ selectedProductId: id }),
  setInboxChannelFilter: (f) => set({ inboxChannelFilter: f }),

  // ── integrations ─────────────────────────────────────────────────────────
  connectIntegration: (id) => {
    const target = get().integrations.find(i => i.id === id)
    if (!useSaas.getState().requirePermission('integrations.connect', 'Connect account', target ? `${target.platform} · ${target.handle}` : id)) return
    set(s => ({
      integrations: s.integrations.map(i => i.id === id ? {
        ...i, status: 'connected', connectedAt: nowIso(), lastSync: nowIso(),
        permissions: ['Publish content', 'Read comments', 'Read & reply messages', 'Read insights'],
      } : i),
    }))
    serverSync(() => api(`/api/integrations/${resolveId(id)}`, { method: 'PATCH', body: { action: 'connect' } }).then(r => {
      const acc = (r as { account?: SocialIntegration }).account
      if (acc) set(s => ({ integrations: s.integrations.map(i => i.id === id ? acc : i) }))
    }))
  },
  disconnectIntegration: (id) => {
    const target = get().integrations.find(i => i.id === id)
    if (!useSaas.getState().requirePermission('integrations.disconnect', 'Disconnect account', target ? `${target.platform} · ${target.handle}` : id)) return
    set(s => ({
      integrations: s.integrations.map(i => i.id === id ? { ...i, status: 'disconnected', permissions: [], connectedAt: undefined } : i),
    }))
    serverSync(() => api(`/api/integrations/${resolveId(id)}`, { method: 'PATCH', body: { action: 'disconnect' } }).then(r => {
      const acc = (r as { account?: SocialIntegration }).account
      if (acc) set(s => ({ integrations: s.integrations.map(i => i.id === id ? acc : i) }))
    }))
  },
  syncIntegration: (id) => {
    set(s => ({ integrations: s.integrations.map(i => i.id === id ? { ...i, lastSync: nowIso() } : i) }))
    serverSync(() => api(`/api/integrations/${resolveId(id)}`, { method: 'PATCH', body: { action: 'sync' } }).then(r => {
      const acc = (r as { account?: SocialIntegration }).account
      if (acc) set(s => ({ integrations: s.integrations.map(i => i.id === id ? acc : i) }))
    }))
  },

  /** Applies connection-health sweep results to the in-memory accounts. */
  applyHealthReports: (reports) => {
    set(s => ({
      integrations: s.integrations.map(i => {
        const r = reports.find(x => x.accountId === i.id)
        return r ? { ...i, healthStatus: r.state, healthDetail: r.detail, lastHealthCheck: nowIso(), status: r.state === 'invalid' ? 'error' : r.state === 'degraded' ? 'expiring' : i.status } : i
      }),
    }))
  },

  /** Creates an honest sandbox account when the deployment has no platform credentials. */
  addSandboxAccount: (platform, onDone) => {
    if (!useSaas.getState().requirePermission('integrations.connect', 'Connect account', platform)) return
    serverSync(() => api('/api/integrations/sandbox-connect', { method: 'POST', body: { platform } }).then(r => {
      const acc = (r as { account?: SocialIntegration }).account
      if (acc) set(s => ({ integrations: s.integrations.some(i => i.id === acc.id) ? s.integrations : [...s.integrations, acc] }))
      if (onDone) onDone()
    }))
  },

  // ── products ─────────────────────────────────────────────────────────────
  updateProduct: (id, patch) => {
    const target = get().products.find(p => p.id === id)
    if (!useSaas.getState().requirePermission('products.update', 'Update product', target?.name ?? id)) return
    set(s => ({ products: s.products.map(p => p.id === id ? { ...p, ...patch } : p) }))
    serverSync(() => api(`/api/products/${resolveId(id)}`, { method: 'PATCH', body: patch }).then(r => {
      const p = (r as { product?: Product }).product
      if (p) set(s => ({ products: s.products.map(x => x.id === id ? p : x) }))
    }))
  },

  addProduct: (p) => {
    if (!useSaas.getState().requirePermission('products.create', 'Create product', p.name)) return
    const temp = tempId('p')
    set(s => ({ products: [...s.products, { ...p, id: temp }] }))
    tempMap.set(temp, temp)
    serverSync(
      () => api('/api/products', { method: 'POST', body: p }).then(r => {
        const real = (r as { product?: Product }).product
        if (!real) return
        tempMap.set(temp, real.id)
        set(s => ({ products: s.products.map(x => x.id === temp ? real : x) }))
      }),
      () => set(s => ({ products: s.products.filter(x => x.id !== temp) })),
    )
  },

  // ── content ──────────────────────────────────────────────────────────────
  addContent: (items) => {
    if (!useSaas.getState().requirePermission('content.create', 'Create content', `${items.length} item(s)`)) return
    const temps = items.map(i => {
      const t = tempId('c')
      tempMap.set(t, t)
      return { temp: t, item: { ...i, id: t } }
    })
    set(s => ({ content: [...temps.map(t => t.item), ...s.content] }))
    serverSync(
      () => api('/api/content', { method: 'POST', body: { items } }).then(r => {
        const real = (r as { items?: ContentItem[] }).items ?? []
        temps.forEach((t, i) => {
          const rr = real[i]
          if (!rr) return
          tempMap.set(t.temp, rr.id)
          set(s => ({ content: s.content.map(c => c.id === t.temp ? rr : c) }))
        })
      }),
      () => set(s => ({ content: s.content.filter(c => !temps.some(t => t.temp === c.id)) })),
    )
  },
  updateContent: (id, patch) => {
    const target = get().content.find(c => c.id === id)
    if (!useSaas.getState().requirePermission('content.update', 'Edit content', target?.title ?? id)) return
    set(s => ({ content: s.content.map(c => c.id === id ? { ...c, ...patch } : c) }))
    serverSync(() => api(`/api/content/${resolveId(id)}`, { method: 'PATCH', body: patch }).then(r => {
      const item = (r as { item?: ContentItem }).item
      if (item) set(s => ({ content: s.content.map(c => c.id === id ? item : c) }))
    }))
  },
  duplicateContent: (id) => {
    if (!useSaas.getState().requirePermission('content.create', 'Duplicate content', id)) return
    const source = get().content.find(x => x.id === id)
    if (!source) return
    const copy: ContentItem = { ...source, id: tempId('c'), title: `${source.title} (copy)`, status: 'draft', createdAt: nowIso(), scheduledAt: undefined, publishedAt: undefined, engagement: undefined }
    tempMap.set(copy.id, copy.id)
    set(s => ({ content: [copy, ...s.content] }))
    serverSync(
      () => api('/api/content', { method: 'POST', body: { items: [{ ...source, title: `${source.title} (copy)`, status: 'draft' }] } }).then(r => {
        const real = (r as { items?: ContentItem[] }).items?.[0]
        if (!real) return
        tempMap.set(copy.id, real.id)
        set(s => ({ content: s.content.map(c => c.id === copy.id ? real : c) }))
      }),
      () => set(s => ({ content: s.content.filter(c => c.id !== copy.id) })),
    )
  },
  deleteContent: (id) => {
    if (!useSaas.getState().requirePermission('content.delete', 'Delete content', id)) return
    const snapshot = get().content
    set(s => ({ content: s.content.filter(c => c.id !== id) }))
    serverSync(
      () => api(`/api/content/${resolveId(id)}`, { method: 'DELETE' }),
      () => set({ content: snapshot }),
    )
  },
  scheduleContent: (id, when) => {
    const target = get().content.find(c => c.id === id)
    if (!useSaas.getState().requirePermission('content.update', 'Schedule content', target?.title ?? id)) return
    set(s => ({ content: s.content.map(c => c.id === id ? { ...c, status: 'scheduled', scheduledAt: when } : c) }))
    serverSync(() => api(`/api/content/${resolveId(id)}`, { method: 'PATCH', body: { status: 'scheduled', scheduledAt: when } }).then(r => {
      const item = (r as { item?: ContentItem }).item
      if (item) set(s => ({ content: s.content.map(c => c.id === id ? item : c) }))
    }))
  },
  publishContent: (id, destinations?) => {
    const target = get().content.find(c => c.id === id)
    if (!useSaas.getState().requirePermission('content.publish', 'Publish content', target?.title ?? id)) return
    serverSync(() => api(`/api/content/${resolveId(id)}/publish`, {
      method: 'POST',
      body: destinations?.length ? { destinations } : {},
    }).then(r => {
      const res = r as { content?: ContentItem; summary?: { aggregate: string; published: number; failed: number; unsupported: number; total: number } }
      if (res.content) {
        set(s => ({ content: s.content.map(c => c.id === id ? res.content! : c) }))
      }
      // honest aggregate toast — partial results are never presented as full success
      if (res.content) {
        const st = res.content.status
        if (st === 'published') toast({ title: 'Published', description: `Delivered to every destination${res.summary?.unsupported ? ` (${res.summary.unsupported} unavailable)` : ''}` })
        else if (st === 'partial') toast({ title: 'Partially published', description: `Some destinations succeeded — ${res.summary?.failed ?? 0} failed, ${res.summary?.unsupported ?? 0} unavailable. Retry failed ones from the post detail.`, variant: 'destructive' })
        else if (st === 'failed') toast({ title: 'Publishing failed', description: res.summary?.unsupported ? `${res.summary.unsupported} destination${res.summary.unsupported === 1 ? ' is' : 's are'} unavailable on the official platform API.` : 'See destination details for platform errors.', variant: 'destructive' })
      }
    }).catch(() => {
      // keep previous state — api layer already surfaced the error toast
    }))
  },

  retryDestination: (destinationId) => {
    if (!useSaas.getState().requirePermission('content.publish', 'Retry publishing', destinationId)) return
    const contentId = get().content.find(c => c.destinations?.some(d => d.id === destinationId))?.id
    if (!contentId) return
    serverSync(() => api(`/api/content/destinations/${destinationId}/retry`, { method: 'POST' }).then(r => {
      const outcome = (r as { outcome?: { accountId: string; status: string; error?: ContentDestination['error'] } }).outcome
      if (outcome) {
        set(s => ({
          content: s.content.map(c => c.id !== contentId ? c : {
            ...c,
            destinations: (c.destinations ?? []).map(d => d.id === destinationId ? {
              ...d,
              status: outcome.status as ContentDestination['status'],
              error: outcome.error,
              attempts: d.attempts + 1,
              publishedAt: outcome.status === 'published' ? nowIso() : d.publishedAt,
            } : d),
          }),
        }))
        toast({ title: outcome.status === 'published' ? 'Destination published' : outcome.status === 'unsupported' ? 'Still unavailable' : 'Retry failed', description: outcome.error?.message ?? undefined })
      }
    }))
  },

  addImage: (img) => {
    if (!useSaas.getState().requirePermission('content.create', 'Generate image', img.prompt.slice(0, 60))) return
    set(s => ({ images: [img, ...s.images] }))
  },

  // ── customers & pipeline ─────────────────────────────────────────────────
  updateCustomer: (id, patch) => {
    const target = get().customers.find(c => c.id === id)
    if (!useSaas.getState().requirePermission('customers.update', 'Update customer', target?.name ?? id)) return
    set(s => ({ customers: s.customers.map(c => c.id === id ? { ...c, ...patch } : c) }))
    serverSync(() => api(`/api/customers/${resolveId(id)}`, { method: 'PATCH', body: patch }).then(r => {
      const c = (r as { customer?: Customer }).customer
      if (c) set(s => ({ customers: s.customers.map(x => x.id === id ? c : x) }))
    }))
  },
  advanceStage: (id) => {
    const target = get().customers.find(c => c.id === id)
    if (!useSaas.getState().requirePermission('leads.update', 'Update lead status', target?.name ?? id)) return
    const order: Customer['stage'][] = ['new', 'contacted', 'qualified', 'interested', 'negotiating', 'won']
    const idx = order.indexOf(target?.stage ?? 'new')
    const next = order[Math.min(idx + 1, order.length - 1)]
    if (!target || next === target.stage) return
    set(s => ({ customers: s.customers.map(c => c.id === id ? { ...c, stage: next } : c) }))
    serverSync(() => api(`/api/customers/${resolveId(id)}`, { method: 'PATCH', body: { stage: next } }).then(r => {
      const c = (r as { customer?: Customer }).customer
      if (c) set(s => ({ customers: s.customers.map(x => x.id === id ? c : x) }))
    }))
  },

  setLeadStage: (customerId, stage) => {
    const target = get().customers.find(c => c.id === customerId)
    if (!useSaas.getState().requirePermission('leads.update', 'Move lead stage', target?.name ?? customerId)) return
    const prev = target?.stage
    set(s => ({ customers: s.customers.map(c => c.id === customerId ? { ...c, stage } : c) }))
    serverSync(
      () => api(`/api/customers/${resolveId(customerId)}`, { method: 'PATCH', body: { stage } }).then(r => {
        const c = (r as { customer?: Customer }).customer
        if (c) set(s => ({ customers: s.customers.map(x => x.id === customerId ? c : x) }))
      }),
      () => prev && set(s => ({ customers: s.customers.map(c => c.id === customerId ? { ...c, stage: prev } : c) })),
    )
  },

  // ── conversations ────────────────────────────────────────────────────────
  setConversationStatus: (convId, status) => {
    if (!useSaas.getState().requirePermission('conversations.reply', 'Update conversation status', convId)) return
    set(s => ({ conversations: s.conversations.map(c => c.id === convId ? { ...c, status } : c) }))
    serverSync(() => api(`/api/conversations/${resolveId(convId)}`, { method: 'PATCH', body: { status } }).then(r => {
      const c = (r as { conversation?: Conversation }).conversation
      if (c) set(s => ({ conversations: s.conversations.map(x => x.id === convId ? c : x) }))
    }))
  },

  addConversationMessage: (convId, from, text) => {
    if (from === 'owner' && !useSaas.getState().requirePermission('conversations.reply', 'Reply to customer', convId)) return
    const msg = { id: uid('m'), from, text, time: nowIso() }
    set(s => ({
      conversations: s.conversations.map(c => c.id === convId ? {
        ...c, lastTime: nowIso(),
        messages: [...c.messages, msg],
        unread: from === 'customer' ? c.unread + 1 : c.unread,
      } : c),
    }))
    serverSync(() => api(`/api/conversations/${resolveId(convId)}`, { method: 'POST', body: { from, text } }).then(r => {
      const real = (r as { message?: { id: string }; conversation?: Conversation }).conversation
      if (real) set(s => ({ conversations: s.conversations.map(x => x.id === convId ? real : x) }))
    }))
  },
  markConversationRead: (convId) => {
    set(s => ({ conversations: s.conversations.map(c => c.id === convId ? { ...c, unread: 0 } : c) }))
    serverSync(() => api(`/api/conversations/${resolveId(convId)}`, { method: 'PATCH', body: { read: true } }))
  },

  // ── comments ─────────────────────────────────────────────────────────────
  setCommentStatus: (id, status) => {
    if (!useSaas.getState().requirePermission('conversations.reply', 'Manage comment', id)) return
    set(s => ({ comments: s.comments.map(c => c.id === id ? { ...c, status } : c) }))
    serverSync(() => api(`/api/comments/${resolveId(id)}`, { method: 'PATCH', body: { status } }).then(r => {
      const c = (r as { comment?: CommentItem }).comment
      if (c) set(s => ({ comments: s.comments.map(x => x.id === id ? c : x) }))
    }))
  },
  updateComment: (id, patch) => {
    if (!useSaas.getState().requirePermission('conversations.reply', 'Update comment', id)) return
    set(s => ({ comments: s.comments.map(c => c.id === id ? { ...c, ...patch } : c) }))
    serverSync(() => api(`/api/comments/${resolveId(id)}`, { method: 'PATCH', body: patch }).then(r => {
      const c = (r as { comment?: CommentItem }).comment
      if (c) set(s => ({ comments: s.comments.map(x => x.id === id ? c : x) }))
    }))
  },

  // ── orders ───────────────────────────────────────────────────────────────
  updateOrderStatus: (id, status) => {
    const perm = status === 'cancelled' ? 'orders.cancel' : 'orders.update'
    const target = get().orders.find(o => o.id === id)
    if (!useSaas.getState().requirePermission(perm, 'Update order', target ? `Order ${target.id}` : id)) return
    const prev = target?.status
    set(s => ({ orders: s.orders.map(o => o.id === id ? { ...o, status } : o) }))
    serverSync(
      () => api(`/api/orders/${resolveId(id)}`, { method: 'PATCH', body: { status } }).then(r => {
        const o = (r as { order?: Order }).order
        if (o) set(s => ({ orders: s.orders.map(x => x.id === id ? o : x) }))
      }),
      () => prev && set(s => ({ orders: s.orders.map(o => o.id === id ? { ...o, status: prev } : o) })),
    )
  },
  addOrder: (o) => {
    if (!useSaas.getState().requirePermission('orders.create', 'Create order', `Order ${o.id}`)) return
    const temp = tempId('o')
    tempMap.set(temp, temp)
    set(s => ({ orders: [{ ...o, id: temp }, ...s.orders] }))
    serverSync(
      () => api('/api/orders', { method: 'POST', body: {
        customerId: o.customerId,
        items: o.items.map(i => ({ productId: i.productId, variantId: i.variantId, qty: i.qty })),
        discount: o.discount, shipping: o.shipping, status: o.status, channel: o.channel,
        paymentMethod: o.paymentMethod, shippingAddress: o.shippingAddress,
      } }).then(r => {
        const real = (r as { order?: Order }).order
        if (!real) return
        tempMap.set(temp, real.id)
        set(s => ({ orders: s.orders.map(x => x.id === temp ? real : x) }))
        const ntf = (r as { notifications?: AppNotification[] }).notifications
        void ntf
      }),
      () => set(s => ({ orders: s.orders.filter(x => x.id !== temp) })),
    )
  },

  // ── follow-ups ───────────────────────────────────────────────────────────
  toggleSequence: (id) => {
    if (!useSaas.getState().requirePermission('automations.manage', 'Toggle automation', id)) return
    const prev = get().sequences.find(x => x.id === id)?.active
    set(s => ({ sequences: s.sequences.map(x => x.id === id ? { ...x, active: !x.active } : x) }))
    serverSync(
      () => api(`/api/sequences/${resolveId(id)}`, { method: 'PATCH', body: { active: !prev } }).then(r => {
        const seq = (r as { sequence?: FollowUpSequence }).sequence
        if (seq) set(s => ({ sequences: s.sequences.map(x => x.id === id ? seq : x) }))
      }),
      () => prev !== undefined && set(s => ({ sequences: s.sequences.map(x => x.id === id ? { ...x, active: prev } : x) })),
    )
  },
  updateSequence: (id, patch) => {
    if (!useSaas.getState().requirePermission('automations.manage', 'Update automation', id)) return
    set(s => ({ sequences: s.sequences.map(x => x.id === id ? { ...x, ...patch } : x) }))
    serverSync(() => api(`/api/sequences/${resolveId(id)}`, { method: 'PATCH', body: patch }).then(r => {
      const seq = (r as { sequence?: FollowUpSequence }).sequence
      if (seq) set(s => ({ sequences: s.sequences.map(x => x.id === id ? seq : x) }))
    }))
  },
  addEnrollment: (e) => {
    if (!useSaas.getState().requirePermission('automations.manage', 'Enroll customer in follow-up', e.customerId)) return
    const temp = tempId('enr')
    tempMap.set(temp, temp)
    set(s => ({ enrollments: [{ ...e, id: temp }, ...s.enrollments] }))
    serverSync(
      () => api('/api/enrollments', { method: 'POST', body: { sequenceId: e.sequenceId, customerId: e.customerId, step: e.step, nextActionAt: e.nextActionAt, status: e.status } }).then(r => {
        const real = (r as { enrollment?: FollowUpEnrollment }).enrollment
        if (!real) return
        tempMap.set(temp, real.id)
        set(s => ({ enrollments: s.enrollments.map(x => x.id === temp ? real : x) }))
      }),
      () => set(s => ({ enrollments: s.enrollments.filter(x => x.id !== temp) })),
    )
  },

  // ── ads ──────────────────────────────────────────────────────────────────
  addCampaign: (c) => {
    if (!useSaas.getState().requirePermission('ads.create', 'Create campaign', c.name)) return
    const temp = tempId('cmp')
    tempMap.set(temp, temp)
    set(s => ({ campaigns: [{ ...c, id: temp }, ...s.campaigns] }))
    serverSync(
      () => api('/api/campaigns', { method: 'POST', body: {
        name: c.name, platform: c.platform, objective: c.objective, status: c.status,
        audience: c.audience, dailyBudget: c.dailyBudget, startDate: c.startDate,
        structure: c.structure, adSetsDetail: c.adSetsDetail, creatives: c.creatives, createdBy: c.createdBy,
      } }).then(r => {
        const real = (r as { campaign?: AdCampaign }).campaign
        if (!real) return
        tempMap.set(temp, real.id)
        set(s => ({ campaigns: s.campaigns.map(x => x.id === temp ? real : x) }))
      }),
      () => set(s => ({ campaigns: s.campaigns.filter(x => x.id !== temp) })),
    )
  },

  // ── notifications ────────────────────────────────────────────────────────
  markNotificationRead: (id) => {
    set(s => ({ notifications: s.notifications.map(n => n.id === id ? { ...n, read: true } : n) }))
    serverSync(() => api('/api/notifications', { method: 'POST', body: { action: 'read', id } }))
  },
  markAllNotificationsRead: () => {
    set(s => ({ notifications: s.notifications.map(n => ({ ...n, read: true })) }))
    serverSync(() => api('/api/notifications', { method: 'POST', body: { action: 'read_all' } }))
  },
  addNotification: (n) => set(s => ({
    notifications: [{ ...n, id: uid('ntf'), at: nowIso(), read: false }, ...s.notifications],
  })),

  // ── realtime (server push; read-only convenience merges, never authoritative) ──
  receiveRealtime: (event, payload) => {
    const saas = useSaas.getState()
    const p = (payload ?? {}) as Record<string, unknown>
    switch (event) {
      case 'notification:new': {
        const n = payload as AppNotification
        if (!n?.id) break
        set(s => (s.notifications.some(x => x.id === n.id) ? s : { notifications: [n, ...s.notifications] }))
        break
      }
      case 'inbox:message': {
        if (!saas.can('conversations.view')) break
        const { conversationId, message, conversation, customer } = p as {
          conversationId: string; message: Conversation['messages'][number]; conversation?: Conversation; customer?: Customer
        }
        if (!conversationId || !message?.id) break
        const member = saas.currentMember()
        const me = saas.currentUser()
        if (member?.assignedOnly && me && conversation?.assigneeId && conversation.assigneeId !== me.id) break
        set(s => {
          const existing = s.conversations.find(c => c.id === conversationId)
          if (!existing) {
            return conversation && !s.conversations.some(c => c.id === conversation.id)
              ? { conversations: [conversation, ...s.conversations] }
              : s
          }
          if (existing.messages.some(m => m.id === message.id)) return s
          return {
            conversations: s.conversations.map(c => c.id === conversationId ? {
              ...c,
              lastTime: message.time,
              unread: c.unread + 1,
              messages: [...c.messages, message],
              status: conversation?.status ?? c.status,
            } : c),
          }
        })
        if (customer) {
          set(s => (s.customers.some(c => c.id === customer.id)
            ? { customers: s.customers.map(c => c.id === customer.id ? { ...c, lastActive: customer.lastActive, leadScore: customer.leadScore } : c) }
            : s))
        }
        break
      }
      case 'comments:new': {
        if (!saas.can('comments.view')) break
        const c = payload as CommentItem
        if (!c?.id) break
        set(s => (s.comments.some(x => x.id === c.id) ? s : { comments: [c, ...s.comments] }))
        break
      }
      case 'content:published': {
        if (!saas.can('content.view') && !saas.can('content.create')) break
        const { id, status, publishedAt } = p as { id: string; status: ContentItem['status']; publishedAt?: string }
        if (!id) break
        set(s => ({ content: s.content.map(c => c.id === id ? { ...c, status, ...(publishedAt ? { publishedAt } : {}) } : c) }))
        break
      }
      case 'approvals:resolved': {
        const { id, decision } = p as { id: string; decision: 'approved' | 'rejected' }
        if (!id) break
        set(s => ({ approvals: s.approvals.map(a => a.id === id ? { ...a, status: decision } : a) }))
        break
      }
      case 'content:updated': {
        if (!saas.can('content.view') && !saas.can('content.create')) break
        const { id, status, publishedAt } = p as { id: string; status?: ContentItem['status']; publishedAt?: string }
        if (!id || !status) break
        set(s => ({ content: s.content.map(c => c.id === id ? { ...c, status, ...(publishedAt ? { publishedAt } : {}) } : c) }))
        break
      }
      case 'destination:updated': {
        if (!saas.can('content.view') && !saas.can('content.create')) break
        const { contentId, destinationId, status, mode, error, providerPostId, permalink } = p as {
          contentId: string; destinationId: string; status: ContentDestination['status']
          mode?: 'live' | 'sandbox'; error?: ContentDestination['error']; providerPostId?: string; permalink?: string
        }
        if (!contentId || !destinationId || !status) break
        set(s => ({
          content: s.content.map(c => c.id !== contentId ? c : {
            ...c,
            destinations: (c.destinations ?? []).map(d => d.id === destinationId ? {
              ...d, status, ...(mode ? { mode } : {}), ...(error !== undefined ? { error } : {}),
              ...(providerPostId ? { providerPostId } : {}), ...(permalink ? { permalink } : {}),
              lastAttemptAt: new Date().toISOString(),
              ...(status === 'published' ? { publishedAt: new Date().toISOString() } : {}),
            } : d),
          }),
        }))
        break
      }
      default:
        break
    }
  },

  // ── media ────────────────────────────────────────────────────────────────
  updateMedia: (id, patch) => {
    set(s => ({ media: s.media.map(m => m.id === id ? { ...m, ...patch } : m) }))
    serverSync(() => api(`/api/media/${resolveId(id)}`, { method: 'PATCH', body: patch }).then(r => {
      const m = (r as { asset?: MediaAsset }).asset
      if (m) set(s => ({ media: s.media.map(x => x.id === id ? m : x) }))
    }))
  },
  deleteMedia: (id) => {
    const snapshot = get().media
    set(s => ({ media: s.media.filter(m => m.id !== id) }))
    serverSync(
      () => api(`/api/media/${resolveId(id)}`, { method: 'DELETE' }),
      () => set({ media: snapshot }),
    )
  },
  addMedia: (m) => {
    const temp = tempId('md')
    tempMap.set(temp, temp)
    set(s => ({ media: [{ ...m, id: temp }, ...s.media] }))
    serverSync(
      () => api('/api/media', { method: 'POST', body: { asset: m } }).then(r => {
        const real = (r as { asset?: MediaAsset }).asset
        if (!real) return
        tempMap.set(temp, real.id)
        set(s => ({ media: s.media.map(x => x.id === temp ? real : x) }))
      }),
      () => set(s => ({ media: s.media.filter(x => x.id !== temp) })),
    )
  },

  // ── inventory ────────────────────────────────────────────────────────────
  adjustInventory: (id, delta) => {
    const target = get().inventory.find(i => i.id === id)
    if (!useSaas.getState().requirePermission('inventory.update', 'Adjust stock', target?.sku ?? id)) return
    set(s => ({
      inventory: s.inventory.map(i => i.id === id ? { ...i, available: Math.max(0, i.available + delta), updatedAt: nowIso() } : i),
    }))
    serverSync(() => api(`/api/inventory/${resolveId(id)}`, { method: 'PATCH', body: { delta } }).then(r => {
      const rec = (r as { record?: InventoryRecord }).record
      if (rec) set(s => ({ inventory: s.inventory.map(x => x.id === id ? rec : x) }))
    }))
  },
  setInventoryThreshold: (id, threshold) => {
    if (!useSaas.getState().requirePermission('inventory.update', 'Set low-stock threshold', id)) return
    set(s => ({ inventory: s.inventory.map(i => i.id === id ? { ...i, lowStockThreshold: threshold, updatedAt: nowIso() } : i) }))
    serverSync(() => api(`/api/inventory/${resolveId(id)}`, { method: 'PATCH', body: { threshold } }).then(r => {
      const rec = (r as { record?: InventoryRecord }).record
      if (rec) set(s => ({ inventory: s.inventory.map(x => x.id === id ? rec : x) }))
    }))
  },

  // ── social accounts ──────────────────────────────────────────────────────
  setDefaultAccount: (id) => {
    if (!useSaas.getState().requirePermission('integrations.connect', 'Set default account', id)) return
    set(s => {
      const target = s.integrations.find(i => i.id === id)
      if (!target) return {}
      return {
        integrations: s.integrations.map(i =>
          i.id === id ? { ...i, isDefault: true } : i.platform === target.platform ? { ...i, isDefault: false } : i),
      }
    })
    serverSync(() => api(`/api/integrations/${resolveId(id)}`, { method: 'PATCH', body: { action: 'set_default' } }))
  },
  toggleAccountDisabled: (id) => {
    const target = get().integrations.find(i => i.id === id)
    if (!useSaas.getState().requirePermission('integrations.disconnect', target?.disabled ? 'Enable account' : 'Disable account', target ? `${target.platform} · ${target.handle}` : id)) return
    set(s => ({ integrations: s.integrations.map(i => i.id === id ? { ...i, disabled: !i.disabled } : i) }))
    serverSync(() => api(`/api/integrations/${resolveId(id)}`, { method: 'PATCH', body: { action: 'toggle_disabled' } }).then(r => {
      const acc = (r as { account?: SocialIntegration }).account
      if (acc) set(s => ({ integrations: s.integrations.map(i => i.id === id ? acc : i) }))
    }))
  },
  removeAccount: (id) => {
    const target = get().integrations.find(i => i.id === id)
    if (!useSaas.getState().requirePermission('integrations.disconnect', 'Remove account', target ? `${target.platform} · ${target.handle}` : id)) return
    const snapshot = get().integrations
    set(s => ({ integrations: s.integrations.filter(i => i.id !== id) }))
    useSaas.getState().logAudit({ category: 'integrations', action: 'Removed account', resource: target ? `${target.platform} · ${target.handle}` : id })
    serverSync(
      () => api(`/api/integrations/${resolveId(id)}`, { method: 'PATCH', body: { action: 'remove' } }),
      () => set({ integrations: snapshot }),
    )
  },
  setAccountGroup: (id, groupId) => {
    set(s => ({ integrations: s.integrations.map(i => i.id === id ? { ...i, groupId: groupId ?? undefined } : i) }))
    serverSync(() => api(`/api/integrations/${resolveId(id)}`, { method: 'PATCH', body: { action: 'set_group', groupId } }))
  },
  updateCampaign: (id, patch) => {
    const target = get().campaigns.find(c => c.id === id)
    // budget changes are the sensitive operation — ads.budget is required
    const perm = patch.dailyBudget !== undefined && target?.dailyBudget !== patch.dailyBudget ? 'ads.budget' : 'ads.update'
    if (!useSaas.getState().requirePermission(perm, perm === 'ads.budget' ? 'Change budget' : 'Update campaign', target?.name ?? id)) return
    const prevBudget = target?.dailyBudget
    set(s => ({ campaigns: s.campaigns.map(c => c.id === id ? { ...c, ...patch } : c) }))
    if (patch.dailyBudget !== undefined) {
      useSaas.getState().logAudit({ category: 'ads', action: 'Campaign budget change', resource: target?.name ?? id, detail: `Daily budget: ${prevBudget} → ${patch.dailyBudget}` })
    }
    serverSync(
      () => api(`/api/campaigns/${resolveId(id)}`, { method: 'PATCH', body: patch }).then(r => {
        const c = (r as { campaign?: AdCampaign }).campaign
        if (c) set(s => ({ campaigns: s.campaigns.map(x => x.id === id ? c : x) }))
      }),
      () => prevBudget !== undefined && patch.dailyBudget !== undefined && set(s => ({ campaigns: s.campaigns.map(c => c.id === id ? { ...c, dailyBudget: prevBudget } : c) })),
    )
  },

  // ── approvals ────────────────────────────────────────────────────────────
  addApproval: (a) => set(s => ({ approvals: [a, ...s.approvals] })),
  resolveApproval: (id, decision, preview) => {
    const local = get().approvals.find(a => a.id === id)
    set(s => ({ approvals: s.approvals.map(a => a.id === id ? { ...a, status: decision, ...(preview ? { preview } : {}) } : a) }))
    serverSync(() => api(`/api/approvals/${resolveId(id)}/resolve`, { method: 'POST', body: { decision, preview: preview ?? local?.preview } }).then(r => {
      const res = r as { approval?: Approval; content?: ContentItem[]; campaigns?: AdCampaign[]; task?: AiTask }
      set(s => {
        const approvals = s.approvals.map(a => a.id === id ? (res.approval ?? a) : a)
        let content = s.content
        let campaigns = s.campaigns
        let tasks = s.tasks
        if (res.content?.length) content = [...res.content, ...s.content.filter(c => !res.content!.some(rc => rc.id === c.id))]
        if (res.campaigns?.length) campaigns = s.campaigns.map(c => res.campaigns!.find(rc => rc.id === c.id) ?? c)
        if (res.task) tasks = s.tasks.map(t => t.approvalId === id ? { ...res.task!, id: t.id } : t)
        return { approvals, content, campaigns, tasks }
      })
    }))
  },
  updateApproval: (id, patch) => set(s => ({ approvals: s.approvals.map(a => a.id === id ? { ...a, ...patch } : a) })),

  // ── AI ───────────────────────────────────────────────────────────────────
  runCommand: (command) => {
    const parsed = parseCommand(command, get().products)
    const saas = useSaas.getState()
    // ── AI permission gate (client mirror; the server re-checks) ──
    const requiredPerm = permissionForIntent(parsed.intent)
    if (!saas.can(requiredPerm)) {
      const member = saas.currentMember()
      const roleName = member ? saas.memberRole(member)?.name : undefined
      const refused = `I can't do that. This action needs the "${requiredPerm}" permission, and your role (${roleName ?? 'unknown'}) doesn't include it. Ask a workspace admin or the owner.`
      saas.logAiAction('AI command refused — missing permission', command.slice(0, 80), `Required: ${requiredPerm}`, 'denied')
      set(s => ({
        activities: [{ id: uid('act'), time: nowIso(), kind: 'system' as const, text: `AI refused command "${command}" — missing permission ${requiredPerm}`, view: 'agent' }, ...s.activities],
      }))
      return { ...parsed, refused }
    }
    // instant local task + approval for responsive UI, then reconcile with the server (real LLM plan)
    const task = taskFromCommand(command, parsed)
    const localTaskId = task.id
    const localApprovalId = uid('apr')
    let approvalId: string | undefined
    if (parsed.requiresApproval) {
      approvalId = localApprovalId
      set(s => ({ approvals: [{
        id: localApprovalId, type: approvalTypeFor(parsed.intent), action: parsed.summary,
        reasoning: `You asked me to "${command}". I matched it to my playbook and prepared ${parsed.steps.length} steps using your products, brand voice and past performance.`,
        target: parsed.productName ?? 'All connected channels',
        preview: parsed.steps.map(s => `• ${s.step}`).join('\n'),
        expectedResult: parsed.result,
        status: 'pending', createdAt: nowIso(),
      }, ...s.approvals] }))
    }
    const withApproval: AiTask = { ...task, approvalId, steps: task.steps.map((s, i) => i === 0 ? { ...s, status: 'done' as const } : s) }
    set(s => ({
      tasks: [withApproval, ...s.tasks],
      activities: [{ id: uid('act'), time: nowIso(), kind: 'system', text: `New command received: "${command}" → ${parsed.summary}`, view: 'agent' }, ...s.activities],
    }))
    saas.logAiAction(parsed.requiresApproval ? 'AI prepared action (awaiting approval)' : 'AI executed command', parsed.productName ? `${parsed.summary} · ${parsed.productName}` : parsed.summary, `Command: "${command}"`)
    // server round-trip: real LLM planning + durable rows + authoritative audit
    void api('/api/ai/command', { method: 'POST', body: { command } }).then(r => {
      const res = r as { parsed?: ParsedCommand; task?: AiTask; approval?: Approval; activity?: AiActivity; refused?: boolean }
      if (res.refused && res.parsed?.refused) {
        // server denied (e.g. stale permissions) — roll back the optimistic items
        set(s => ({
          tasks: s.tasks.filter(t => t.id !== localTaskId),
          approvals: s.approvals.filter(a => a.id !== localApprovalId),
          activities: res.activity ? [res.activity, ...s.activities] : s.activities,
        }))
        return
      }
      set(s => {
        let tasks = s.tasks
        let approvals = s.approvals
        if (res.task) tasks = s.tasks.map(t => t.id === localTaskId ? { ...res.task!, id: t.id } : t)
        if (res.approval && localApprovalId) approvals = s.approvals.map(a => a.id === localApprovalId ? { ...res.approval!, id: a.id } : a)
        const activities = res.activity ? [res.activity, ...s.activities] : s.activities
        return { tasks, approvals, activities }
      })
      if (res.task && res.task.approvalId) tempMap.set(localApprovalId, res.task.approvalId)
    }).catch(() => { /* offline: local task remains, next boot reconciles from server */ })
    return parsed
  },

  advanceTask: (id) => {
    set(s => ({
      tasks: s.tasks.map(t => {
        if (t.id !== id) return t
        const idx = t.steps.findIndex(st => st.status !== 'done')
        if (idx === -1) return t
        const steps = t.steps.map((st, i) => i <= idx ? { ...st, status: 'done' as const } : st)
        const progress = Math.round(((idx + 1) / steps.length) * 100)
        return { ...t, steps, progress, status: progress >= 100 ? 'completed' : t.status === 'awaiting_approval' ? 'awaiting_approval' : 'running' }
      }),
    }))
    const isTemp = isTempId(id)
    if (!isTemp) void api(`/api/ai/tasks/${id}`, { method: 'POST', body: { action: 'advance' } }).catch(() => {})
  },
  completeTask: (id, result) => {
    set(s => ({
      tasks: s.tasks.map(t => t.id === id ? { ...t, status: 'completed', progress: 100, result: result ?? t.result, steps: t.steps.map(st => ({ ...st, status: 'done' as const })) } : t),
    }))
    if (!isTempId(id)) void api(`/api/ai/tasks/${id}`, { method: 'POST', body: { action: 'complete', result } }).catch(() => {})
  },

  addActivity: (a) => set(s => ({
    activities: [{ ...a, id: uid('act'), time: nowIso() }, ...s.activities],
  })),
  updateProfile: (patch) => {
    if (!useSaas.getState().requirePermission('workspace.update', 'Update business profile', get().profile.name)) return
    set(s => ({ profile: { ...s.profile, ...patch } }))
    serverSync(() => api('/api/settings/profile', { method: 'PATCH', body: patch }).then(r => {
      const p = (r as { profile?: BusinessProfile }).profile
      if (p) set({ profile: p })
    }))
  },
  updateAiConfig: (patch) => {
    if (!useSaas.getState().requirePermission('ai.configure', 'Configure AI employee', get().profile.name)) return
    set(s => ({ aiConfig: { ...s.aiConfig, ...patch } }))
    serverSync(() => api('/api/settings/ai', { method: 'PATCH', body: patch }).then(r => {
      const c = (r as { aiConfig?: AiConfig }).aiConfig
      if (c) set({ aiConfig: c })
    }))
  },
  addInsight: (i) => set(s => ({ insights: [i, ...s.insights] })),
}))

function approvalTypeFor(intent: ParsedCommand['intent']): Approval['type'] {
  switch (intent) {
    case 'create_posts': return 'publish_content'
    case 'promote_product': return 'publish_content'
    case 'ad_campaign': return 'launch_ads'
    case 'whatsapp_campaign': return 'bulk_message'
    case 'follow_ups': return 'bulk_message'
    default: return 'sensitive_message'
  }
}

// selector helpers
export const weekPlan = (products: Product[], count: number) => generatePostsForWeek(products, count)

/** Map a command intent to the workspace permission it requires. */
function permissionForIntent(intent: ParsedCommand['intent']): string {
  switch (intent) {
    case 'create_posts':
    case 'promote_product':
    case 'campaign_social':
      return 'content.create'
    case 'ad_campaign': return 'ads.create'
    case 'whatsapp_campaign': return 'conversations.reply'
    case 'follow_ups': return 'automations.manage'
    case 'reply_price_comments': return 'conversations.reply'
    case 'sales_report':
    case 'ready_to_buy':
      return 'analytics.view'
    case 'generate_image': return 'content.create'
    default: return 'ai.execute'
  }
}
