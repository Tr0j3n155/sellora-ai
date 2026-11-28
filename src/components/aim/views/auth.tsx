'use client'

// ─── Authentication screens: login · signup · forgot · reset · verify · invite ──

import React, { useEffect, useMemo, useState } from 'react'
import { useSaas } from '@/lib/aim/saas'
import { DEMO_ACCOUNTS } from '@/lib/aim/saas-data'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export type AuthMode = 'login' | 'signup' | 'forgot' | 'reset' | 'verify' | 'invite'

const MODE_LABEL: Record<AuthMode, string> = {
  login: 'Log in', signup: 'Create your account', forgot: 'Reset your password',
  reset: 'Choose a new password', verify: 'Verify your email', invite: 'Accept invitation',
}

function AuthShell({ mode, children }: { mode: AuthMode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-zinc-50">
      {/* brand panel */}
      <div className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-zinc-950 p-10 text-zinc-100 lg:flex">
        <div aria-hidden className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 -right-16 h-96 w-96 rounded-full bg-fuchsia-600/20 blur-3xl" />
        <div className="relative flex items-center gap-2.5">
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-lg font-black text-white shadow-lg shadow-violet-500/30">✦</span>
          <div className="leading-tight">
            <p className="text-sm font-bold">Sellora AI</p>
            <p className="text-[10px] uppercase tracking-widest text-violet-300">AI Marketing · Social · Sales Employee</p>
          </div>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-black leading-tight">Hire one AI employee.<br />Run marketing, social &amp; sales.</h2>
          <p className="mt-4 text-sm leading-relaxed text-zinc-400">
            One workspace per business. Invite your team with roles and granular permissions.
            Your AI works inside each workspace — and never bypasses its rules.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-zinc-300">
            <li className="flex items-center gap-2.5"><span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">✦</span> Multi-workspace — switch between businesses instantly</li>
            <li className="flex items-center gap-2.5"><span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-lg bg-fuchsia-500/20 text-fuchsia-300">◉</span> 8 built-in roles + unlimited custom roles</li>
            <li className="flex items-center gap-2.5"><span aria-hidden className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">✓</span> Approval gates — AI never spends without permission</li>
          </ul>
        </div>
        <p className="relative text-xs text-zinc-600">Demo build · all data is illustrative · no live platform APIs connected</p>
      </div>

      {/* form panel */}
      <div className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-lg font-black text-white">✦</span>
            <div className="leading-tight">
              <p className="text-sm font-bold text-zinc-900">Sellora AI</p>
              <p className="text-[10px] uppercase tracking-widest text-violet-600">AI Marketing Employee</p>
            </div>
          </div>
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-600">{mode === 'login' ? 'Welcome back' : MODE_LABEL[mode]}</p>
          {children}
        </div>
      </div>
    </div>
  )
}

function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null
  return <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">{children}</p>
}

// ─── Login ────────────────────────────────────────────────────────────────────

function LoginScreen({ go }: { go: (m: AuthMode) => void }) {
  const login = useSaas(s => s.login)
  const authError = useSaas(s => s.authError)
  const authNotice = useSaas(s => s.authNotice)
  const expired = useSaas(s => s.authStatus === 'session_expired')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [needs2FA, setNeeds2FA] = useState(false)
  const [code, setCode] = useState('')
  const confirmTwoFactor = useSaas(s => s.confirmTwoFactor)

  if (needs2FA) {
    return (
      <AuthShell mode="login">
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">Two-factor authentication</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Enter the 6-digit code from your authenticator app. <span className="font-medium text-zinc-500">(Demo: any 6 digits work)</span></p>
        <form className="mt-6 space-y-4" onSubmit={async e => { e.preventDefault(); setBusy(true); await confirmTwoFactor(code); setBusy(false) }}>
          <div className="space-y-1.5">
            <Label htmlFor="twofa">Authenticator code</Label>
            <Input id="twofa" inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="text-center text-lg font-bold tracking-[0.4em]" autoFocus />
          </div>
          <ErrorNote>{authError}</ErrorNote>
          <Button type="submit" disabled={busy || code.length !== 6} className="w-full bg-violet-600 text-white hover:bg-violet-500">
            {busy ? 'Verifying…' : 'Verify & sign in'}
          </Button>
        </form>
        <button onClick={() => { setNeeds2FA(false); setCode('') }} className="mt-4 text-xs font-medium text-zinc-500 hover:text-zinc-800">← Back to login</button>
      </AuthShell>
    )
  }

  return (
    <AuthShell mode="login">
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">Log in to Sellora AI</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">Your AI employee kept everything running while you were away.</p>
      {expired && authNotice && (
        <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">⏱ {authNotice}</div>
      )}
      <form className="mt-6 space-y-4" onSubmit={async e => { e.preventDefault(); setBusy(true); const r = await login(email, password, remember); if (r.needs2FA) setNeeds2FA(true); setBusy(false) }}>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" required placeholder="you@business.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <button type="button" onClick={() => go('forgot')} className="text-xs font-medium text-violet-600 hover:text-violet-700">Forgot password?</button>
          </div>
          <Input id="password" type="password" required placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
        </div>
        <label className="flex items-center gap-2 text-sm text-zinc-600">
          <Checkbox checked={remember} onCheckedChange={v => setRemember(v === true)} aria-label="Remember session" />
          Keep me signed in for 30 days
        </label>
        <ErrorNote>{authError}</ErrorNote>
        <Button type="submit" disabled={busy} className="w-full bg-violet-600 text-white hover:bg-violet-500">
          {busy ? 'Signing in…' : 'Log in ✦'}
        </Button>
      </form>

      <div className="mt-6 rounded-xl border bg-white p-3">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-400">Demo accounts · password: demo1234</p>
        <div className="flex flex-wrap gap-1.5">
          {DEMO_ACCOUNTS.map(a => (
            <button key={a.email} onClick={() => { setEmail(a.email); setPassword(a.password) }} title={a.label}
              className="rounded-full border bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-700">
              {a.email.split('@')[0]}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-6 text-sm text-zinc-500">
        New to Sellora? <button onClick={() => go('signup')} className="font-semibold text-violet-600 hover:text-violet-700">Create an account</button>
        {' · '}
        <button onClick={() => go('invite')} className="font-medium text-zinc-600 hover:text-zinc-900">Have an invite code?</button>
      </p>
    </AuthShell>
  )
}

// ─── Sign up ──────────────────────────────────────────────────────────────────

function SignupScreen({ go }: { go: (m: AuthMode) => void }) {
  const signup = useSaas(s => s.signup)
  const authError = useSaas(s => s.authError)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [localErr, setLocalErr] = useState('')

  const strength = useMemo(() => {
    let n = 0
    if (password.length >= 8) n++
    if (/[A-Z]/.test(password)) n++
    if (/\d/.test(password)) n++
    if (/[^A-Za-z0-9]/.test(password)) n++
    return n
  }, [password])

  return (
    <AuthShell mode="signup">
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">Create your account</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">Next step: set up your first workspace.</p>
      <form className="mt-6 space-y-4" onSubmit={async e => {
        e.preventDefault(); setLocalErr('')
        if (password !== confirm) { setLocalErr('Passwords do not match.'); return }
        setBusy(true); await signup(name, email, password); setBusy(false)
      }}>
        <div className="space-y-1.5">
          <Label htmlFor="name">Full name</Label>
          <Input id="name" required placeholder="Mohamed Haddad" value={name} onChange={e => setName(e.target.value)} autoComplete="name" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="s-email">Email</Label>
          <Input id="s-email" type="email" required placeholder="you@business.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="s-password">Password</Label>
          <Input id="s-password" type="password" required minLength={8} placeholder="8+ characters" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" />
          <div className="flex gap-1" aria-hidden>
            {[0, 1, 2, 3].map(i => (
              <span key={i} className={cn('h-1 flex-1 rounded-full', i < strength ? (strength <= 1 ? 'bg-rose-400' : strength === 2 ? 'bg-amber-400' : strength === 3 ? 'bg-lime-500' : 'bg-emerald-500') : 'bg-zinc-200')} />
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirm password</Label>
          <Input id="confirm" type="password" required placeholder="Repeat password" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" />
        </div>
        <ErrorNote>{localErr || authError}</ErrorNote>
        <Button type="submit" disabled={busy} className="w-full bg-violet-600 text-white hover:bg-violet-500">
          {busy ? 'Creating account…' : 'Create account →'}
        </Button>
      </form>
      <p className="mt-6 text-sm text-zinc-500">
        Already have an account? <button onClick={() => go('login')} className="font-semibold text-violet-600 hover:text-violet-700">Log in</button>
      </p>
    </AuthShell>
  )
}

// ─── Forgot / Reset / Verify ─────────────────────────────────────────────────

function ForgotScreen({ go }: { go: (m: AuthMode) => void }) {
  const requestPasswordReset = useSaas(s => s.requestPasswordReset)
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  return (
    <AuthShell mode="forgot">
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">Forgot your password?</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">Enter your email and we&apos;ll send a reset link.</p>
      {sent ? (
        <div className="mt-6 rounded-xl border bg-emerald-50 p-4 text-sm text-emerald-800 ring-1 ring-inset ring-emerald-200">
          <p className="font-semibold">Reset link sent ✓</p>
          <p className="mt-1 text-xs leading-relaxed">We emailed a reset link to <span className="font-semibold">{email}</span>. It expires in 30 minutes. (Demo: continue below)</p>
          <Button onClick={() => go('reset')} className="mt-3 w-full bg-emerald-600 text-white hover:bg-emerald-500">Continue to reset →</Button>
        </div>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={async e => { e.preventDefault(); setBusy(true); await requestPasswordReset(email); setSent(true); setBusy(false) }}>
          <div className="space-y-1.5">
            <Label htmlFor="f-email">Email</Label>
            <Input id="f-email" type="email" required placeholder="you@business.com" value={email} onChange={e => setEmail(e.target.value)} />
          </div>
          <Button type="submit" disabled={busy} className="w-full bg-violet-600 text-white hover:bg-violet-500">{busy ? 'Sending…' : 'Send reset link'}</Button>
        </form>
      )}
      <button onClick={() => go('login')} className="mt-6 text-xs font-medium text-zinc-500 hover:text-zinc-800">← Back to login</button>
    </AuthShell>
  )
}

function ResetScreen({ go }: { go: (m: AuthMode) => void }) {
  const resetPassword = useSaas(s => s.resetPassword)
  const pendingResetEmail = useSaas(s => s.pendingResetEmail)
  const [token, setToken] = useState('demo-reset-token')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [localErr, setLocalErr] = useState('')

  return (
    <AuthShell mode="reset">
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">Choose a new password</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">{pendingResetEmail ? `Resetting password for ${pendingResetEmail}.` : 'Paste the reset token from your email.'}</p>
      <form className="mt-6 space-y-4" onSubmit={async e => {
        e.preventDefault(); setLocalErr('')
        if (password !== confirm) { setLocalErr('Passwords do not match.'); return }
        setBusy(true); const r = await resetPassword(token, password); setBusy(false)
        if (r.ok) go('login')
      }}>
        <div className="space-y-1.5">
          <Label htmlFor="token">Reset token</Label>
          <Input id="token" required value={token} onChange={e => setToken(e.target.value)} className="font-mono text-xs" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="r-password">New password</Label>
          <Input id="r-password" type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="r-confirm">Confirm new password</Label>
          <Input id="r-confirm" type="password" required minLength={8} value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" />
        </div>
        <ErrorNote>{localErr}</ErrorNote>
        <Button type="submit" disabled={busy} className="w-full bg-violet-600 text-white hover:bg-violet-500">{busy ? 'Saving…' : 'Reset password & sign in'}</Button>
      </form>
      <p className="mt-4 text-xs text-zinc-400">For security, resetting your password signs you out of all devices.</p>
    </AuthShell>
  )
}

function VerifyScreen({ go }: { go: (m: AuthMode) => void }) {
  const verifyEmail = useSaas(s => s.verifyEmail)
  const resendVerification = useSaas(s => s.resendVerification)
  const currentUser = useSaas(s => s.currentUser)
  const [code, setCode] = useState('')
  const user = currentUser()

  return (
    <AuthShell mode="verify">
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">Verify your email</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">We sent a 6-digit code to <span className="font-semibold text-zinc-700">{user?.email}</span>. <span className="text-zinc-400">(Demo code: 246810)</span></p>
      <form className="mt-6 space-y-4" onSubmit={e => { e.preventDefault(); verifyEmail(code); }}>
        <Input inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="text-center text-lg font-bold tracking-[0.4em]" autoFocus aria-label="Verification code" />
        <Button type="submit" disabled={code.length !== 6} className="w-full bg-violet-600 text-white hover:bg-violet-500">Verify email ✓</Button>
      </form>
      <div className="mt-4 flex items-center justify-between text-xs">
        <button onClick={resendVerification} className="font-medium text-violet-600 hover:text-violet-700">Resend code</button>
        <button onClick={() => go('login')} className="font-medium text-zinc-500 hover:text-zinc-800">Skip for now →</button>
      </div>
      {user?.emailVerified && (
        <div className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">Email verified ✓ You can continue to your workspace.</div>
      )}
    </AuthShell>
  )
}

// ─── Invitation acceptance ───────────────────────────────────────────────────

function InviteScreen({ go }: { go: (m: AuthMode) => void }) {
  const acceptInvitation = useSaas(s => s.acceptInvitation)
  const invitations = useSaas(s => s.invitations)
  const workspaces = useSaas(s => s.workspaces)
  const users = useSaas(s => s.users)
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('demo1234')
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null)

  const pending = invitations.filter(i => i.status === 'pending')
  const resolved = token.trim() ? pending.find(i => i.token === token.trim() || i.id === token.trim()) : undefined
  const ws = resolved ? workspaces.find(w => w.id === resolved.workspaceId) : undefined
  const existing = resolved ? users.some(u => u.email.toLowerCase() === resolved.email.toLowerCase()) : false

  return (
    <AuthShell mode="invite">
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">Accept your invitation</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">Paste the invite code from your email to join a workspace.</p>

      {pending.length > 0 && (
        <div className="mt-4 rounded-xl border bg-white p-3">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-400">Pending invitations in this demo</p>
          <div className="space-y-1.5">
            {pending.map(inv => (
              <button key={inv.id} onClick={() => setToken(inv.token)} className="flex w-full items-center justify-between rounded-lg border bg-zinc-50 px-2.5 py-1.5 text-left text-xs transition hover:border-violet-300 hover:bg-violet-50">
                <span className="font-medium text-zinc-700">{inv.email}</span>
                <span className="font-mono text-[10px] text-zinc-400">{inv.token}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form className="mt-6 space-y-4" onSubmit={async e => {
        e.preventDefault()
        if (!resolved) { setResult({ ok: false, msg: 'Enter a valid invite code.' }); return }
        const r = await acceptInvitation(resolved.token, existing ? undefined : password)
        setResult(r.ok ? { ok: true, msg: `Welcome aboard! You joined ${r.workspaceName}.` } : { ok: false, msg: r.error === 'expired' ? 'This invitation has expired.' : 'Invalid or already-used invite code.' })
      }}>
        <div className="space-y-1.5">
          <Label htmlFor="invite">Invite code</Label>
          <Input id="invite" required placeholder="invite-xxxxxxx" value={token} onChange={e => setToken(e.target.value)} className="font-mono text-xs" />
        </div>
        {resolved && ws && (
          <div className="rounded-xl border bg-violet-50/60 p-3.5 text-sm ring-1 ring-inset ring-violet-200">
            <p className="font-semibold text-zinc-900">You&apos;re invited to <Badge className="bg-violet-600 text-white">{ws.name}</Badge></p>
            <p className="mt-1 text-xs text-zinc-500">Role: <span className="font-medium text-zinc-700">{resolved.roleId.replace(/_/g, ' ')}</span> · Email: {resolved.email} {existing && '(existing account — no password needed)'}</p>
          </div>
        )}
        {!existing && (
          <div className="space-y-1.5">
            <Label htmlFor="i-password">Choose a password <span className="text-zinc-400">(new account)</span></Label>
            <Input id="i-password" type="password" value={password} onChange={e => setPassword(e.target.value)} />
          </div>
        )}
        {result && <ErrorNote>{result.ok ? '' : result.msg}</ErrorNote>}
        {result?.ok && (
          <div className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">{result.msg} Opening the workspace…</div>
        )}
        <Button type="submit" disabled={!!result?.ok} className="w-full bg-violet-600 text-white hover:bg-violet-500">Accept invitation ✓</Button>
      </form>
      <button onClick={() => go('login')} className="mt-6 text-xs font-medium text-zinc-500 hover:text-zinc-800">← Back to login</button>
    </AuthShell>
  )
}

// ─── Router ──────────────────────────────────────────────────────────────────

export function AuthScreen({ initialMode = 'login' }: { initialMode?: AuthMode }) {
  const [mode, setMode] = useState<AuthMode>(initialMode)
  const authStatus = useSaas(s => s.authStatus)
  const currentUser = useSaas(s => s.currentUser)
  const user = currentUser()

  // keep hash in sync for shareable deep links
  useEffect(() => {
    const map: Record<AuthMode, string> = { login: 'login', signup: 'signup', forgot: 'forgot', reset: 'reset', verify: 'verify', invite: 'invite' }
    window.location.hash = `#/${map[mode]}`
  }, [mode])

  // after successful signup the user is authenticated but workspace-less → onboarding
  if ((mode === 'signup' || mode === 'verify') && authStatus === 'authenticated' && user && !user.emailVerified && mode === 'signup') {
    return <VerifyScreen go={setMode} />
  }

  switch (mode) {
    case 'signup': return <SignupScreen go={setMode} />
    case 'forgot': return <ForgotScreen go={setMode} />
    case 'reset': return <ResetScreen go={setMode} />
    case 'verify': return <VerifyScreen go={setMode} />
    case 'invite': return <InviteScreen go={setMode} />
    default: return <LoginScreen go={setMode} />
  }
}
