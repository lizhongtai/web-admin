import { defineStore } from 'pinia'
import { ref } from 'vue'
import { realtime, type RealtimeState } from '@/utils/signalr'
import { getUnreadCount } from '@/api/message'
import { queryClient } from '@/lib/queryClient'

export interface RealtimeNotice {
  eventType: string
  payload: unknown
  at: string
}

export const useRealtimeStore = defineStore('realtime', () => {
  const state = ref<RealtimeState>(realtime.state)
  const unreadCount = ref(0)
  const recentEvents = ref<RealtimeNotice[]>([])

  let started = false
  let unsubs: Array<() => void> = []
  let unreadTimer: number | null = null

  async function refreshUnread() {
    try {
      const count = await getUnreadCount()
      unreadCount.value = typeof count === 'number' ? count : 0
    } catch {
      // 静默忽略
    }
  }

  function scheduleRefreshUnread() {
    if (unreadTimer) window.clearTimeout(unreadTimer)
    unreadTimer = window.setTimeout(() => {
      unreadTimer = null
      refreshUnread()
    }, 600)
  }

  /** SignalR → TanStack Vue Query 全局单点缓存失效桥接 */
  function invalidateByEvent(eventType: string) {
    const ev = eventType.toLowerCase()
    if (ev.includes('schedule')) {
      queryClient.invalidateQueries({ queryKey: ['schedules'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    }
    if (ev.includes('attendance') || ev.includes('sign')) {
      queryClient.invalidateQueries({ queryKey: ['attendance'] })
      queryClient.invalidateQueries({ queryKey: ['schedules'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    }
    if (ev.includes('homework')) {
      queryClient.invalidateQueries({ queryKey: ['homework'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    }
    if (ev.includes('notice')) {
      queryClient.invalidateQueries({ queryKey: ['notices'] })
    }
    if (ev.includes('message')) {
      queryClient.invalidateQueries({ queryKey: ['messages'] })
    }
  }

  async function start() {
    if (started) {
      await realtime.connect()
      return
    }
    started = true

    unsubs.push(
      realtime.onStateChange((next) => {
        state.value = next
      })
    )

    unsubs.push(
      realtime.on('*', (raw) => {
        const { eventType, payload } = (raw || {}) as { eventType?: string; payload?: unknown }
        if (!eventType) return
        const at = new Date().toLocaleTimeString('zh-CN', { hour12: false })
        recentEvents.value.unshift({ eventType, payload, at })
        if (recentEvents.value.length > 30) {
          recentEvents.value.length = 30
        }
        invalidateByEvent(eventType)
        scheduleRefreshUnread()
      })
    )

    unsubs.push(
      realtime.on('__reconnected', () => {
        refreshUnread()
        queryClient.invalidateQueries()
      })
    )

    await Promise.all([realtime.connect(), refreshUnread()])
  }

  async function stop() {
    if (unreadTimer) {
      window.clearTimeout(unreadTimer)
      unreadTimer = null
    }
    unsubs.forEach((fn) => fn())
    unsubs = []
    started = false
    unreadCount.value = 0
    recentEvents.value = []
    await realtime.disconnect()
  }

  return {
    state,
    unreadCount,
    recentEvents,
    refreshUnread,
    start,
    stop
  }
})
