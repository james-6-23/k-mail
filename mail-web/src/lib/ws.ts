const HEARTBEAT_MS = 25_000
const RECONNECT_MAX_MS = 30_000
const CLOSE_UNAUTHORIZED = 4401

export interface RealtimeOptions {
  enabled: boolean
  onMail: (event: { accountId?: number; emailId?: number }) => void
  onStatusChange?: (connected: boolean) => void
  onResume?: () => void
}

export function createRealtimeClient() {
  let socket: WebSocket | null = null
  let heartbeatTimer: number | null = null
  let reconnectTimer: number | null = null
  let attempt = 0
  let stopped = true
  let opened = false
  let opts: RealtimeOptions | null = null

  function getWsUrl() {
    const token = localStorage.getItem('token') || ''
    if (!token) return ''
    const base = import.meta.env.VITE_BASE_URL || '/api'
    const httpUrl = new URL(base, window.location.origin)
    const protocol = httpUrl.protocol === 'https:' ? 'wss:' : 'ws:'
    const wsUrl = new URL(`${protocol}//${httpUrl.host}/realtime`)
    wsUrl.searchParams.set('token', token)
    return wsUrl.toString()
  }

  function clearTimers() {
    if (heartbeatTimer) {
      window.clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
    if (reconnectTimer) {
      window.clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  function connect() {
    if (stopped || !opts?.enabled) return
    const url = getWsUrl()
    if (!url) return
    if (socket && socket.readyState !== WebSocket.CLOSED) return

    try {
      const ws = new WebSocket(url)
      socket = ws

      ws.onopen = () => {
        if (socket !== ws || stopped) return
        const resume = opened || attempt > 0
        opened = true
        attempt = 0
        opts?.onStatusChange?.(true)
        if (resume) opts?.onResume?.()
        let lastSeen = Date.now()
        ws.onmessage = (e) => {
          lastSeen = Date.now()
          if (e.data === 'pong') return
          try {
            opts?.onMail(JSON.parse(e.data))
          } catch {
            opts?.onMail({})
          }
        }
        heartbeatTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            if (Date.now() - lastSeen > HEARTBEAT_MS * 2.5) {
              ws.close()
              return
            }
            ws.send('ping')
          }
        }, HEARTBEAT_MS)
      }

      ws.onclose = (e) => {
        if (socket !== ws) return
        clearTimers()
        opts?.onStatusChange?.(false)
        if (stopped || e.code === CLOSE_UNAUTHORIZED) return
        const delay = Math.min(1000 * Math.pow(2, attempt) + Math.random() * 500, RECONNECT_MAX_MS)
        attempt += 1
        reconnectTimer = window.setTimeout(connect, delay)
      }

      ws.onerror = () => {
        ws.close()
      }
    } catch {
      opts?.onStatusChange?.(false)
    }
  }

  function resume() {
    if (stopped || document.hidden) return
    if (socket?.readyState === WebSocket.OPEN) opts?.onResume?.()
    else connect()
  }

  return {
    start(nextOpts: RealtimeOptions) {
      opts = nextOpts
      stopped = false
      attempt = 0
      opened = false
      window.addEventListener('online', resume)
      document.addEventListener('visibilitychange', resume)
      connect()
    },
    stop() {
      stopped = true
      window.removeEventListener('online', resume)
      document.removeEventListener('visibilitychange', resume)
      clearTimers()
      if (socket) {
        socket.close()
        socket = null
      }
      opts?.onStatusChange?.(false)
    },
  }
}
