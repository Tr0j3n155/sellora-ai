'use client'

import React from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { Aspect, Platform } from '@/lib/aim/types'

// ─── Platform identity ───────────────────────────────────────────────────────

export const PLATFORM_META: Record<string, { label: string; icon: string; color: string; bg: string; dark?: boolean }> = {
  instagram: { label: 'Instagram', icon: 'IG', color: '#E1306C', bg: 'from-[#F58529] via-[#DD2A7B] to-[#8134AF]' },
  facebook: { label: 'Facebook', icon: 'f', color: '#1877F2', bg: 'from-[#1877F2] to-[#0C59C8]' },
  whatsapp: { label: 'WhatsApp', icon: 'WA', color: '#25D366', bg: 'from-[#25D366] to-[#128C7E]' },
  tiktok: { label: 'TikTok', icon: 'TT', color: '#010101', bg: 'from-[#25F4EE] via-[#111111] to-[#FE2C55]' },
  snapchat: { label: 'Snapchat', icon: 'SC', color: '#F2C500', bg: 'from-[#FFFC00] via-[#F7F302] to-[#E8E400]', dark: true },
  x: { label: 'X', icon: '𝕏', color: '#000000', bg: 'from-[#1a1a1a] via-[#000000] to-[#000000]' },
  youtube: { label: 'YouTube', icon: 'YT', color: '#FF0000', bg: 'from-[#FF0000] to-[#B80000]' },
  linkedin: { label: 'LinkedIn', icon: 'in', color: '#0A66C2', bg: 'from-[#0A66C2] to-[#084A94]' },
  messenger: { label: 'Messenger', icon: 'M', color: '#0084FF', bg: 'from-[#00B2FF] to-[#006AFF]' },
  webchat: { label: 'Web Chat', icon: 'W', color: '#7C3AED', bg: 'from-[#8B5CF6] to-[#6D28D9]' },
  meta_ads: { label: 'Meta Ads', icon: 'M+', color: '#1877F2', bg: 'from-[#1877F2] to-[#0C59C8]' },
  instagram_ads: { label: 'Instagram Ads', icon: 'IG+', color: '#E1306C', bg: 'from-[#F58529] via-[#DD2A7B] to-[#8134AF]' },
  tiktok_ads: { label: 'TikTok Ads', icon: 'TT+', color: '#010101', bg: 'from-[#25F4EE] via-[#111111] to-[#FE2C55]' },
  google_ads: { label: 'Google Ads', icon: 'G+', color: '#EA4335', bg: 'from-[#4285F4] via-[#EA4335] to-[#FBBC05]' },
}

export function PlatformIcon({ platform, size = 'md' }: { platform: string; size?: 'sm' | 'md' | 'lg' }) {
  const meta = PLATFORM_META[platform] ?? PLATFORM_META.webchat
  const sz = size === 'sm' ? 'h-6 w-6 text-[9px]' : size === 'lg' ? 'h-11 w-11 text-sm' : 'h-8 w-8 text-[11px]'
  return (
    <span aria-hidden className={cn('inline-flex shrink-0 items-center justify-center rounded-lg bg-gradient-to-br font-bold shadow-sm', meta.dark ? 'text-zinc-900' : 'text-white', meta.bg, sz)}>
      {meta.icon}
    </span>
  )
}

export function PlatformBadge({ platform }: { platform: string }) {
  const meta = PLATFORM_META[platform] ?? { label: platform, color: '#7C3AED' }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />
      {meta.label}
    </span>
  )
}

// ─── Status badges ───────────────────────────────────────────────────────────

const STATUS_STYLES: Record<string, string> = {
  connected: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  disconnected: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  expiring: 'bg-amber-100 text-amber-700 border-amber-200',
  error: 'bg-rose-100 text-rose-700 border-rose-200',
  draft: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  scheduled: 'bg-violet-100 text-violet-700 border-violet-200',
  published: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-100 text-amber-700 border-amber-200',
  failed: 'bg-rose-100 text-rose-700 border-rose-200',
  pending: 'bg-amber-100 text-amber-700 border-amber-200',
  publishing: 'bg-violet-100 text-violet-700 border-violet-200',
  unsupported: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  skipped: 'bg-zinc-100 text-zinc-400 border-zinc-200',
  healthy: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  degraded: 'bg-amber-100 text-amber-700 border-amber-200',
  invalid: 'bg-rose-100 text-rose-700 border-rose-200',
  unknown: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  approved: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-100 text-rose-700 border-rose-200',
  replied: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  escalated: 'bg-rose-100 text-rose-700 border-rose-200',
  ignored: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  active: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  paused: 'bg-amber-100 text-amber-700 border-amber-200',
  completed: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  pending_approval: 'bg-amber-100 text-amber-700 border-amber-200',
  awaiting_approval: 'bg-amber-100 text-amber-700 border-amber-200',
  running: 'bg-violet-100 text-violet-700 border-violet-200',
  planning: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  new: 'bg-violet-100 text-violet-700 border-violet-200',
  follow_up: 'bg-amber-100 text-amber-700 border-amber-200',
  won: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  closed: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  confirmed: 'bg-violet-100 text-violet-700 border-violet-200',
  shipped: 'bg-amber-100 text-amber-700 border-amber-200',
  delivered: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-100 text-rose-700 border-rose-200',
  positive: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  neutral: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  negative: 'bg-rose-100 text-rose-700 border-rose-200',
  high: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  medium: 'bg-amber-100 text-amber-700 border-amber-200',
  low: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  // multi-account & workflow additions
  open: 'bg-violet-100 text-violet-700 border-violet-200',
  waiting: 'bg-amber-100 text-amber-700 border-amber-200',
  qualified: 'bg-sky-100 text-sky-700 border-sky-200',
  lost: 'bg-rose-100 text-rose-700 border-rose-200',
  negotiating: 'bg-amber-100 text-amber-700 border-amber-200',
  contacted: 'bg-sky-100 text-sky-700 border-sky-200',
  paid: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  processing: 'bg-violet-100 text-violet-700 border-violet-200',
  refunded: 'bg-zinc-100 text-zinc-600 border-zinc-200',
  archived: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  available: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  out: 'bg-rose-100 text-rose-700 border-rose-200',
  disabled: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  generating: 'bg-violet-100 text-violet-700 border-violet-200',
  uploading: 'bg-amber-100 text-amber-700 border-amber-200',
  expired: 'bg-rose-100 text-rose-700 border-rose-200',
  revoked: 'bg-zinc-100 text-zinc-500 border-zinc-200',
  trialing: 'bg-sky-100 text-sky-700 border-sky-200',
  past_due: 'bg-rose-100 text-rose-700 border-rose-200',
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize', STATUS_STYLES[status] ?? 'bg-muted text-muted-foreground border-border')}>
      {(label ?? status).replace(/_/g, ' ')}
    </span>
  )
}

// ─── Mock creative renderer (placeholder for real image API) ────────────────

const ASPECT_CLASS: Record<Aspect, string> = {
  '1:1': 'aspect-square', '4:5': 'aspect-[4/5]', '9:16': 'aspect-[9/16]', '16:9': 'aspect-video',
}

export function MockImage({ palette, motif, aspect = '1:1', text, logo, className, label, src }: {
  palette: [string, string]; motif?: string; aspect?: Aspect; text?: string; logo?: boolean; className?: string; label?: string
  /** real AI-generated bitmap (data URL or /api/images/:id) — rendered when available */
  src?: string
}) {
  if (src) {
    return (
      <div role="img" aria-label={label ?? 'AI generated marketing visual'} className={cn('relative overflow-hidden rounded-xl border bg-zinc-100', ASPECT_CLASS[aspect], className)}>
        <img src={src} alt={label ?? 'AI generated marketing visual'} className="h-full w-full object-cover" />
        <span className="absolute left-2 top-2 rounded-md bg-black/40 px-2 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur">AI render</span>
      </div>
    )
  }
  return (
    <div
      role="img"
      aria-label={label ?? 'AI generated marketing creative (demo render)'}
      className={cn('relative flex flex-col items-center justify-center overflow-hidden rounded-xl border', ASPECT_CLASS[aspect], className)}
      style={{ background: `linear-gradient(135deg, ${palette[0]} 0%, ${palette[1]} 100%)` }}
    >
      <div aria-hidden className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-white/10 blur-xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-10 -right-6 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-25 [background:radial-gradient(circle_at_70%_30%,rgba(255,255,255,.5),transparent_45%)]" />
      {motif && <span aria-hidden className="relative text-5xl drop-shadow-lg">{motif}</span>}
      {text && <span className="relative mt-3 max-w-[85%] text-center text-sm font-bold leading-snug text-white drop-shadow">{text}</span>}
      {logo && (
        <span className="absolute bottom-2 right-2 rounded-md bg-black/30 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white backdrop-blur">
          LUNA &amp; BLOOM
        </span>
      )}
      <span className="absolute left-2 top-2 rounded-md bg-black/30 px-2 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur">
        AI demo render
      </span>
    </div>
  )
}

// ─── AI presence banner ("AI employee" voice on every page) ──────────────────

export function AiBanner({ icon, message, action, onAction }: {
  icon?: React.ReactNode; message: string; action?: string; onAction?: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-violet-200 bg-gradient-to-r from-violet-50 via-fuchsia-50 to-white p-4">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-500 text-sm font-bold text-white shadow">
        {icon ?? '✦'}
      </span>
      <p className="min-w-0 flex-1 text-sm font-medium text-violet-950">{message}</p>
      {action && (
        <button
          onClick={onAction}
          className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-700"
        >
          {action}
        </button>
      )}
    </div>
  )
}

// ─── Stat cards ──────────────────────────────────────────────────────────────

export function StatCard({ label, value, delta, sub, icon, onClick }: {
  label: string; value: string; delta?: string; sub?: string; icon?: React.ReactNode; onClick?: () => void
}) {
  const positive = delta?.startsWith('+')
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cn(
        'rounded-xl border bg-card p-4 text-left shadow-sm transition',
        onClick && 'cursor-pointer hover:border-violet-300 hover:shadow-md'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
        {icon && <span className="text-muted-foreground" aria-hidden>{icon}</span>}
      </div>
      <p className="mt-1.5 text-2xl font-bold tracking-tight">{value}</p>
      <div className="mt-1 flex items-center gap-2">
        {delta && (
          <span className={cn('text-xs font-semibold', positive ? 'text-emerald-600' : 'text-rose-600')}>{delta}</span>
        )}
        {sub && <span className="truncate text-xs text-muted-foreground">{sub}</span>}
      </div>
    </button>
  )
}

export function SectionTitle({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function AvatarDot({ name, color, size = 'md' }: { name: string; color: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = name.replace(/[@]/g, '').split(/[\s.]/).filter(Boolean).slice(0, 2).map(s => s[0]?.toUpperCase()).join('')
  const sz = size === 'sm' ? 'h-8 w-8 text-[11px]' : size === 'lg' ? 'h-12 w-12 text-base' : 'h-10 w-10 text-xs'
  return (
    <span aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-full font-bold text-white', sz)} style={{ background: color }}>
      {initials}
    </span>
  )
}

export function SentimentIcon({ sentiment }: { sentiment: 'positive' | 'neutral' | 'negative' }) {
  return sentiment === 'positive' ? <span title="positive" className="text-emerald-600">☺</span>
    : sentiment === 'negative' ? <span title="negative" className="text-rose-600">☹</span>
    : <span title="neutral" className="text-zinc-500">◦</span>
}

export function EngagementPill({ icon, value }: { icon: string; value: number | string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <span aria-hidden>{icon}</span>{typeof value === 'number' ? value.toLocaleString() : value}
    </span>
  )
}

export { Badge }
