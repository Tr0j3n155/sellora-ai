'use client'

import React, { useMemo, useState } from 'react'
import { useAim } from '@/lib/aim/store'
import { useSaas, scopeForAssignee } from '@/lib/aim/saas'
import { clockOf, dateOf, fmtAed, nextBestAction, stockCheckFor, timeAgo, uid, nowIso } from '@/lib/aim/engine'
import { AiBanner, AvatarDot, MockImage, PlatformBadge, PlatformIcon, StatusBadge } from '../platform'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Separator } from '@/components/ui/separator'
import { ScrollArea } from '@/components/ui/scroll-area'
import { cn } from '@/lib/utils'
import { PIPELINE_STAGES, type Channel, type Conversation, type ConversationStatus, Customer } from '@/lib/aim/types'

const CHANNELS: { id: string; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'instagram', label: 'Instagram DMs' },
  { id: 'messenger', label: 'Messenger' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'webchat', label: 'Web chat' },
]

const CONV_STATUSES: ConversationStatus[] = ['new', 'open', 'waiting', 'qualified', 'won', 'lost', 'escalated']

// ─── Customer profile panel ──────────────────────────────────────────────────

function CustomerProfile({ customer, conversations }: { customer: Customer; conversations: Conversation[] }) {
  const store = useAim()
  const [note, setNote] = useState(customer.notes)
  const [noteEditing, setNoteEditing] = useState(false)
  const history = conversations.filter(c => c.customerId === customer.id)
  const stageIdx = PIPELINE_STAGES.findIndex(s => s.id === customer.stage)

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <AvatarDot name={customer.name} color={customer.avatarColor} size="lg" />
          <div className="min-w-0">
            <CardTitle className="truncate text-base">{customer.name}</CardTitle>
            <p className="text-xs text-muted-foreground">{customer.location ?? '—'} · active {timeAgo(customer.lastActive)}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 overflow-y-auto">
        {/* AI next action */}
        <div className="rounded-lg border border-violet-200 bg-violet-50 p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-violet-700">✦ AI next best action</p>
          <p className="mt-1 text-sm text-violet-950">{nextBestAction(customer)}</p>
          <p className="mt-1.5 text-xs text-violet-700">Based on: lead score {customer.leadScore} · intent {customer.intent} · {customer.productsDiscussed.length} product(s) discussed · conversation context</p>
        </div>

        {/* Pipeline stage */}
        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted-foreground">PIPELINE STAGE — AI CAN MOVE THE CUSTOMER</p>
          <div className="flex flex-wrap gap-1">
            {PIPELINE_STAGES.map((s, i) => (
              <span key={s.id} className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold', i <= stageIdx ? 'bg-violet-600 text-white' : 'bg-muted text-zinc-400')}>{s.label}</span>
            ))}
          </div>
          {!['won', 'lost'].includes(customer.stage) && (
            <Button size="sm" variant="outline" className="mt-2" onClick={() => { store.advanceStage(customer.id); store.addActivity({ kind: 'sales', text: `Moved ${customer.name} to the next pipeline stage`, view: 'leads' }) }}>
              Advance stage →
            </Button>
          )}
        </div>

        <Separator />

        <div className="space-y-1 text-sm">
          <p className="text-xs font-semibold text-muted-foreground">CONTACT</p>
          {customer.phone && <p>📞 <a className="text-violet-700 hover:underline" href={`tel:${customer.phone}`}>{customer.phone}</a></p>}
          {customer.email && <p className="truncate">✉ {customer.email}</p>}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {customer.socials.map(s => <PlatformBadge key={s.platform + s.handle} platform={s.platform} />)}
          </div>
        </div>

        <div className="space-y-1.5 text-sm">
          <p className="text-xs font-semibold text-muted-foreground">LEAD SCORE</p>
          <div className="flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: `${customer.leadScore}%` }} />
            </div>
            <span className="text-sm font-bold">{customer.leadScore}</span>
            <StatusBadge status={customer.intent} label={`${customer.intent} intent`} />
          </div>
        </div>

        <div className="space-y-1.5 text-sm">
          <p className="text-xs font-semibold text-muted-foreground">PRODUCTS DISCUSSED</p>
          <div className="flex flex-wrap gap-1">
            {customer.productsDiscussed.map(pid => {
              const p = store.products.find(x => x.id === pid)
              return p ? <Badge key={pid} variant="secondary" className="text-[11px]">{p.motif} {p.name}</Badge> : null
            })}
          </div>
        </div>

        <div className="space-y-1.5 text-sm">
          <p className="text-xs font-semibold text-muted-foreground">PURCHASE HISTORY</p>
          {customer.purchaseHistory.length === 0 && <p className="text-xs text-muted-foreground">No purchases yet</p>}
          {customer.purchaseHistory.map((h, i) => {
            const p = store.products.find(x => x.id === h.productId)
            return (
              <div key={i} className="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs">
                <span>{p?.motif} {p?.name}</span>
                <span className="text-muted-foreground">{dateOf(h.date)} · <span className="font-bold text-emerald-700">{fmtAed(h.amount)}</span></span>
              </div>
            )
          })}
        </div>

        <div className="space-y-1.5 text-sm">
          <p className="text-xs font-semibold text-muted-foreground">TAGS</p>
          <div className="flex flex-wrap gap-1">
            {customer.tags.map(t => <Badge key={t} className="bg-violet-100 text-[11px] text-violet-700">{t}</Badge>)}
          </div>
        </div>

        <div className="space-y-1.5 text-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground">NOTES</p>
            <button onClick={() => setNoteEditing(e => !e)} className="text-[11px] font-semibold text-violet-600 hover:underline">{noteEditing ? 'cancel' : 'edit'}</button>
          </div>
          {noteEditing ? (
            <div className="space-y-2">
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                className="min-h-20 w-full rounded-lg border p-2 text-xs"
                aria-label="Customer notes"
              />
              <Button size="sm" onClick={() => { store.updateCustomer(customer.id, { notes: note }); setNoteEditing(false) }}>Save note</Button>
            </div>
          ) : (
            <p className="rounded-lg bg-muted/60 p-2.5 text-xs leading-relaxed text-zinc-700">{customer.notes || '—'}</p>
          )}
        </div>

        <div className="space-y-1.5 text-sm">
          <p className="text-xs font-semibold text-muted-foreground">PREVIOUS CONVERSATIONS</p>
          {history.map(h => (
            <div key={h.id} className="flex items-center gap-2 text-xs">
              <PlatformIcon platform={h.channel} size="sm" />
              <span className="flex-1 truncate">{h.messages.length} messages</span>
              <StatusBadge status={h.status} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

// ─── Thread panel ────────────────────────────────────────────────────────────

// ─── Stock-aware AI check panel ──────────────────────────────────────────────

function StockCheckPanel({ productId, onSend }: { productId: string | null; onSend: (text: string) => void }) {
  const store = useAim()
  const variants = useAim(s => s.variants)
  const inventory = useAim(s => s.inventory)
  const [step, setStep] = useState(0) // 0 idle · 1 checking · 2 done
  const [variantId, setVariantId] = useState<string | null>(null)
  const product = store.products.find(p => p.id === productId)
  const pVariants = variants.filter(v => v.productId === productId)
  if (!product) return null
  const stock = stockCheckFor(product.id, variantId, inventory)
  const variant = variants.find(v => v.id === variantId)

  const runCheck = () => {
    setStep(1)
    setTimeout(() => setStep(2), 850)
  }

  const availabilityReply = stock.status === 'out'
    ? `Hi! Right now ${product.name}${variant ? ` in ${variant.name}` : ''} is out of stock 😔 I can waitlist you and alert you the second it's back — or show you two very similar pieces that ship today. Which do you prefer?`
    : stock.status === 'low'
      ? `Yes we do! ⚡ ${product.name}${variant ? ` in ${variant.name}` : ''} — only ${stock.total} left in stock. Want me to reserve one before it's gone?`
      : `Yes we do! ✨ ${product.name}${variant ? ` in ${variant.name}` : ''} — ${stock.total} units available and ready to ship. Want me to send the checkout link?`

  return (
    <div className="rounded-lg border border-violet-200 bg-violet-50/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wide text-violet-700">✦ AI stock check — sales workflow</p>
        {step === 0 && <Button size="sm" className="h-7 bg-violet-600 px-2.5 text-[11px] text-white hover:bg-violet-700" onClick={runCheck}>Check availability</Button>}
      </div>
      {step === 0 && (
        <p className="mt-1 text-xs text-muted-foreground">The AI verifies the product, the exact variant and live inventory before promising anything to the customer.</p>
      )}
      {step > 0 && (
        <div className="mt-2 space-y-1 text-xs">
          <p className={cn('flex items-center gap-1.5', step > 0 ? 'text-emerald-700' : 'text-muted-foreground')}>{step > 0 ? '✓' : '◌'} Product found: {product.name}</p>
          <p className={cn('flex items-center gap-1.5', step > 0 ? 'text-emerald-700' : 'text-muted-foreground')}>{step > 0 ? '✓' : '◌'} Variant found: {variant ? variant.name : 'default'}</p>
          {step > 1 && (
            <>
              <p className="flex items-center gap-1.5 text-emerald-700">✓ Inventory checked across {stock.records.length} warehouse(s)</p>
              <p className={cn('mt-1.5 rounded-md px-2 py-1.5 font-bold',
                stock.status === 'out' ? 'bg-rose-100 text-rose-800' : stock.status === 'low' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')}>
                {stock.status === 'out' ? 'Out of stock — waitlist offered' : stock.status === 'low' ? `Low stock: ${stock.total} units — urgency message ready` : `Available: ${stock.total} units`}
              </p>
            </>
          )}
        </div>
      )}
      {pVariants.length > 0 && step > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          <button onClick={() => setVariantId(null)} className={cn('rounded-full border px-2 py-0.5 text-[10px] font-semibold', variantId === null ? 'border-violet-400 bg-violet-100 text-violet-800' : 'bg-white text-muted-foreground')}>Default</button>
          {pVariants.map(v => (
            <button key={v.id} onClick={() => setVariantId(v.id)} className={cn('rounded-full border px-2 py-0.5 text-[10px] font-semibold', variantId === v.id ? 'border-violet-400 bg-violet-100 text-violet-800' : 'bg-white text-muted-foreground')}>{v.name}</button>
          ))}
        </div>
      )}
      {step === 2 && (
        <Button size="sm" variant="outline" className="mt-2 w-full text-[11px]" onClick={() => { onSend(availabilityReply); setStep(0) }}>
          Send availability response →
        </Button>
      )}
    </div>
  )
}

// ─── WhatsApp product card ───────────────────────────────────────────────────

function ProductCardInline({ productId }: { productId: string }) {
  const store = useAim()
  const inventory = useAim(s => s.inventory)
  const product = store.products.find(p => p.id === productId)
  if (!product) return null
  const stock = stockCheckFor(product.id, null, inventory)
  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <MockImage palette={product.palette} motif={product.motif} aspect="16:9" label={`${product.name} product card`} className="rounded-b-none border-0" />
      <div className="space-y-1 p-2.5">
        <p className="text-xs font-bold">{product.name}</p>
        <p className="text-sm font-black text-violet-700">{fmtAed(product.price)}</p>
        <div className="flex items-center gap-1.5">
          <StatusBadge status={stock.status} />
          <span className="text-[10px] text-muted-foreground">{stock.total} units available</span>
        </div>
      </div>
    </div>
  )
}

function Thread({ conversation, customer }: { conversation: Conversation; customer: Customer }) {
  const store = useAim()
  const [draft, setDraft] = useState('')
  const [showCard, setShowCard] = useState(false)
  const account = store.integrations.find(i => i.id === conversation.accountId)
  const product = store.products.find(p => customer.productsDiscussed[0] === p.id)

  const aiSuggestion = useMemo(() => {
    const last = [...conversation.messages].reverse().find(m => m.from === 'customer')
    if (!last) return null
    if (/price|how much|cost/i.test(last.text)) return product ? `${product.name} is ${fmtAed(product.price)}${product.compareAtPrice ? ` — launch price, down from ${fmtAed(product.compareAtPrice)}` : ''}. ${product.salesArguments[0]} Shall I send the checkout link? ✨` : null
    if (/order|buy|purchase/i.test(last.text)) return `Amazing choice! 🎉 I can create the order for you right now — ${product ? `${product.name}, ${fmtAed(product.price)}, free express delivery` : ''}. Shall I confirm?`
    if (/ship|deliver/i.test(last.text)) return product ? product.shipping + '. Would you like it sent to your address?' : null
    return `${customer.name.split(' ')[0]}, great question! ${product ? product.benefits[0] + '.' : 'Happy to help — tell me a bit more so I can recommend the perfect piece ✨'}`
  }, [conversation, product, customer])

  const send = (from: 'owner' | 'ai') => {
    if (from === 'owner' && !draft.trim()) return
    const text = from === 'owner' ? draft : (aiSuggestion ?? 'Happy to help! ✨')
    store.addConversationMessage(conversation.id, from, text)
    if (from === 'ai') store.addActivity({ kind: 'inbox', text: `Sent an AI reply to ${customer.name} on ${conversation.channel}`, view: 'inbox' })
    setDraft('')
  }

  const createOrder = () => {
    if (!product) return
    const order = {
      id: `ORD-${1050 + Math.floor(Math.random() * 40)}`,
      customerId: customer.id,
      items: [{ productId: product.id, qty: 1, price: product.price }],
      subtotal: product.price,
      discount: 0,
      shipping: 0,
      total: product.price,
      status: 'confirmed' as const,
      paymentMethod: 'Payment link (simulated)',
      shippingAddress: customer.location ?? '—',
      channel: conversation.channel,
      date: nowIso(),
    }
    store.addOrder(order)
    store.addConversationMessage(conversation.id, 'ai', `Your order is confirmed 🎉 ${product.name} — ${fmtAed(product.price)}, ${product.shipping}. I'll message you the tracking link as soon as it ships. Thank you, ${customer.name.split(' ')[0]}!`)
    store.addActivity({ kind: 'sales', text: `Created and confirmed order ${order.id} (${product.name}) for ${customer.name} from the ${conversation.channel} conversation`, view: 'orders' })
  }

  return (
    <Card className="flex h-full min-h-0 flex-col">
      <CardHeader className="border-b pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <PlatformIcon platform={conversation.channel} />
          <div className="min-w-0 flex-1">
            <CardTitle className="truncate text-sm">{customer.name}</CardTitle>
            <p className="truncate text-[11px] text-muted-foreground">
              {conversation.channel === 'webchat' ? 'Website chat' : conversation.channel === 'messenger' ? 'Facebook Messenger' : conversation.channel === 'whatsapp' ? 'WhatsApp Business' : 'Instagram DM'}
              {account ? ` · on ${account.handle}` : ''} · {conversation.messages.length} messages · {conversation.aiHandled ? 'AI handled' : 'human needed'}
            </p>
          </div>
          <Select value={conversation.status} onValueChange={v => store.setConversationStatus(conversation.id, v as ConversationStatus)}>
            <SelectTrigger className="h-7 w-[120px] text-[11px]" aria-label="Conversation status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {CONV_STATUSES.map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <AssignmentBar conversationId={conversation.id} />
      </CardHeader>

      <ScrollArea className="min-h-0 flex-1 p-4">
        <div className="space-y-3">
          {conversation.messages.map(m => {
            const mine = m.from !== 'customer'
            return (
              <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
                <div className={cn(
                  'max-w-[80%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-sm',
                  mine ? 'bg-violet-600 text-white' : 'bg-muted text-zinc-800'
                )}>
                  {m.from === 'ai' && <span className="mb-0.5 block text-[10px] font-bold uppercase tracking-wide text-violet-200">✦ AI employee</span>}
                  <p className="whitespace-pre-line">{m.text}</p>
                  <span className={cn('mt-1 block text-right text-[10px]', mine ? 'text-violet-200' : 'text-zinc-400')}>{clockOf(m.time)}</span>
                </div>
              </div>
            )
          })}
        </div>
      </ScrollArea>

      {/* AI suggestion */}
      {aiSuggestion && (
        <div className="border-t bg-violet-50/60 p-3">
          <div className="flex items-start gap-2">
            <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-[11px] font-bold text-white">✦</span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-violet-700">AI suggested reply</p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-700">{aiSuggestion}</p>
            </div>
            <div className="flex shrink-0 flex-col gap-1.5">
              <Button size="sm" className="h-7 bg-violet-600 px-2.5 text-[11px] text-white hover:bg-violet-700" onClick={() => send('ai')}>Send as AI</Button>
              <Button size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" onClick={() => setDraft(aiSuggestion)}>Use &amp; edit</Button>
            </div>
          </div>
        </div>
      )}

      {/* Stock-aware sales check */}
      {product && (
        <div className="border-t p-3">
          <StockCheckPanel productId={product.id} onSend={text => { store.addConversationMessage(conversation.id, 'ai', text); store.addActivity({ kind: 'inbox', text: `Checked inventory for ${product.name} and sent an availability response to ${customer.name}`, view: 'inbox' }) }} />
        </div>
      )}

      {/* WhatsApp product card preview */}
      {showCard && product && (
        <div className="border-t bg-muted/30 p-3">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">Product card preview — what the customer sees</p>
          <div className="max-w-56"><ProductCardInline productId={product.id} /></div>
        </div>
      )}

      {/* Composer + sales actions */}
      <div className="space-y-2 border-t p-3">
        {conversation.channel === 'whatsapp' && (
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => store.addConversationMessage(conversation.id, 'ai', `Based on what you love, I'd recommend ${store.products[0].name} — ${store.products[0].benefits[0].toLowerCase()} ✨ Want photos and the current offer?`)}>✦ Recommend product</Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => setShowCard(s => !s)}>📦 Send product card</Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => product && store.addConversationMessage(conversation.id, 'ai', `Totally understand! ${product.objections[0].response}`)}>Handle objection</Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={createOrder}>✓ Create order</Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => store.addConversationMessage(conversation.id, 'ai', `Good news — I applied a 10% welcome discount 🎁 Your total for ${product?.name ?? 'your order'} comes to ${fmtAed((product?.price ?? 0) * 0.9)}. The link is valid for 24 hours.`)}>Add discount</Button>
            <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => { store.addEnrollment({ id: `enr-${Date.now()}`, sequenceId: 'seq-1', customerId: customer.id, step: 0, nextActionAt: nowIso(), status: 'waiting' }); store.addActivity({ kind: 'followup', text: `Scheduled a follow-up for ${customer.name} (24h delay rule)`, view: 'followups' }) }}>Schedule follow-up</Button>
          </div>
        )}
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); send('owner') }}>
          <Input value={draft} onChange={e => setDraft(e.target.value)} placeholder="Type as the business owner…" aria-label="Message" />
          <Button type="submit" size="sm" disabled={!draft.trim()}>Send</Button>
        </form>
      </div>
    </Card>
  )
}

// ─── Team assignment (SaaS) ──────────────────────────────────────────────────

function AssignmentBar({ conversationId }: { conversationId: string }) {
  const conversation = useAim(s => s.conversations.find(c => c.id === conversationId))
  const allMembers = useSaas(s => s.members)
  const wsId = useSaas(s => s.currentWorkspaceId)
  const members = useMemo(() => allMembers.filter(m => m.workspaceId === wsId), [allMembers, wsId])
  const users = useSaas(s => s.users)
  const setAssignee = useSaas(s => s.setAssignee)
  const assigneeName = useSaas(s => s.assigneeName)
  const canAssign = useSaas(s => s.can('conversations.assign'))
  if (!conversation) return null
  const value = conversation.assigneeId ?? 'unassigned'
  return (
    <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-muted/60 px-2.5 py-1.5 text-[11px]">
      <span className="font-semibold text-zinc-500">Assigned to</span>
      {canAssign ? (
        <select
          value={value}
          onChange={e => setAssignee('conversation', conversationId, e.target.value === 'unassigned' ? null : e.target.value)}
          className="rounded-md border bg-background px-1.5 py-0.5 text-[11px] font-medium outline-none focus:border-violet-400"
          aria-label="Assign conversation"
        >
          <option value="unassigned">Unassigned</option>
          {members.filter(m => m.status === 'active').map(m => (
            <option key={m.id} value={m.userId}>{users.find(u => u.id === m.userId)?.name ?? m.userId}</option>
          ))}
        </select>
      ) : (
        <span className="font-medium text-zinc-700">{assigneeName(conversation.assigneeId) ?? 'Unassigned'}</span>
      )}
      {conversation.assignedBy && conversation.assignedAt && (
        <span className="ml-auto text-zinc-400">by {assigneeName(conversation.assignedBy)?.split(' ')[0]} · {new Date(conversation.assignedAt).toLocaleDateString()}</span>
      )}
    </div>
  )
}

// ─── Main inbox ──────────────────────────────────────────────────────────────

export function InboxView({ whatsappMode = false }: { whatsappMode?: boolean }) {
  const store = useAim()
  const scoped = scopeForAssignee(store.conversations)
  const { customers } = store
  const conversations = scoped
  const [filter, setFilter] = useState(whatsappMode ? 'whatsapp' : 'all')
  const [segment, setSegment] = useState('active')

  const filtered = conversations
    .filter(c => filter === 'all' || c.channel === filter)
    .filter(c => {
      const cust = customers.find(x => x.id === c.customerId)
      if (!cust) return true
      switch (segment) {
        case 'new': return cust.stage === 'new'
        case 'followups': return c.status === 'waiting'
        case 'interested': return cust.stage === 'interested' || cust.stage === 'qualified'
        case 'highvalue': return cust.leadScore >= 80
        case 'orders': return c.status === 'won'
        case 'escalated': return c.status === 'escalated'
        default: return true
      }
    })
    .sort((a, b) => +new Date(b.lastTime) - +new Date(a.lastTime))

  const selected = filtered.find(c => c.id === store.selectedConversationId) ?? filtered[0]
  const selectedCustomer = customers.find(c => c.id === selected?.customerId)
  const unreadTotal = conversations.reduce((n, c) => n + c.unread, 0)

  if (whatsappMode) {
    return (
      <div className="space-y-6">
        <AiBanner icon="☎" message={`Your AI is selling on WhatsApp: ${conversations.filter(c => c.channel === 'whatsapp').length} active conversations, ${conversations.filter(c => c.channel === 'whatsapp' && c.status === 'won').length} closed today, and the post-purchase care sequence is running.`} action="Open full inbox" onAction={() => store.setView('inbox')} />
        <Tabs value={segment} onValueChange={setSegment}>
          <TabsList className="flex-wrap">
            <TabsTrigger value="active">Active conversations</TabsTrigger>
            <TabsTrigger value="new">New leads</TabsTrigger>
            <TabsTrigger value="followups">Follow-ups</TabsTrigger>
            <TabsTrigger value="interested">Interested</TabsTrigger>
            <TabsTrigger value="orders">Orders</TabsTrigger>
            <TabsTrigger value="highvalue">High-value leads</TabsTrigger>
            <TabsTrigger value="escalated">Abandoned / escalated</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <ConversationList items={filtered} customers={customers} filter={filter} setFilter={setFilter} whatsappOnly />
          </div>
          <div className="min-h-[520px] lg:col-span-5">
            {selected && selectedCustomer ? <Thread conversation={selected} customer={selectedCustomer} /> : <EmptyThread />}
          </div>
          <div className="lg:col-span-3">
            {selectedCustomer ? <CustomerProfile customer={selectedCustomer} conversations={conversations} /> : null}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <AiBanner icon="✉" message={`Your AI answered 32 conversations today across 4 channels — price questions, product info, sizing, objections — and moved ${store.customers.filter(c => c.stage === 'qualified' || c.stage === 'interested').length} leads closer to purchase.`} action="AI Command Center" onAction={() => store.setView('agent')} />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <Tabs value={filter} onValueChange={setFilter}>
            <TabsList className="w-full flex-wrap">
              {CHANNELS.map(ch => <TabsTrigger key={ch.id} value={ch.id} className="text-xs">{ch.label}</TabsTrigger>)}
            </TabsList>
          </Tabs>
          <ConversationList items={filtered} customers={customers} filter={filter} setFilter={setFilter} />
          <Card className="bg-emerald-50/60 border-emerald-200">
            <CardContent className="p-3 text-xs leading-relaxed text-emerald-800">
              <span className="font-bold">✦ Cross-channel memory:</span> when a customer writes on a new channel, the AI carries over their full history — products discussed, objections, lead score and past orders.
            </CardContent>
          </Card>
        </div>
        <div className="min-h-[520px] lg:col-span-5">
          {selected && selectedCustomer ? <Thread conversation={selected} customer={selectedCustomer} /> : <EmptyThread />}
        </div>
        <div className="lg:col-span-3">
          {selectedCustomer ? <CustomerProfile customer={selectedCustomer} conversations={conversations} /> : null}
        </div>
      </div>
    </div>
  )
}

function EmptyThread() {
  return (
    <Card className="flex h-full min-h-[420px] items-center justify-center border-dashed">
      <div className="text-center">
        <p className="text-3xl" aria-hidden>✉</p>
        <p className="mt-2 text-sm text-muted-foreground">Select a conversation to see the full history<br />and let the AI take over.</p>
      </div>
    </Card>
  )
}

function ConversationList({ items, customers, filter, setFilter, whatsappOnly }: {
  items: Conversation[]; customers: Customer[]; filter: string; setFilter: (f: string) => void; whatsappOnly?: boolean
}) {
  const selectedId = useAim(s => s.selectedConversationId)
  const selectConversation = useAim(s => s.selectConversation)
  const markConversationRead = useAim(s => s.markConversationRead)
  const integrations = useAim(s => s.integrations)
  const assigneeName = useSaas(s => s.assigneeName)
  return (
    <Card className="overflow-hidden">
      <CardContent className="max-h-[560px] space-y-1.5 overflow-y-auto p-2">
        {items.map(c => {
          const cust = customers.find(x => x.id === c.customerId)
          if (!cust) return null
          const last = c.messages[c.messages.length - 1]
          const account = integrations.find(i => i.id === c.accountId)
          return (
            <button
              key={c.id}
              onClick={() => { selectConversation(c.id); markConversationRead(c.id) }}
              className={cn(
                'flex w-full items-start gap-2.5 rounded-lg p-2.5 text-left transition',
                selectedId === c.id ? 'bg-violet-50 ring-1 ring-violet-200' : 'hover:bg-muted/70'
              )}
            >
              <span className="relative">
                <AvatarDot name={cust.name} color={cust.avatarColor} size="sm" />
                {c.unread > 0 && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-bold text-white">{c.unread}</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold">{cust.name}</span>
                  <span className="shrink-0 text-[10px] text-muted-foreground">{timeAgo(c.lastTime)}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-1.5">
                  {!whatsappOnly && <PlatformIcon platform={c.channel} size="sm" />}
                  <span className="truncate text-xs text-muted-foreground">{last?.from === 'ai' ? '✦ ' : ''}{last?.text}</span>
                </span>
                <span className="mt-1 flex flex-wrap items-center gap-1">
                  <StatusBadge status={c.status} />
                  <Badge variant="secondary" className="px-1 text-[9px]">score {cust.leadScore}</Badge>
                  <Badge variant="secondary" className="px-1 text-[9px]">{cust.intent} intent</Badge>
                  {account && <Badge variant="outline" className="px-1 text-[9px]">{account.handle}</Badge>}
                  {c.assigneeId && <Badge variant="outline" className="px-1 text-[9px]">→ {assigneeName(c.assigneeId)?.split(' ')[0]}</Badge>}
                </span>
              </span>
            </button>
          )
        })}
        {items.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">No conversations in this segment.</p>}
      </CardContent>
    </Card>
  )
}
