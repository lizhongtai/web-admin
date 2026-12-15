import * as signalR from '@microsoft/signalr'
import { BASE_URL, getToken } from '@/api/request'

export type RealtimeHandler = (payload: unknown) => void
export type RealtimeState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting'

class RealtimeClient {
  private connection: signalR.HubConnection | null = null
  private handlers = new Map<string, Set<RealtimeHandler>>()
  private stateListeners = new Set<(state: RealtimeState) => void>()
  public state: RealtimeState = 'disconnected'

  private setState(next: RealtimeState) {
    if (this.state === next) return
    this.state = next
    this.stateListeners.forEach((fn) => {
      try {
        fn(next)
      } catch {
        // 忽略单个监听异常
      }
    })
  }

  onStateChange(fn: (state: RealtimeState) => void): () => void {
    this.stateListeners.add(fn)
    fn(this.state)
    return () => {
      this.stateListeners.delete(fn)
    }
  }

  async connect(): Promise<void> {
    if (this.connection) return
    const token = getToken()
    if (!token) return

    this.setState('connecting')
    const hubUrl = BASE_URL ? `${BASE_URL}/notificationHub` : '/notificationHub'

    const conn = new signalR.HubConnectionBuilder()
      .withUrl(hubUrl, { accessTokenFactory: () => getToken() })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(signalR.LogLevel.Warning)
      .build()

    this.connection = conn

    conn.on('OnEvent', (eventType: string, payload: unknown) => {
      this.dispatch(eventType, payload)
      this.dispatch('*', { eventType, payload })
    })

    conn.onreconnecting(() => {
      this.setState('reconnecting')
    })

    conn.onreconnected(() => {
      this.setState('connected')
      this.dispatch('__reconnected', null)
    })

    conn.onclose(() => {
      if (this.connection === conn) {
        this.connection = null
      }
      this.setState('disconnected')
    })

    try {
      await conn.start()
      this.setState('connected')
    } catch {
      // 关键修复：首次建连失败必须置空 connection，避免死锁永久无法重连
      if (this.connection === conn) {
        this.connection = null
      }
      this.setState('disconnected')
    }
  }

  async disconnect(): Promise<void> {
    const conn = this.connection
    this.connection = null
    if (!conn) {
      this.setState('disconnected')
      return
    }
    try {
      await conn.stop()
    } catch {
      // ignore
    }
    this.setState('disconnected')
  }

  on(eventType: string, handler: RealtimeHandler): () => void {
    if (!this.handlers.has(eventType)) {
      this.handlers.set(eventType, new Set())
    }
    this.handlers.get(eventType)!.add(handler)
    return () => this.off(eventType, handler)
  }

  off(eventType: string, handler: RealtimeHandler): void {
    this.handlers.get(eventType)?.delete(handler)
  }

  private dispatch(eventType: string, payload: unknown): void {
    const set = this.handlers.get(eventType)
    if (!set) return
    set.forEach((fn) => {
      try {
        fn(payload)
      } catch {
        // 避免单个回调中断分发
      }
    })
  }
}

export const realtime = new RealtimeClient()
