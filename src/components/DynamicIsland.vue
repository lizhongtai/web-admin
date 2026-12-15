<script setup lang="ts">
/**
 * #1-238 灵动岛展开（Dynamic island）—— 按原版物理规格 1:1 实现
 * MIT License (c) Lorenzo Cabra · https://motion.sadjjk.cn/?lang=zh-Hans#1-238
 *
 * - 收起胶囊 168×36 px（圆角 18px）↔ 展开卡片 310×96 px（圆角 30px），纯黑 #000 + 琥珀金 #e09a12；
 * - 宽、高、圆角共用同一条欠阻尼弹簧（stiffness=380, damping=27.6, mass=0.9）实时积分；
 * - 两套内容晚 0.06s、用 0.22s 带 blur(6px) + scale(0.92) 交叉淡换；
 * - 按住时缩到 0.97 倍。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { CalendarDays, CheckCircle2, Sparkles, Clock } from 'lucide-vue-next'
import { getTodaySchedules } from '@/api/schedule'
import { parseTime, formatTimeRange } from '@/utils/date'
import type { ScheduleItem } from '@/types/api'

const router = useRouter()
const expanded = ref(false)
const pressed = ref(false)
const rootRef = ref<HTMLElement | null>(null)

// 原版弹簧参数：stiffness 380, damping 27.6 (bounce 40), mass 0.9
const prog = ref(0) // 0=收起, 1=展开（含轻微过冲）
let vel = 0
let rafId = 0
let lastTs = 0

function driveSpring() {
  if (rafId) return
  lastTs = performance.now()
  const tick = (now: number) => {
    const dt = Math.min(0.033, (now - lastTs) / 1000)
    lastTs = now
    const target = expanded.value ? 1 : 0
    const acc = (380 * (target - prog.value) - 27.6 * vel) / 0.9
    vel += acc * dt
    prog.value += vel * dt
    if (Math.abs(target - prog.value) < 0.001 && Math.abs(vel) < 0.002) {
      prog.value = target
      vel = 0
      rafId = 0
      return
    }
    rafId = requestAnimationFrame(tick)
  }
  rafId = requestAnimationFrame(tick)
}

function toggleIsland() {
  expanded.value = !expanded.value
  driveSpring()
}

function closeIsland() {
  if (!expanded.value) return
  expanded.value = false
  driveSpring()
}

const islandStyle = computed(() => {
  const g = prog.value
  const w = 178 + (316 - 178) * g
  const h = 36 + (104 - 36) * g
  const r = Math.max(12, 18 + (28 - 18) * g)
  const sc = pressed.value ? 0.97 : 1
  return {
    width: `${w}px`,
    height: `${h}px`,
    borderRadius: `${r}px`,
    transform: `translateX(-50%) scale(${sc})`
  }
})

// 两套内容带 6px 模糊 + 0.92 缩放交叉淡换
const collapsedOpacity = computed(() => Math.max(0, Math.min(1, 1 - prog.value * 1.9)))
const expandedOpacity = computed(() => Math.max(0, Math.min(1, (prog.value - 0.32) * 1.65)))

// 使用后端专用 /api/schedules/today（避免 from=to 导致 StartTime >= from && StartTime < to 永远为空）
const { data: todayRes } = useQuery({
  queryKey: ['schedules', 'island-today'],
  queryFn: () => getTodaySchedules(),
  staleTime: 20_000,
  refetchInterval: 30_000
})

// 响应式当前时间戳，每 15 秒刷新一次，到达上课时间自动切换状态
const nowTick = ref(Date.now())
let tickTimer: number | null = null

const todayList = computed<ScheduleItem[]>(() => {
  const raw = todayRes.value
  if (Array.isArray(raw)) return raw
  // 兼容可能返回分页对象的旧版本接口
  const items = (raw as { items?: ScheduleItem[] } | undefined)?.items
  return Array.isArray(items) ? items : []
})

const activeClass = computed(() => {
  const now = nowTick.value
  const list = todayList.value

  // 1) 优先匹配后端已明确标记为「进行中 (status === 2)」的课次
  const started = list.find((s) => s.status === 2)
  if (started) return { kind: 'ongoing' as const, item: started }

  // 2) 其次匹配当前时间已落入上课时间段内的待上课课次（防止未手动点开课时漏显）
  const inWindow = list
    .filter((s) => {
      if (s.status !== 1) return false
      const st = parseTime(s.startTime)?.valueOf() ?? 0
      const et = parseTime(s.endTime)?.valueOf() ?? 0
      return st > 0 && et > st && now >= st && now < et
    })
    .sort((a, b) => (parseTime(a.startTime)?.valueOf() ?? 0) - (parseTime(b.startTime)?.valueOf() ?? 0))[0]
  if (inWindow) return { kind: 'ongoing' as const, item: inWindow }

  // 3) 否则匹配今日最近一节尚未结束的待上课课次
  const upcoming = list
    .filter((s) => s.status === 1 && (parseTime(s.endTime)?.valueOf() ?? 0) >= now)
    .sort((a, b) => (parseTime(a.startTime)?.valueOf() ?? 0) - (parseTime(b.startTime)?.valueOf() ?? 0))[0]
  if (upcoming) return { kind: 'upcoming' as const, item: upcoming }

  return null
})

const capsuleLabel = computed(() => {
  if (!activeClass.value) {
    return todayList.value.length ? `今日 ${todayList.value.length} 节已完结` : '今日暂无排课'
  }
  const { kind, item } = activeClass.value
  return kind === 'ongoing'
    ? `${item.courseName} · 上课中`
    : `${item.courseName} · ${parseTime(item.startTime)?.format('HH:mm') ?? ''}`
})

function go(path: string) {
  closeIsland()
  router.push(path)
}

function onDocClick(e: MouseEvent) {
  if (!rootRef.value?.contains(e.target as Node)) closeIsland()
}

onMounted(() => {
  document.addEventListener('mousedown', onDocClick)
  tickTimer = window.setInterval(() => {
    nowTick.value = Date.now()
  }, 15_000)
})
onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  if (tickTimer) window.clearInterval(tickTimer)
  document.removeEventListener('mousedown', onDocClick)
})
</script>

<template>
  <div ref="rootRef" class="relative hidden h-9 w-[178px] xl:block">
    <div
      class="absolute top-0 left-1/2 z-50 cursor-pointer overflow-hidden bg-black text-white shadow-[0_6px_22px_rgba(0,0,0,0.32)] select-none"
      :style="islandStyle"
      @pointerdown="pressed = true"
      @pointerup="pressed = false"
      @pointerleave="pressed = false"
      @click="toggleIsland"
    >
      <!-- 收起态内容 -->
      <div
        class="absolute inset-0 flex items-center justify-between px-3.5 transition-none"
        :style="{
          opacity: collapsedOpacity,
          filter: `blur(${(1 - collapsedOpacity) * 6}px)`,
          transform: `scale(${0.92 + 0.08 * collapsedOpacity})`,
          pointerEvents: expanded ? 'none' : 'auto'
        }"
      >
        <span class="flex items-center gap-2 min-w-0">
          <span
            class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
            :class="
              activeClass?.kind === 'ongoing'
                ? 'bg-[#ef4444]/25 text-[#fb7185]'
                : 'bg-[#e09a12]/25 text-[#f5b638]'
            "
          >
            <Clock class="h-3 w-3" />
          </span>
          <span class="truncate text-xs font-semibold text-white/95">{{ capsuleLabel }}</span>
        </span>
        <span
          class="ml-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
          :class="
            activeClass?.kind === 'ongoing'
              ? 'bg-[#fb7185] animate-pulse'
              : activeClass
                ? 'bg-[#f5b638] animate-pulse'
                : 'bg-white/35'
          "
        />
      </div>

      <!-- 展开态内容 -->
      <div
        class="absolute inset-0 flex flex-col justify-between p-3.5"
        :style="{
          opacity: expandedOpacity,
          filter: `blur(${(1 - expandedOpacity) * 6}px)`,
          transform: `scale(${0.92 + 0.08 * expandedOpacity})`,
          pointerEvents: expanded ? 'auto' : 'none'
        }"
        @click.stop
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <span
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              :class="
                activeClass?.kind === 'ongoing'
                  ? 'bg-[#ef4444]/25 text-[#fb7185]'
                  : 'bg-[#e09a12]/25 text-[#f5b638]'
              "
            >
              <Clock class="h-4 w-4" />
            </span>
            <div class="min-w-0">
              <div class="truncate text-xs font-bold text-white">
                {{
                  activeClass
                    ? activeClass.kind === 'ongoing'
                      ? `${activeClass.item.courseName}（上课中）`
                      : activeClass.item.courseName
                    : `今日共 ${todayList.length} 节排课`
                }}
              </div>
              <div class="num-tabular truncate text-[11px] font-semibold text-[#f5b638]">
                {{ activeClass ? formatTimeRange(activeClass.item.startTime, activeClass.item.endTime) : '点击下方快捷入口' }}
              </div>
            </div>
          </div>
          <button
            type="button"
            class="cursor-pointer rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/70 hover:bg-white/20"
            @click="closeIsland"
          >
            收起
          </button>
        </div>

        <div class="grid grid-cols-3 gap-1.5 pt-1">
          <button
            type="button"
            class="btn-spring flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-white/12 py-1.5 text-[11px] font-semibold text-white hover:bg-white/22"
            @click="go('/schedules')"
          >
            <CalendarDays class="h-3.5 w-3.5 text-[#f5b638]" /> 排课
          </button>
          <button
            type="button"
            class="btn-spring flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-white/12 py-1.5 text-[11px] font-semibold text-white hover:bg-white/22"
            @click="go('/attendance')"
          >
            <CheckCircle2 class="h-3.5 w-3.5 text-[#7fb08d]" /> 点名
          </button>
          <button
            type="button"
            class="btn-spring flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-white/12 py-1.5 text-[11px] font-semibold text-white hover:bg-white/22"
            @click="go('/ai-chat')"
          >
            <Sparkles class="h-3.5 w-3.5 text-[#8aa9d1]" /> 问 AI
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
