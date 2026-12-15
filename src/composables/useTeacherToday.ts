import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getTeacherDashboard } from '@/api/teacher'
import { useUserStore } from '@/stores/user'
import { parseTime } from '@/utils/date'

/** 剩余节次每分钟重算一次（页面隐藏时不空转） */
const TICK_MS = 60_000

interface TodayScheduleLike {
  endTime: string
}

export function useTeacherToday() {
  const userStore = useUserStore()
  const schedules = ref<TodayScheduleLike[]>([])
  const total = ref(0)
  const loaded = ref(false)
  const now = ref(Date.now())

  let timer: number | undefined
  let inflight = false

  const isTeacher = computed(() => {
    const profile = userStore.profile
    if (!profile) return false
    return (profile.teacherId ?? 0) > 0 || profile.roles.includes('TEACHER')
  })

  const visible = computed(() => isTeacher.value && loaded.value)

  const remaining = computed(
    () =>
      schedules.value.filter((item) => {
        const endMs = parseTime(item.endTime)?.valueOf() ?? 0
        return endMs > now.value
      }).length
  )

  const percent = computed(() => {
    const done = total.value - remaining.value
    if (!total.value || done <= 0) return 0
    return Math.round((done / total.value) * 100)
  })

  async function load() {
    if (inflight) return
    inflight = true
    try {
      const data = await getTeacherDashboard()
      schedules.value = data.todaySchedules ?? []
      total.value = data.todayCourseCount ?? schedules.value.length
      loaded.value = true
    } catch {
      schedules.value = []
      total.value = 0
      loaded.value = false
    } finally {
      inflight = false
    }
  }

  function tick() {
    now.value = Date.now()
  }

  function handleVisibility() {
    if (!document.hidden) tick()
  }

  watch(
    isTeacher,
    (value) => {
      if (value) void load()
    },
    { immediate: true }
  )

  onMounted(() => {
    timer = window.setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', handleVisibility)
  })

  onBeforeUnmount(() => {
    if (timer) window.clearInterval(timer)
    document.removeEventListener('visibilitychange', handleVisibility)
  })

  return { visible, remaining, total, percent }
}
