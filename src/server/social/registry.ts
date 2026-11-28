import { db } from '@/lib/db'
import { decryptSecret } from './crypto'
import type { PlatformAdapter, AdapterRequestContext } from './contract'
import { facebookAdapter } from './adapters/facebook'
import { instagramAdapter } from './adapters/instagram'
import { tiktokAdapter } from './adapters/tiktok'
import { snapchatAdapter } from './adapters/snapchat'
import { xAdapter } from './adapters/x'
import { whatsappAdapter } from './adapters/whatsapp'

// ─── Adapter registry ─────────────────────────────────────────────────────────
// The single source of truth mapping a platform id to its adapter. New
// platforms implement PlatformAdapter and register here — nothing else in the
// codebase branches on platform names.

export const ADAPTERS: Record<string, PlatformAdapter> = {
  facebook: facebookAdapter,
  instagram: instagramAdapter,
  tiktok: tiktokAdapter,
  snapchat: snapchatAdapter,
  x: xAdapter,
  whatsapp: whatsappAdapter,
}

export function adapterFor(platform: string): PlatformAdapter | undefined {
  return ADAPTERS[platform]
}

/** Platform ids supported by the adapter layer (all six mandatory platforms). */
export const adapterPlatformIds = () => Object.keys(ADAPTERS)

function appCredentialsFor(platform: string): AdapterRequestContext {
  switch (platform) {
    case 'facebook':
    case 'instagram':
    case 'whatsapp':
      return { appId: process.env.META_APP_ID ?? '', appSecret: process.env.META_APP_SECRET ?? '' }
    case 'tiktok':
      return { appId: process.env.TIKTOK_APP_ID ?? '', appSecret: process.env.TIKTOK_APP_SECRET ?? '' }
    case 'snapchat':
      return { appId: process.env.SNAP_CLIENT_ID ?? '', appSecret: process.env.SNAP_CLIENT_SECRET ?? '' }
    case 'x':
      return { appId: process.env.X_API_KEY ?? process.env.X_CLIENT_ID ?? '', appSecret: process.env.X_API_SECRET ?? '' }
    default:
      return { appId: '', appSecret: '' }
  }
}

export { appCredentialsFor }

/** Resolves the live/sandbox mode from deployment credentials. */
export function modeFor(platform: string): 'live' | 'sandbox' {
  const creds = appCredentialsFor(platform)
  return creds.appId && creds.appSecret ? 'live' : 'sandbox'
}

/** Decrypts the stored access token for an account (never leaves the server). */
export function accessTokenFor(account: { accessTokenEnc?: string | null }): string | null {
  return decryptSecret(account.accessTokenEnc)
}

/** Loads a workspace account row + adapter pair, validating tenant scope. */
export async function accountWithAdapter(workspaceId: string, accountId: string) {
  const account = await db.socialAccount.findFirst({ where: { id: accountId, workspaceId } })
  if (!account) return undefined
  const adapter = adapterFor(account.platform)
  if (!adapter) return undefined
  return { account, adapter, creds: appCredentialsFor(account.platform) }
}
