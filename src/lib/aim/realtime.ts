'use client'

import { useEffect } from 'react'
import { io, type Socket } from 'socket.io-client'
import { useAim } from './store'
import { useSaas } from './saas'

// ─── Realtime client (socket.io → Caddy gateway → mini-service) ─────────────
// A single app-lifetime connection. Auth is the normal session cookie, so no
// tokens live in JS. The server puts the socket into the active workspace
// room; every delivered event is merged into the aim store read-only.

let socket: Socket | null = null

export function ensureRealtimeSocket(): Socket {
  if (!socket) {
    socket = io('/?XTransformPort=3003', {
      path: '/',
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 3000,
      reconnectionDelayMax: 15000,
    })
    socket.on('event', (envelope: { event: string; payload: unknown }) => {
      try { useAim.getState().receiveRealtime(envelope.event, envelope.payload) } catch { /* never break UI on push */ }
    })
    socket.on('granted', (info: { workspaceId: string }) => {
      const wsId = useSaas.getState().currentWorkspaceId
      if (wsId && wsId !== info.workspaceId) socket?.emit('switch', wsId)
    })
  }
  return socket
}

export function disconnectRealtime() {
  socket?.disconnect()
  socket = null
}

/** Subscribe while authenticated with an active workspace. Re-joins on workspace switch. */
export function useRealtime(active: boolean) {
  const wsId = useSaas(s => s.currentWorkspaceId)
  useEffect(() => {
    if (!active || !wsId) return
    const s = ensureRealtimeSocket()
    s.emit('switch', wsId)
    return undefined
  }, [active, wsId])
}
