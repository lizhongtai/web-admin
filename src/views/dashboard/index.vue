<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import {
  CalendarDays,
  Clock,
  ClipboardCheck,
  Sparkles,
  ArrowUpRight,
  CheckCircle2,
  Megaphone,
  ChevronRight,
  RefreshCw
} from 'lucide-vue-next'
import InkDeskCorner from '@/components/InkDeskCorner.vue'
import JButton from '@/components/ui/JButton.vue'
import JChart from '@/components/ui/JChart.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JNumberTicker from '@/components/ui/JNumberTicker.vue'
import { getDashboard } from '@/api/dashboard'
import { getTeacherDashboard } from '@/api/teacher'
import { getTodaySchedules } from '@/api/schedule'
import { useUserStore } from '@/stores/user'
import { useThemeStore } from '@/stores/theme'
import { formatTimeRange } from '@/utils/date'
import { getScheduleStatus } from '@/constants/dicts'
import { toast } from '@/composables/useToast'
import { initSnowEffect, type SnowEffectHandle } from '@/utils/snowEffect'
import type { AdminDashboard, ScheduleItem } from '@/types/api'

const router = useRouter()
const userStore = useUserStore()
const themeStore = useThemeStore()

const attendanceCardRef = ref<HTMLElement | null>(null)
const todoCardRef = ref<HTMLElement | null>(null)
let snowHandle: SnowEffectHandle | null = null

onMounted(async () => {
  await nextTick()
  const targets = [attendanceCardRef.value, todoCardRef.value].filter(
    (el): el is HTMLElement => el instanceof HTMLElement
  )
  if (targets.length) {
    snowHandle = initSnowEffect(targets, {
      zIndex: 25,
      getBlockedTop: () => {
        const header = document.querySelector('header')
        return header ? header.getBoundingClientRect().bottom : 0
      }
    })
  }
})

onBeforeUnmount(() => {
  snowHandle?.destroy()
  snowHandle = null
})

const greeting = computed(() => {
  const h = new Date().getHours()
  if (h < 6) return '夜深了'
  if (h < 12) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
})

const todayLabel = computed(() => {
  const d = new Date()
  const weeks = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${weeks[d.getDay()]}`
})

const isAdmin = computed(() => userStore.isAdmin)

const {
  data: summary,
  isLoading: loadingSummary,
  isFetching: fetchingSummary,
  refetch: refetchSummary
} = useQuery<AdminDashboard>({
  queryKey: ['dashboard', 'summary', isAdmin],
  enabled: computed(() => !!userStore.profile),
  queryFn: async () => {
    if (userStore.isAdmin) {
      return await getDashboard()
    }
    try {
      return await getDashboard()
    } catch {
      const td = await getTeacherDashboard()
      return {
        todayCourseCount: td.todayCourseCount ?? td.todaySchedules?.length ?? 0,
        todaySignInCount: td.todaySchedules?.reduce((acc, item) => acc + (item.signedCount ?? 0), 0) ?? 0,
        pendingHomeworkCount: td.pendingHomeworkCount ?? 0,
        pendingLeaveCount: td.pendingLeaveCount ?? 0,
        teacherCount: 1,
        studentCount: (td as unknown as { studentCount?: number }).studentCount,
        attendanceRate: (td as unknown as { attendanceRate?: number }).attendanceRate,
        homeworkSubmitRate: (td as unknown as { homeworkSubmitRate?: number }).homeworkSubmitRate,
        attendanceTrend: [],
        homeworkTrend: [],
        todaySchedules: td.todaySchedules ?? [],
        pendingLeaves: []
      } as AdminDashboard
    }
  }
})

const {
  data: todayScheduleRes,
  isLoading: loadingToday,
  isFetching: fetchingToday,
  refetch: refetchToday
} = useQuery({
  queryKey: ['schedules', 'today'],
  queryFn: () => getTodaySchedules()
})

const isFetching = computed(() => fetchingSummary.value || fetchingToday.value)

async function handleRefresh() {
  await Promise.all([refetchSummary(), refetchToday()])
  toast.success('已刷新')
}

const todayClasses = computed<ScheduleItem[]>(
  () => summary.value?.todaySchedules ?? todayScheduleRes.value ?? []
)

const todayCourseCount = computed(() => summary.value?.todayCourseCount ?? todayClasses.value.length)
const hasAttendanceRate = computed(() => summary.value?.attendanceRate != null)
const attendancePercent = computed(() => {
  const r = Number(summary.value?.attendanceRate ?? 0)
  if (!Number.isFinite(r)) return 0
  return Math.min(100, Math.max(0, Math.round(r)))
})

// 无框大字号杂志指标带（带 01-04 建筑索引）
const editorialMetrics = computed(() => [
  { idx: '01', label: '今日排课', value: todayCourseCount.value, unit: '节', to: '/schedules' },
  summary.value?.studentCount != null || isAdmin.value
    ? { idx: '02', label: '在读学员', value: summary.value?.studentCount ?? 0, unit: '人', to: '/students' }
    : { idx: '02', label: '待审请假', value: summary.value?.pendingLeaveCount ?? 0, unit: '条', to: '/schedules' },
  { idx: '03', label: '今日签到', value: summary.value?.todaySignInCount ?? 0, unit: '人次', to: '/attendance' },
  { idx: '04', label: '待批作业', value: summary.value?.pendingHomeworkCount ?? 0, unit: '份', to: '/homework' }
])

// 右侧 Studio Inspector 待办队列
const actionQueue = computed(() => [
  {
    title: '批改学生作业',
    desc: '查看最新提交并给予评语',
    count: summary.value?.pendingHomeworkCount ?? 0,
    unit: '份',
    tone: 'text-sk-yellow bg-sk-yellow-face',
    icon: ClipboardCheck,
    to: '/homework'
  },
  {
    title: '审批请假申请',
    desc: '处理学员调课与请假单',
    count: summary.value?.pendingLeaveCount ?? 0,
    unit: '条',
    tone: 'text-accent bg-accent-soft',
    icon: Clock,
    to: '/schedules'
  },
  {
    title: '核对课堂考勤',
    desc: hasAttendanceRate.value ? `当前出勤率 ${attendancePercent.value}%` : '查看今日课堂签到情况',
    count: summary.value?.todaySignInCount ?? 0,
    unit: '人次',
    tone: 'text-sk-green bg-sk-green-face',
    icon: CheckCircle2,
    to: '/attendance'
  }
])

const quickActions = [
  { title: '月历排课与调课', sub: '可视化甘特与冲突校验', icon: CalendarDays, to: '/schedules', color: 'bg-[#181715] text-[#dfc38d]' },
  { title: 'AI 教务小助手', sub: '自然语言查课、排课与代办', icon: Sparkles, to: '/ai-chat', color: 'text-sk-blue bg-sk-blue-face' },
  { title: '发布家校通知', sub: '一键触达家长与在读学员', icon: Megaphone, to: '/notices', color: 'text-sk-yellow bg-sk-yellow-face' }
]

const RING_R = 44
const RING_C = 2 * Math.PI * RING_R
const ringOffset = computed(() => RING_C * (1 - attendancePercent.value / 100))

function statusToneClass(status?: number) {
  if (status === 2) return 'bg-sk-green-face text-sk-green border-sk-green/25'
  if (status === 1) return 'bg-sk-blue-face text-sk-blue border-sk-blue/25'
  if (status === 3) return 'bg-sk-yellow-face text-sk-yellow border-sk-yellow/25'
  return 'bg-card-warm text-ink-2 border-line-weak'
}

// 丝滑渐变面积折线图 + 磨砂玻璃自定义 Tooltip
const chartOption = computed(() => {
  const isDark = themeStore.isDark
  const lineColor = isDark ? '#dfc38d' : '#181715'
  const gridLine = isDark ? 'rgba(241,237,230,0.07)' : 'rgba(25,24,22,0.065)'
  const labelColor = isDark ? '#8b8378' : '#7b756c'
  const trend = summary.value?.attendanceTrend ?? []
  const labels = trend.length ? trend.map((i) => (i.date.length > 5 ? i.date.slice(5, 10) : i.date)) : ['近7日']
  const values = trend.length ? trend.map((i) => i.courseCount) : [0]

  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#181715',
      borderColor: 'rgba(201,169,110,0.35)',
      borderWidth: 1,
      padding: [10, 14],
      extraCssText: 'border-radius: 12px; box-shadow: 0 12px 28px -8px rgba(0,0,0,0.35);',
      textStyle: { color: '#f6f2ea', fontSize: 12 }
    },
    grid: { left: 8, right: 12, top: 18, bottom: 14, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: labels,
      axisLine: { lineStyle: { color: gridLine } },
      axisTick: { show: false },
      axisLabel: { color: labelColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { type: 'solid', color: gridLine } },
      axisLabel: { color: labelColor, fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }
    },
    series: [
      {
        name: '排课节数',
        type: 'line',
        smooth: 0.42,
        symbol: 'circle',
        symbolSize: 7,
        showSymbol: false,
        data: values,
        lineStyle: { width: 2.4, color: lineColor },
        itemStyle: { color: '#c9a96e', borderColor: isDark ? '#191816' : '#ffffff', borderWidth: 2 },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: isDark ? 'rgba(223,195,141,0.28)' : 'rgba(201,169,110,0.26)' },
              { offset: 1, color: 'rgba(201,169,110,0.0)' }
            ]
          }
        }
      }
    ]
  }
})
</script>

<template>
  <div class="space-y-8">
    <!-- 一、全幅杂志首屏：超大衬线问候 + 01–04 无框建筑指标带，右侧 100% 原封不动保留 InkDeskCorner -->
    <section class="stagger-1 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
      <div class="space-y-6 lg:col-span-6">
        <div class="space-y-3">
          <div class="inline-flex items-center gap-2 font-mono text-[10.5px] font-semibold tracking-[0.16em] text-ink-3 uppercase">
            <span class="h-1.5 w-1.5 rounded-full bg-[#c9a96e] shadow-[0_0_8px_rgba(201,169,110,0.8)]" />
            <span>STUDIO BRIEF · {{ todayLabel }}</span>
          </div>

          <h1 class="font-serif text-[34px] leading-[1.15] font-bold tracking-[-0.03em] text-ink sm:text-[44px]">
            {{ greeting }}，{{ userStore.displayName }}
          </h1>

          <p class="max-w-lg text-[14px] leading-relaxed text-ink-2">
            静奢无边工作室已就绪。轻拉右侧书桌台灯拉绳，随时在暖象牙白与深夜黑曜石画廊间光波切换。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
            <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
            刷新
          </JButton>
          <JButton @click="router.push('/schedules')">
            <CalendarDays class="h-4 w-4" />
            打开今日课表
          </JButton>
          <JButton variant="secondary" @click="router.push('/ai-chat')">
            <Sparkles class="h-4 w-4 text-accent" />
            问 AI 小助手
          </JButton>
        </div>

        <!-- 01–04 无框建筑指标带 -->
        <div class="grid grid-cols-2 gap-y-4 border-t border-line-weak pt-5 sm:grid-cols-4">
          <button
            v-for="(m, idx) in editorialMetrics"
            :key="m.label"
            type="button"
            class="group cursor-pointer text-left transition-opacity hover:opacity-85"
            :class="idx > 0 ? 'sm:border-l sm:border-line-hair sm:pl-5' : ''"
            @click="router.push(m.to)"
          >
            <div class="flex items-center gap-1.5">
              <span class="font-mono text-[10px] font-semibold text-[#b89558]">{{ m.idx }}</span>
              <span class="text-[11.5px] font-medium text-ink-3">{{ m.label }}</span>
            </div>
            <div v-if="loadingSummary && !summary" class="mt-2 h-8 w-16 animate-pulse rounded-lg bg-paper-elevated" />
            <div v-else class="mt-1.5 flex items-baseline gap-1">
              <JNumberTicker
                :value="m.value"
                class="num-tabular text-[32px] leading-none font-semibold tracking-[-0.04em] text-ink transition-colors group-hover:text-accent"
              />
              <span class="text-xs text-ink-3">{{ m.unit }}</span>
            </div>
          </button>
        </div>
      </div>

      <!-- 书桌一角（100% 原封不动保留） -->
      <div class="lg:col-span-6">
        <InkDeskCorner />
      </div>
    </section>

    <!-- 二、双轨工作舱：左 8 栏（双材质拼色宽幅数据画廊 + 时间轴日程流） × 右 4 栏（通高 Inspector 侧舱） -->
    <section class="stagger-2 grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <!-- 左侧主工作轨（col-span-8） -->
      <div class="space-y-6 lg:col-span-8">
        <!-- 雕塑级双材质宽幅画廊：左曜石黑香槟金出勤舱 × 右雪花白平滑折线图 -->
        <div ref="attendanceCardRef" class="journal-card grid grid-cols-1 overflow-hidden !rounded-[24px] md:grid-cols-12">
          <!-- 左：哑光曜石黑香槟金出勤舱 -->
          <div
            class="relative flex flex-col justify-between p-6 text-[#f6f2ea] md:col-span-4"
            style="
              background:
                radial-gradient(120% 90% at 100% 0%, rgba(201, 169, 110, 0.22) 0%, transparent 58%),
                linear-gradient(165deg, #211f1c 0%, #151412 100%);
            "
          >
            <div>
              <div class="font-mono text-[10px] font-semibold tracking-[0.16em] text-[#c9a96e] uppercase">
                ATTENDANCE
              </div>
              <h2 class="mt-1 font-serif text-[16px] font-bold text-[#faf7f2]">课堂出勤概览</h2>
            </div>

            <div class="my-5 flex items-center justify-center">
              <div class="relative flex h-[112px] w-[112px] items-center justify-center">
                <svg class="h-full w-full -rotate-90" viewBox="0 0 112 112">
                  <circle cx="56" cy="56" :r="RING_R" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="6.5" />
                  <circle
                    cx="56"
                    cy="56"
                    :r="RING_R"
                    fill="none"
                    stroke="#dfc38d"
                    stroke-width="6.5"
                    stroke-linecap="round"
                    :stroke-dasharray="RING_C"
                    :stroke-dashoffset="ringOffset"
                    class="transition-all duration-700"
                    style="filter: drop-shadow(0 0 8px rgba(223, 195, 141, 0.45))"
                  />
                </svg>
                <div class="absolute inset-0 flex flex-col items-center justify-center">
                  <span class="num-tabular text-[24px] font-semibold tracking-tight text-[#faf7f2]">
                    {{ attendancePercent }}%
                  </span>
                  <span class="text-[10px] text-[#aba397]">今日出勤</span>
                </div>
              </div>
            </div>

            <div class="flex items-center justify-between border-t border-white/[0.1] pt-3 text-xs text-[#aba397]">
              <span>在岗教师 {{ summary?.teacherCount ?? 0 }} 位</span>
              <button
                type="button"
                class="cursor-pointer font-medium text-[#dfc38d] hover:underline"
                @click="router.push('/attendance')"
              >
                详情 →
              </button>
            </div>
          </div>

          <!-- 右：雪花白画廊近 7 日平滑面积折线图 -->
          <div class="bg-card p-6 md:col-span-8">
            <div class="mb-2 flex items-center justify-between">
              <div>
                <div class="font-mono text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase">
                  7-DAY CADENCE
                </div>
                <h2 class="mt-0.5 font-serif text-[16px] font-bold text-ink">近 7 日排课节奏</h2>
              </div>
              <span class="rounded-full border border-line-weak bg-card-warm px-2.5 py-0.5 font-mono text-[10px] text-ink-3">
                COURSES / DAY
              </span>
            </div>
            <div v-if="loadingSummary && !summary" class="h-[210px] animate-pulse rounded-xl bg-paper-elevated/70" />
            <JChart v-else :option="chartOption" height="210px" />
          </div>
        </div>

        <!-- 今日课程时间轴日程流 -->
        <div class="journal-card !rounded-[24px] p-6">
          <div class="mb-5 flex items-center justify-between border-b border-line-hair pb-3.5">
            <div>
              <div class="font-mono text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase">
                TODAY TIMELINE
              </div>
              <h2 class="mt-0.5 font-serif text-[17px] font-bold tracking-[-0.02em] text-ink">今日课程时间轴</h2>
            </div>
            <JButton variant="ghost" size="sm" @click="router.push('/schedules')">
              全部课表 →
            </JButton>
          </div>

          <div v-if="loadingToday" class="space-y-3 py-2">
            <div v-for="n in 3" :key="n" class="h-16 animate-pulse rounded-xl bg-card-warm" />
          </div>

          <div v-else-if="todayClasses.length" class="relative space-y-2.5 pl-6">
            <div class="pointer-events-none absolute top-3 bottom-3 left-[7px] w-px bg-line-weak" />

            <button
              v-for="cls in todayClasses"
              :key="cls.id"
              type="button"
              class="group relative flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl border border-line-hair bg-card-warm/50 px-4 py-3.5 text-left transition-all duration-150 hover:border-line hover:bg-card hover:shadow-xs"
              @click="router.push('/schedules')"
            >
              <span class="absolute top-1/2 -left-[22px] flex h-3 w-3 -translate-y-1/2 items-center justify-center">
                <span
                  v-if="cls.status === 1"
                  class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-sk-blue opacity-60"
                />
                <span
                  class="relative inline-flex h-2.5 w-2.5 rounded-full border-2 border-card"
                  :class="
                    cls.status === 2
                      ? 'bg-sk-green'
                      : cls.status === 1
                        ? 'bg-sk-blue'
                        : cls.status === 3
                          ? 'bg-sk-yellow'
                          : 'bg-line-strong'
                  "
                />
              </span>

              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="num-tabular font-mono text-xs font-semibold text-ink-2">
                    {{ formatTimeRange(cls.startTime, cls.endTime) }}
                  </span>
                  <span class="truncate text-[14px] font-semibold text-ink">
                    {{ cls.courseName || '未命名课程' }}
                  </span>
                  <span
                    class="rounded-full border px-2 py-0.5 text-[10.5px] font-medium"
                    :class="statusToneClass(cls.status)"
                  >
                    {{ getScheduleStatus(cls.status).label }}
                  </span>
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-3">
                  <span v-if="cls.teacherName">授课：{{ cls.teacherName }}</span>
                  <span v-if="cls.students?.length">学员：{{ cls.students.map((s) => s.realName).join('、') }}</span>
                  <span v-if="cls.location">教室：{{ cls.location }}</span>
                </div>
              </div>

              <ArrowUpRight class="h-4 w-4 shrink-0 text-ink-3 opacity-60 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent group-hover:opacity-100" />
            </button>
          </div>

          <JEmpty
            v-else
            compact
            title="今日暂无排课"
            description="可以在排课中心快速安排新课次，或直接问 AI 小助手帮你排课"
          >
            <JButton size="sm" @click="router.push('/schedules')">去安排课程</JButton>
          </JEmpty>
        </div>
      </div>

      <!-- 右侧通高 Studio Inspector 实时待办侧舱（col-span-4） -->
      <aside ref="todoCardRef" class="rounded-[24px] border border-line-weak bg-card-warm/85 p-5 shadow-xs lg:col-span-4">
        <div class="mb-4 flex items-center justify-between">
          <div>
            <div class="font-mono text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase">
              01 · ACTION QUEUE
            </div>
            <h2 class="mt-0.5 font-serif text-[16px] font-bold text-ink">今日待办清单</h2>
          </div>
          <span class="h-2 w-2 rounded-full bg-emerald-500" />
        </div>

        <div class="space-y-2.5">
          <button
            v-for="item in actionQueue"
            :key="item.title"
            type="button"
            class="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line-weak bg-card p-3.5 text-left shadow-xs transition-all duration-150 hover:border-line hover:shadow-sm"
            @click="router.push(item.to)"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" :class="item.tone">
                <component :is="item.icon" class="h-4 w-4" />
              </span>
              <div class="min-w-0">
                <div class="truncate text-[13px] font-semibold text-ink">{{ item.title }}</div>
                <div class="mt-0.5 truncate text-[11px] text-ink-3">{{ item.desc }}</div>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <span class="num-tabular text-sm font-semibold text-ink">{{ item.count }}</span>
              <span class="text-[11px] text-ink-3">{{ item.unit }}</span>
              <ChevronRight class="h-3.5 w-3.5 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-ink" />
            </div>
          </button>
        </div>

        <div class="my-5 h-px bg-line-hair" />

        <div class="mb-3 font-mono text-[10px] font-semibold tracking-[0.16em] text-ink-3 uppercase">
          02 · LAUNCHPAD
        </div>
        <div class="space-y-2">
          <button
            v-for="act in quickActions"
            :key="act.title"
            type="button"
            class="btn-spring group flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-transparent bg-card/70 px-3.5 py-3 text-left transition-all duration-150 hover:border-line-weak hover:bg-card hover:shadow-xs"
            @click="router.push(act.to)"
          >
            <div class="flex min-w-0 items-center gap-3">
              <span class="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl" :class="act.color">
                <component :is="act.icon" class="h-4 w-4" />
              </span>
              <div class="min-w-0">
                <div class="truncate text-xs font-semibold text-ink">{{ act.title }}</div>
                <div class="mt-0.5 truncate text-[11px] text-ink-3">{{ act.sub }}</div>
              </div>
            </div>
            <ArrowUpRight class="h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" />
          </button>
        </div>
      </aside>
    </section>
  </div>
</template>
