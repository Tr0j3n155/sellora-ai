'use client'

import React from 'react'
import { useAim } from '@/lib/aim/store'
import { useSaas } from '@/lib/aim/saas'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

const FEATURES = [
  { icon: '✦', title: 'Command Center', text: 'Type what you want — "Create 5 posts for next week" — and watch your AI employee build an execution plan, then do it.', tint: 'from-violet-500 to-purple-600' },
  { icon: '◈', title: 'Social Media Manager', text: 'Instagram, Facebook, TikTok, WhatsApp, YouTube & LinkedIn — one AI that plans, creates, schedules and replies.', tint: 'from-fuchsia-500 to-pink-600' },
  { icon: '◐', title: 'Content & Image Studio', text: 'Captions, scripts, carousels, hashtags, publish times — plus AI marketing visuals styled to your brand.', tint: 'from-amber-500 to-orange-600' },
  { icon: '✉', title: 'Unified Inbox', text: 'DMs, Messenger, WhatsApp and web chat in one thread per customer, with full history your AI actually uses.', tint: 'from-emerald-500 to-teal-600' },
  { icon: '☎', title: 'WhatsApp Sales', text: 'From "how much?" to confirmed order: recommendations, objections, follow-ups and checkout links — handled.', tint: 'from-green-500 to-emerald-600' },
  { icon: '◎', title: 'Ads Manager', text: 'Meta, Instagram, TikTok & Google campaigns planned by AI, A/B creatives included. Nothing spends without your approval.', tint: 'from-rose-500 to-red-600' },
]

const FLOW = ['Connect accounts', 'Add products', 'AI learns the business', 'AI creates content', 'AI generates visuals', 'AI publishes', 'AI manages comments', 'AI answers messages', 'AI sells on WhatsApp', 'AI follows up', 'AI runs ads', 'AI analyses results', 'AI recommends next moves']

export function LandingView() {
  const enter = useAim(s => s.enter)
  const authed = useSaas(s => s.authStatus === 'authenticated')
  const goAuth = (mode: 'login' | 'signup') => {
    if (authed) { enter(); return }
    // unauthenticated visitors are sent to the auth screen (protected routes)
    window.location.hash = mode === 'signup' ? '#/signup' : '#/login'
    // force the gate to re-render onto the auth screen
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }
  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      {/* Nav */}
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-lg font-black text-white">✦</span>
          <div className="leading-tight">
            <p className="text-sm font-bold text-white">Aimee</p>
            <p className="text-[10px] uppercase tracking-widest text-violet-300">AI Marketing Employee</p>
          </div>
        </div>
        <Button onClick={() => goAuth('login')} variant="outline" className="border-zinc-700 bg-transparent text-zinc-200 hover:bg-zinc-800 hover:text-white">Log in</Button>
        <Button onClick={() => goAuth('signup')} className="bg-violet-600 text-white hover:bg-violet-500">Get started free →</Button>
      </header>

      {/* Hero */}
      <section className="mx-auto w-full max-w-6xl px-6 pb-16 pt-10 text-center sm:pt-16">
        <Badge variant="outline" className="mb-6 border-violet-500/40 bg-violet-500/10 text-violet-300">
          ✦ Hire one AI. Get marketing, social media & sales.
        </Badge>
        <h1 className="mx-auto max-w-3xl text-4xl font-black leading-[1.1] tracking-tight text-white sm:text-6xl">
          Your business just hired an{' '}
          <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-amber-300 bg-clip-text text-transparent">AI employee</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
          Aimee connects your social accounts, learns every product, creates your content and images,
          publishes on schedule, answers every comment and DM, sells on WhatsApp, follows up until
          customers buy — and reports what worked. You approve. She executes.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button size="lg" onClick={() => goAuth('signup')} className="bg-violet-600 text-white hover:bg-violet-500">Start with your AI employee ✦</Button>
          <Button size="lg" variant="outline" className="border-zinc-700 bg-transparent text-zinc-200 hover:bg-zinc-800 hover:text-white" onClick={() => { document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }) }}>
            See what she can do
          </Button>
        </div>
        <p className="mt-4 text-xs text-zinc-500">Demo workspace · Luna &amp; Bloom, Dubai · all data is illustrative mock data</p>

        {/* Command demo strip */}
        <div className="mx-auto mt-12 max-w-2xl rounded-2xl border border-white/10 bg-zinc-900/80 p-1.5 text-left shadow-2xl shadow-violet-900/20">
          <div className="rounded-xl bg-zinc-950/80 p-4">
            <p className="text-[10px] uppercase tracking-widest text-zinc-500">You type</p>
            <p className="mt-1 text-sm font-semibold text-white">&ldquo;Create 5 posts for next week and follow up with customers who didn&rsquo;t purchase&rdquo;</p>
            <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3 text-xs text-zinc-400">
              <p><span className="font-bold text-violet-400">✦ Aimee:</span> On it. Execution plan: ① analyze brand voice → ② generate 5 posts → ③ attach visuals → ④ queue schedule (approval needed) → ⑤ match no-purchase leads → ⑥ send WhatsApp follow-ups.</p>
              <p className="text-emerald-400">✓ 5 posts scheduled · ✓ 3 follow-ups sent · 1 approval waiting for you</p>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto w-full max-w-6xl px-6 py-14">
        <h2 className="text-center text-2xl font-bold text-white sm:text-3xl">One employee. Every marketing job.</h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-sm text-zinc-400">Not a dashboard of disconnected tools — a colleague who shows up, knows your business, and does the work.</p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(f => (
            <Card key={f.title} className="border-white/10 bg-zinc-900/60">
              <CardContent className="p-5">
                <span aria-hidden className={`inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${f.tint} text-lg text-white shadow-lg`}>{f.icon}</span>
                <h3 className="mt-3 font-bold text-white">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{f.text}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Flow */}
      <section className="mx-auto w-full max-w-6xl px-6 pb-16">
        <h2 className="text-center text-2xl font-bold text-white sm:text-3xl">From connection to closed sale</h2>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {FLOW.map((step, i) => (
            <React.Fragment key={step}>
              <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs font-medium text-violet-200">{step}</span>
              {i < FLOW.length - 1 && <span aria-hidden className="self-center text-zinc-600">→</span>}
            </React.Fragment>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto w-full max-w-3xl px-6 pb-24 text-center">
        <div className="rounded-3xl border border-violet-500/30 bg-gradient-to-b from-violet-600/20 to-zinc-900 p-10">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">Meet your AI employee today</h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-zinc-300">The demo workspace is fully interactive — every module, every AI action, every approval flow.</p>
          <Button size="lg" onClick={() => goAuth('signup')} className="mt-6 bg-violet-600 text-white hover:bg-violet-500">Enter the workspace ✦</Button>
        </div>
      </section>

      <footer className="border-t border-white/10 py-8 text-center text-xs text-zinc-500">
        Aimee — the AI Marketing + Social Media + Sales Employee · Demo build with illustrative mock data (no live platform APIs connected)
      </footer>
    </div>
  )
}
