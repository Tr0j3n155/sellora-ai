'use client'

// ─── Account settings + Security settings (2FA, sessions, login history) ─────

import React, { useMemo, useState } from 'react'
import { useSaas } from '@/lib/aim/saas'
import type { SaasUser } from '@/lib/aim/saas-types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { UserAvatar, useCurrentUserInfo } from './saas-ui'
import { timeAgo } from '@/lib/aim/engine'
import { useToast } from '@/hooks/use-toast'

// ─── Profile ─────────────────────────────────────────────────────────────────

function ProfileCard() {
  const { user } = useCurrentUserInfo()
  const updateUserProfile = useSaas(s => s.updateUserProfile)
  const currentUser = useSaas(s => s.currentUser)
  const verifyEmail = useSaas(s => s.verifyEmail)
  const [name, setName] = useState(user?.name ?? '')
  const [jobTitle, setJobTitle] = useState(user?.jobTitle ?? '')
  const [timezone, setTimezone] = useState(user?.timezone ?? 'Asia/Dubai')
  const [language, setLanguage] = useState(user?.language ?? 'en')
  const [notif, setNotif] = useState(user?.notifications)
  const { toast } = useToast()
  const fresh = currentUser()
  void user

  if (!fresh) return null

  return (
    <Card>
      <CardContent className="p-5">
        <h2 className="text-sm font-bold">Profile</h2>
        <p className="text-xs text-muted-foreground">How your teammates and the AI employee see you.</p>

        <div className="mt-4 flex items-center gap-4">
          <UserAvatar user={fresh} size="lg" />
          <div className="flex gap-1.5">
            {['#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#0ea5e9', '#64748b'].map(c => (
              <button key={c} aria-label={`Avatar color ${c}`} onClick={() => updateUserProfile({ avatarColor: c })}
                className={`h-6 w-6 rounded-full ring-offset-2 transition hover:scale-110 ${fresh.avatarColor === c ? 'ring-2 ring-zinc-800' : ''}`} style={{ background: c }} />
            ))}
          </div>
          <div className="ml-auto text-right">
            <p className="text-xs text-muted-foreground">Email</p>
            <p className="text-sm font-medium">{fresh.email}</p>
            {fresh.emailVerified
              ? <Badge className="mt-0.5 bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Verified ✓</Badge>
              : (
                <div className="mt-0.5 flex items-center justify-end gap-1.5">
                  <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Unverified</Badge>
                  <Button size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={async () => {
                    // no SMTP in this environment: the signup flow surfaces the code via authNotice (demo inbox)
                    const notice = useSaas.getState().authNotice ?? ''
                    const code = notice.match(/\b(\d{6})\b/)?.[1] ?? ''
                    if (!code) { toast({ title: 'No verification code found', description: 'Sign up again to receive a fresh demo-inbox code.', variant: 'destructive' }); return }
                    await verifyEmail(code)
                    toast({ title: 'Email verified ✓', description: 'Your email is now confirmed.' })
                  }}>Verify now</Button>
                </div>
              )}
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="a-name">Full name</Label>
            <Input id="a-name" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-title">Job title</Label>
            <Input id="a-title" placeholder="e.g. Founder" value={jobTitle} onChange={e => setJobTitle(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Timezone</Label>
            <Select value={timezone} onValueChange={setTimezone}>
              <SelectTrigger aria-label="Timezone"><SelectValue /></SelectTrigger>
              <SelectContent>
                {['Asia/Dubai', 'Asia/Riyadh', 'Africa/Cairo', 'Asia/Kuwait', 'Europe/London'].map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Language</Label>
            <Select value={language} onValueChange={v => setLanguage(v as SaasUser['language'])}>
              <SelectTrigger aria-label="Language"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="ar">العربية (Arabic)</SelectItem>
                <SelectItem value="fr">Français (French)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-5 rounded-xl border p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">Notification preferences</p>
          <div className="mt-3 space-y-3">
            {([
              ['approvals', 'Approval requests', 'The AI asks you to approve publishing, ads and sensitive messages'],
              ['dailyDigest', 'Daily digest', 'A morning summary of what your AI employee did'],
              ['mentions', 'Mentions & assignments', 'When someone assigns you a lead or conversation'],
              ['productUpdates', 'Product updates', 'New Sellora AI capabilities'],
            ] as const).map(([key, label, desc]) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium">{label}</p>
                  <p className="text-[11px] text-muted-foreground">{desc}</p>
                </div>
                <Switch checked={!!notif?.[key]} onCheckedChange={v => setNotif(n => n ? { ...n, [key]: v } : n)} aria-label={label} />
              </div>
            ))}
            <div className="flex items-center justify-between gap-3 border-t pt-3">
              <p className="text-[13px] font-medium">Delivery channel</p>
              <Select value={notif?.channel ?? 'both'} onValueChange={v => setNotif(n => n ? { ...n, channel: v as 'email' | 'in_app' | 'both' } : n)}>
                <SelectTrigger className="w-36" aria-label="Notification channel"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="both">Email + in-app</SelectItem>
                  <SelectItem value="email">Email only</SelectItem>
                  <SelectItem value="in_app">In-app only</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <Button className="mt-5 bg-violet-600 text-white hover:bg-violet-500" onClick={() => {
          updateUserProfile({ name: name.trim() || fresh.name, jobTitle, timezone, language, ...(notif ? { notifications: notif } : {}) })
          toast({ title: 'Profile saved', description: 'Your account settings were updated.' })
        }}>Save profile</Button>
      </CardContent>
    </Card>
  )
}

// ─── Password ────────────────────────────────────────────────────────────────

function PasswordCard() {
  const changePassword = useSaas(s => s.changePassword)
  const { toast } = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')

  const submit = async () => {
    if (next !== confirm) { toast({ title: 'Passwords do not match', variant: 'destructive' }); return }
    const r = await changePassword(current, next)
    if (r.ok) { toast({ title: 'Password changed', description: 'Other sessions stay signed in. Use "Logout all devices" to force re-login everywhere.' }); setCurrent(''); setNext(''); setConfirm('') }
    else toast({ title: 'Could not change password', description: r.error === 'wrong_current' ? 'Your current password is incorrect.' : 'Try again.', variant: 'destructive' })
  }

  return (
    <Card>
      <CardContent className="p-5">
        <h2 className="text-sm font-bold">Change password</h2>
        <p className="text-xs text-muted-foreground">Minimum 8 characters.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="cp-cur">Current password</Label><Input id="cp-cur" type="password" value={current} onChange={e => setCurrent(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="cp-new">New password</Label><Input id="cp-new" type="password" value={next} onChange={e => setNext(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="cp-conf">Confirm new</Label><Input id="cp-conf" type="password" value={confirm} onChange={e => setConfirm(e.target.value)} /></div>
        </div>
        <Button className="mt-4" variant="outline" onClick={submit} disabled={!current || next.length < 8}>Update password</Button>
      </CardContent>
    </Card>
  )
}

// ─── Two-factor ──────────────────────────────────────────────────────────────

function TwoFactorCard() {
  const currentUser = useSaas(s => s.currentUser)
  const beginTwoFactorSetup = useSaas(s => s.beginTwoFactorSetup)
  const confirmTwoFactorSetup = useSaas(s => s.confirmTwoFactorSetup)
  const disableTwoFactor = useSaas(s => s.disableTwoFactor)
  const { toast } = useToast()
  const user = currentUser()
  const [setupOpen, setSetupOpen] = useState(false)
  const [secret, setSecret] = useState('')
  const [codes, setCodes] = useState<string[]>([])
  const [code, setCode] = useState('')
  const [disableOpen, setDisableOpen] = useState(false)
  const [pw, setPw] = useState('')

  if (!user) return null

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold">Two-factor authentication</h2>
            <p className="text-xs text-muted-foreground">Extra protection with an authenticator app.</p>
          </div>
          {user.twoFactor.enabled
            ? <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Enabled ✓</Badge>
            : <Badge variant="outline">Disabled</Badge>}
        </div>

        {!user.twoFactor.enabled ? (
          <>
            <Button className="mt-4 bg-violet-600 text-white hover:bg-violet-500" onClick={async () => {
              const r = await beginTwoFactorSetup()
              if (!r) { toast({ title: 'Not allowed', variant: 'destructive' }); return }
              setSecret(r.secret); setCodes(r.recoveryCodes); setSetupOpen(true)
            }}>Enable authenticator app</Button>
            <p className="mt-2 text-[11px] text-muted-foreground">Scan the secret with Google Authenticator or 1Password, then confirm a live 6-digit code.</p>
          </>
        ) : (
          <>
            <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800 ring-1 ring-inset ring-emerald-200">
              Your account requires a 6-digit authenticator code at every login. Keep your recovery codes safe: {user.twoFactor.recoveryCodes.slice(0, 2).map(c => `••••`).join(' ')}
            </p>
            <Button className="mt-4" variant="outline" onClick={() => setDisableOpen(true)}>Disable 2FA</Button>
          </>
        )}
      </CardContent>

      {/* enable flow */}
      <Dialog open={setupOpen} onOpenChange={v => !v && setSetupOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Set up authenticator app</DialogTitle><DialogDescription>Mock setup — the QR would be scanned by Google Authenticator or 1Password.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center gap-4 rounded-xl border p-4">
              <div aria-hidden className="grid h-20 w-20 shrink-0 grid-cols-5 grid-rows-5 gap-0.5 rounded-lg bg-zinc-950 p-1.5">
                {Array.from({ length: 25 }).map((_, i) => <span key={i} className={`rounded-[1px] ${((secret.charCodeAt(i % secret.length) + i) % 3 === 0) ? 'bg-white' : 'bg-zinc-950'}`} />)}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Manual entry code</p>
                <p className="break-all font-mono text-xs font-semibold">{secret}</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="2fa-code">Enter the 6-digit code from your app</Label>
              <Input id="2fa-code" inputMode="numeric" maxLength={6} placeholder="000000" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="text-center font-bold tracking-[0.4em]" />
            </div>
            <div className="rounded-xl bg-amber-50 p-3 ring-1 ring-inset ring-amber-200">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Recovery codes (save these!)</p>
              <div className="mt-1.5 grid grid-cols-2 gap-1 font-mono text-xs text-amber-900">
                {codes.map(c => <span key={c}>{c}</span>)}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSetupOpen(false)}>Cancel</Button>
            <Button className="bg-violet-600 text-white hover:bg-violet-500" disabled={code.length !== 6} onClick={async () => {
              if (await confirmTwoFactorSetup(code)) { setSetupOpen(false); toast({ title: '2FA enabled ✓', description: 'You will be asked for a live authenticator code at next login.' }) }
              else toast({ title: 'Invalid code', variant: 'destructive', description: 'Use the current 6-digit code from your authenticator app.' })
            }}>Confirm & enable</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* disable flow */}
      <Dialog open={disableOpen} onOpenChange={v => !v && setDisableOpen(false)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Disable 2FA</DialogTitle><DialogDescription>Confirm your password to turn off two-factor authentication.</DialogDescription></DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="2fa-pw">Password</Label>
            <Input id="2fa-pw" type="password" value={pw} onChange={e => setPw(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisableOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={async () => {
              const r = await disableTwoFactor(pw)
              if (r.ok) { setDisableOpen(false); toast({ title: '2FA disabled' }) }
              else toast({ title: 'Wrong password', variant: 'destructive' })
            }}>Disable</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

// ─── Sessions & login history ────────────────────────────────────────────────

function SessionsCard() {
  const allSessions = useSaas(s => s.sessions)
  const allHistory = useSaas(s => s.loginHistory)
  const uid = useSaas(s => s.currentUserId)
  const sessions = useMemo(() => allSessions.filter(x => x.userId === uid), [allSessions, uid])
  const history = useMemo(() => allHistory.filter(h => h.userId === uid).slice(0, 8), [allHistory, uid])
  const revokeSession = useSaas(s => s.revokeSession)
  const logout = useSaas(s => s.logout)
  const simulateSessionExpiry = useSaas(s => s.simulateSessionExpiry)

  return (
    <>
      <Card>
        <CardContent className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold">Active sessions</h2>
              <p className="text-xs text-muted-foreground">Devices currently signed in as you.</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => logout(true)}>Logout all devices</Button>
          </div>
          <div className="mt-4 space-y-2.5">
            {sessions.map(s => (
              <div key={s.id} className="flex items-center justify-between gap-3 rounded-xl border p-3">
                <div className="flex items-center gap-3">
                  <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-100 text-base">{s.device.includes('iPhone') || s.device.includes('Android') ? '📱' : s.device.includes('iPad') ? '📲' : '💻'}</span>
                  <div>
                    <p className="text-[13px] font-medium">{s.device} · {s.browser} {s.current && <Badge className="ml-1 bg-emerald-100 text-emerald-700 hover:bg-emerald-100">this device</Badge>}</p>
                    <p className="text-[11px] text-muted-foreground">{s.location} · IP {s.ip} · active {timeAgo(s.lastActiveAt)} · expires {new Date(s.expiresAt).toLocaleDateString()}</p>
                  </div>
                </div>
                {!s.current && <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => revokeSession(s.id)}>Revoke</Button>}
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl border border-dashed p-3">
            <p className="text-xs text-muted-foreground">Session policy: 30-day sessions with &ldquo;keep me signed in&rdquo;, 24h without. Expired sessions require re-login. <button onClick={simulateSessionExpiry} className="font-semibold text-violet-600 hover:text-violet-700">Simulate session expiry</button> to preview the &ldquo;session expired&rdquo; state.</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5">
          <h2 className="text-sm font-bold">Login history</h2>
          <p className="text-xs text-muted-foreground">Recent sign-ins, logouts and failed attempts on your account.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-[11px] uppercase tracking-wider text-zinc-400">
                  <th className="py-2 pr-3 font-semibold">When</th>
                  <th className="py-2 pr-3 font-semibold">Device</th>
                  <th className="py-2 pr-3 font-semibold">Location</th>
                  <th className="py-2 font-semibold">Result</th>
                </tr>
              </thead>
              <tbody>
                {history.map(h => (
                  <tr key={h.id} className="border-b last:border-0">
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">{new Date(h.time).toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-xs">{h.device}</td>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground">{h.location} · {h.ip}</td>
                    <td className="py-2.5">
                      {h.result === 'success' && <Badge className="bg-emerald-100 text-[10px] text-emerald-700 hover:bg-emerald-100">success</Badge>}
                      {h.result === 'failed' && <Badge className="bg-rose-100 text-[10px] text-rose-700 hover:bg-rose-100">failed</Badge>}
                      {h.result === 'logout' && <Badge variant="outline" className="text-[10px]">logout</Badge>}
                      {h.result === 'revoked' && <Badge className="bg-amber-100 text-[10px] text-amber-700 hover:bg-amber-100">revoked</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  )
}

// ─── View ────────────────────────────────────────────────────────────────────

export function AccountView() {
  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <div className="space-y-5">
        <ProfileCard />
        <PasswordCard />
      </div>
      <div className="space-y-5">
        <TwoFactorCard />
        <SessionsCard />
      </div>
    </div>
  )
}
