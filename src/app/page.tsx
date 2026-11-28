'use client'

import dynamic from 'next/dynamic'

// The whole product is a single-page workspace (client state routing),
// dynamically imported so the shell renders instantly.
const AppShell = dynamic(
  () => import('@/components/aim/shell').then(m => m.AppShell),
  { ssr: false, loading: () => (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50">
      <div className="text-center">
        <span aria-hidden className="inline-block h-12 w-12 animate-pulse rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-2xl font-black leading-[3rem] text-white">✦</span>
        <p className="mt-3 text-sm font-medium text-zinc-500">Waking up your AI employee…</p>
      </div>
    </div>
  ) }
)

export default function Home() {
  return <AppShell />
}
