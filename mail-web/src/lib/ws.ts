const HEARTBEAT_MS = 25_000
const RECONNECT_MAX_MS = 30_000
const CLOSE_UNAUTHORIZED = 4401

export interface RealtimeOptions {
  enabled: boolean
  onMail: (event: { accountId?: number; emailId?: number }) => void
  onStatusChange?: (connected: boolean) => void
}

export function createRealtimeClient() {
  let socket: WebSocket | null = null
  let heartbeatTimer: number | null = null
  let reconnectTimer: number | null = null
  let attempt = 0
  let stopped = true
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
        attempt = 0
        opts?.onStatusChange?.(true)
        heartbeatTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('ping')
          }
        }, HEARTBEAT_MS)
      }

      ws.onmessage = (e) => {
        if (e.data === 'pong') return
        try {
          const parsed = JSON.parse(e.data)
          opts?.onMail(parsed)
        } catch {
          opts?.onMail({})
        }
      }

      ws.onclose = (e) => {
        clearTimers()
        opts?.onStatusChange?.(false)
        if (stopped || e.code === CLOSE_UNAUTHORIZED) return
        const delay = Math.min(1000 * Math.pow(2, attempt), RECONNECT_MAX_MS)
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

  return {
    start(nextOpts: RealtimeOptions) {
      opts = nextOpts
      stopped = false
      attempt = 0
      connect()
    },
    stop() {
      stopped = true
      clearTimers()
      if (socket) {
        socket.close()
        socket = null
      }
      opts?.onStatusChange?.(false)
    },
  }
}
