<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { useQuery } from '@tanstack/vue-query'
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  BookOpen,
  Users,
  RotateCcw,
  RefreshCw,
  AlertTriangle,
  X
} from 'lucide-vue-next'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JTabs, { type TabItem } from '@/components/ui/JTabs.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JDatePicker from '@/components/ui/JDatePicker.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import { getCourseStatistics, type CourseStatDay } from '@/api/course'
import { getTeacherOptions } from '@/api/teacher'
import { useUserStore } from '@/stores/user'
import { toTeacherSelectOptions, genderAvatarTone, genderBadgeText, genderBadgeTone } from '@/utils/selectOptions'
import { toast } from '@/composables/useToast'

type RangePreset = 'thisMonth' | 'lastMonth' | 'midMonth' | 'last30' | 'custom'

interface CalendarCell {
  dateStr: string
  day: number
  inMonth: boolean
  inRange: boolean
  isToday: boolean
  isSelected: boolean
  lessonCount: number
  completedCount: number
  hours: number
  amount: number
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']
const WEEKDAY_CN = ['日', '一', '二', '三', '四', '五', '六']

const userStore = useUserStore()

const todayStr = dayjs().format('YYYY-MM-DD')
const fromDate = ref(dayjs().startOf('month').format('YYYY-MM-DD'))
const toDate = ref(dayjs().endOf('month').format('YYYY-MM-DD'))
const activePreset = ref<RangePreset>('thisMonth')
const teacherFilter = ref<number[]>([])

const selectedDate = ref<string | null>(null)
const activeMonthKey = ref(dayjs().format('YYYY-MM'))
const activeDetailTab = ref('lessons')
const studentListExpanded = ref(true)

const normalizedRange = computed(() => {
  const f = fromDate.value || dayjs().startOf('month').format('YYYY-MM-DD')
  const t = toDate.value || dayjs().endOf('month').format('YYYY-MM-DD')
  return f <= t ? { from: f, to: t } : { from: t, to: f }
})

const { data: teacherOpts } = useQuery({
  queryKey: ['options', 'teachers'],
  queryFn: () => getTeacherOptions(),
  enabled: computed(() => userStore.isAdmin),
  staleTime: 5 * 60_000
})

const teacherSelectOptions = computed(() => toTeacherSelectOptions(teacherOpts.value))

const normalizedTeacherIds = computed(() =>
  userStore.isAdmin
    ? teacherFilter.value.map(Number).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b)
    : []
)
const teacherIdsParam = computed(() =>
  normalizedTeacherIds.value.length ? normalizedTeacherIds.value.join(',') : undefined
)

const { data: stats, isLoading, isFetching, isError, error, refetch } = useQuery({
  queryKey: computed(() => [
    'course-statistics',
    normalizedRange.value.from,
    normalizedRange.value.to,
    userStore.isAdmin ? (teacherIdsParam.value ?? 'all') : 'self'
  ]),
  queryFn: () =>
    getCourseStatistics({
      from: normalizedRange.value.from,
      to: normalizedRange.value.to,
      teacherId: normalizedTeacherIds.value.length === 1 ? normalizedTeacherIds.value[0] : undefined,
      teacherIds: teacherIdsParam.value
    })
})

async function handleRefresh() {
  await refetch()
  toast.success('已刷新')
}

function applyPreset(preset: RangePreset) {
  activePreset.value = preset
  const now = dayjs()
  if (preset === 'thisMonth') {
    fromDate.value = now.startOf('month').format('YYYY-MM-DD')
    toDate.value = now.endOf('month').format('YYYY-MM-DD')
  } else if (preset === 'lastMonth') {
    const prev = now.subtract(1, 'month')
    fromDate.value = prev.startOf('month').format('YYYY-MM-DD')
    toDate.value = prev.endOf('month').format('YYYY-MM-DD')
  } else if (preset === 'midMonth') {
    const prev = now.subtract(1, 'month')
    fromDate.value = prev.date(15).format('YYYY-MM-DD')
    toDate.value = now.date(Math.min(15, now.daysInMonth())).format('YYYY-MM-DD')
  } else if (preset === 'last30') {
    fromDate.value = now.subtract(29, 'day').format('YYYY-MM-DD')
    toDate.value = now.format('YYYY-MM-DD')
  }
  selectedDate.value = null
}

function onCustomDateChange() {
  activePreset.value = 'custom'
  selectedDate.value = null
}

function resetAll() {
  teacherFilter.value = []
  applyPreset('thisMonth')
}

const hasNonDefaultFilter = computed(
  () => activePreset.value !== 'thisMonth' || teacherFilter.value.length > 0
)

// 覆盖日期区间内涉及的所有月份（支持跨月切换，如上月15日-本月15日）
const coveredMonths = computed(() => {
  const start = dayjs(normalizedRange.value.from).startOf('month')
  const end = dayjs(normalizedRange.value.to).startOf('month')
  const list: Array<{ key: string; label: string }> = []
  let cursor = start
  let guard = 0
  while ((cursor.isBefore(end) || cursor.isSame(end, 'month')) && guard < 12) {
    list.push({
      key: cursor.format('YYYY-MM'),
      label: cursor.format('YYYY年M月')
    })
    cursor = cursor.add(1, 'month')
    guard++
  }
  return list
})

watch(
  coveredMonths,
  (months) => {
    if (!months.length) return
    if (!months.some((m) => m.key === activeMonthKey.value)) {
      activeMonthKey.value = months[months.length - 1].key
    }
  },
  { immediate: true }
)

const activeMonthIndex = computed(() =>
  coveredMonths.value.findIndex((m) => m.key === activeMonthKey.value)
)

function shiftMonth(delta: number) {
  const idx = activeMonthIndex.value + delta
  if (idx >= 0 && idx < coveredMonths.value.length) {
    activeMonthKey.value = coveredMonths.value[idx].key
  }
}

const dayDataMap = computed(() => {
  const map = new Map<string, CourseStatDay>()
  for (const d of stats.value?.days ?? []) {
    map.set(d.date, d)
  }
  return map
})

// 构造当前展示月份的完整 7 列网格（周一为首日）
const calendarCells = computed<CalendarCell[]>(() => {
  const monthStart = dayjs(`${activeMonthKey.value}-01`)
  const daysInMonth = monthStart.daysInMonth()
  const firstDow = (monthStart.day() + 6) % 7 // 0=周一 .. 6=周日
  const rangeFrom = normalizedRange.value.from
  const rangeTo = normalizedRange.value.to
  const cells: CalendarCell[] = []

  for (let i = firstDow - 1; i >= 0; i--) {
    const d = monthStart.subtract(i + 1, 'day')
    const ds = d.format('YYYY-MM-DD')
    const info = dayDataMap.value.get(ds)
    cells.push({
      dateStr: ds,
      day: d.date(),
      inMonth: false,
      inRange: ds >= rangeFrom && ds <= rangeTo,
      isToday: ds === todayStr,
      isSelected: selectedDate.value === ds,
      lessonCount: info?.lessonCount ?? 0,
      completedCount: info?.completedCount ?? 0,
      hours: info?.hours ?? 0,
      amount: info?.amount ?? 0
    })
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const d = monthStart.date(day)
    const ds = d.format('YYYY-MM-DD')
    const info = dayDataMap.value.get(ds)
    cells.push({
      dateStr: ds,
      day,
      inMonth: true,
      inRange: ds >= rangeFrom && ds <= rangeTo,
      isToday: ds === todayStr,
      isSelected: selectedDate.value === ds,
      lessonCount: info?.lessonCount ?? 0,
      completedCount: info?.completedCount ?? 0,
      hours: info?.hours ?? 0,
      amount: info?.amount ?? 0
    })
  }

  const remainder = cells.length % 7
  if (remainder > 0) {
    const need = 7 - remainder
    const monthEnd = monthStart.date(daysInMonth)
    for (let i = 1; i <= need; i++) {
      const d = monthEnd.add(i, 'day')
      const ds = d.format('YYYY-MM-DD')
      const info = dayDataMap.value.get(ds)
      cells.push({
        dateStr: ds,
        day: d.date(),
        inMonth: false,
        inRange: ds >= rangeFrom && ds <= rangeTo,
        isToday: ds === todayStr,
        isSelected: selectedDate.value === ds,
        lessonCount: info?.lessonCount ?? 0,
        completedCount: info?.completedCount ?? 0,
        hours: info?.hours ?? 0,
        amount: info?.amount ?? 0
      })
    }
  }

  return cells
})

const currentMonthTeachingDays = computed(() =>
  calendarCells.value.filter((c) => c.inMonth && c.inRange && c.lessonCount > 0).length
)

function toggleSelectDay(cell: CalendarCell) {
  if (!cell.inRange) return
  if (selectedDate.value === cell.dateStr) {
    selectedDate.value = null
  } else {
    selectedDate.value = cell.dateStr
    activeDetailTab.value = 'lessons'
  }
}

// 右侧「授课明细」数据源：支持按选中日期筛选或展示全区间所有课次
const visibleDays = computed<CourseStatDay[]>(() => {
  const allDays = stats.value?.days ?? []
  if (selectedDate.value) {
    return allDays.filter((d) => d.date === selectedDate.value)
  }
  return [...allDays].sort((a, b) => (a.date < b.date ? 1 : -1))
})

const visibleLessonCount = computed(() =>
  visibleDays.value.reduce((acc, d) => acc + d.lessons.length, 0)
)

const detailTabItems = computed<TabItem[]>(() => [
  { value: 'lessons', label: '授课明细', badge: visibleLessonCount.value },
  { value: 'students', label: '学员课时', badge: stats.value?.students.length ?? 0 },
  { value: 'courses', label: '课程对账', badge: stats.value?.courses.length ?? 0 }
])

const maxCourseAmount = computed(() => {
  const list = stats.value?.courses ?? []
  return Math.max(...list.map((c) => c.amount), 1)
})

function formatMoney(v: number | undefined): string {
  const n = Number(v ?? 0)
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
}

function formatHours(v: number | undefined): string {
  const n = Number(v ?? 0)
  return Number.isInteger(n) ? `${n}` : n.toFixed(1)
}

function formatDayHeading(dateStr: string): string {
  const d = dayjs(dateStr)
  return `${d.format('M月D日')} 周${WEEKDAY_CN[d.day()]}`
}

function lessonStatusMeta(status: number): { label: string; tone: 'green' | 'yellow' | 'blue' | 'neutral' } {
  if (status === 3) return { label: '已结课', tone: 'green' }
  if (status === 2) return { label: '进行中', tone: 'yellow' }
  if (status === 1) return { label: '待上课', tone: 'blue' }
  return { label: '已取消', tone: 'neutral' }
}
</script>

<template>
  <div class="space-y-4">
    <!-- 顶部筛选栏：时间预设 + 自定义区间 + 管理员老师筛选 -->
    <JCard :spotlight="false" class="p-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex items-center gap-1 rounded-xl border border-line-weak bg-paper-elevated/80 p-1">
            <JButton
              :variant="activePreset === 'thisMonth' ? 'primary' : 'ghost'"
              size="xs"
              @click="applyPreset('thisMonth')"
            >
              本月
            </JButton>
            <JButton
              :variant="activePreset === 'lastMonth' ? 'primary' : 'ghost'"
              size="xs"
              @click="applyPreset('lastMonth')"
            >
              上月
            </JButton>
            <JButton
              :variant="activePreset === 'midMonth' ? 'primary' : 'ghost'"
              size="xs"
              @click="applyPreset('midMonth')"
            >
              15日–15日
            </JButton>
            <JButton
              :variant="activePreset === 'last30' ? 'primary' : 'ghost'"
              size="xs"
              @click="applyPreset('last30')"
            >
              近30天
            </JButton>
          </div>

          <div class="flex items-center gap-1.5">
            <div class="w-36">
              <JDatePicker
                v-model="fromDate"
                placeholder="开始日期"
                @change="onCustomDateChange"
              />
            </div>
            <span class="text-xs text-ink-3">至</span>
            <div class="w-36">
              <JDatePicker
                v-model="toDate"
                placeholder="结束日期"
                @change="onCustomDateChange"
              />
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div v-if="userStore.isAdmin" class="w-44">
            <JSelect
              v-model="teacherFilter"
              placeholder="全部授课老师"
              multiple
              clearable
              searchable
              :options="teacherSelectOptions"
            />
          </div>
          <JBadge v-else tone="neutral" dot>仅展示本人授课统计</JBadge>

          <JButton
            v-if="hasNonDefaultFilter"
            variant="ghost"
            size="xs"
            @click="resetAll"
          >
            <RotateCcw class="h-3.5 w-3.5" />
            重置
          </JButton>
          <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
            <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
            刷新
          </JButton>
        </div>
      </div>
    </JCard>

    <!-- 接口异常提示（例如后端补丁尚未重新编译/重启导致 404） -->
    <JCard v-if="isError" :spotlight="false" class="border-sk-red/30 bg-sk-red-face/50 p-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-start gap-2.5">
          <AlertTriangle class="mt-0.5 h-4 w-4 shrink-0 text-sk-red" />
          <div class="space-y-0.5 text-xs">
            <div class="font-semibold text-sk-red">课程统计数据加载失败</div>
            <div class="text-ink-2">
              {{ (error as Error)?.message || '请确认后端已更新 web-api 课程统计接口并重启服务（GET /api/courses/statistics）' }}
            </div>
          </div>
        </div>
        <JButton variant="soft" size="xs" @click="refetch()">重新加载</JButton>
      </div>
    </JCard>

    <!-- 4 格核心账本 KPI -->
    <div class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      <JCard :spotlight="false" class="p-4">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-xs font-medium text-ink-3">已结课酬</div>
            <div class="num-tabular mt-1.5 font-serif text-2xl font-extrabold tracking-tight text-ink">
              ¥{{ formatMoney(stats?.completedAmount) }}
            </div>
          </div>
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <Coins class="h-4.5 w-4.5" />
          </div>
        </div>
        <div class="mt-2.5 flex items-center justify-between border-t border-line-hair pt-2 text-[11px] text-ink-3">
          <span>待结预估</span>
          <span class="num-tabular font-semibold text-ink-2">¥{{ formatMoney(stats?.estimatedAmount) }}</span>
        </div>
      </JCard>

      <JCard :spotlight="false" class="p-4">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-xs font-medium text-ink-3">区间总课时</div>
            <div class="num-tabular mt-1.5 font-serif text-2xl font-extrabold tracking-tight text-ink">
              {{ formatHours(stats?.totalHours) }}
              <span class="font-sans text-xs font-medium text-ink-3">课时</span>
            </div>
          </div>
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sk-green-face text-sk-green">
            <Clock class="h-4.5 w-4.5" />
          </div>
        </div>
        <div class="mt-2.5 flex items-center justify-between border-t border-line-hair pt-2 text-[11px] text-ink-3">
          <span>已结 {{ formatHours(stats?.completedHours) }}h</span>
          <span>待上 {{ formatHours(stats?.upcomingHours) }}h</span>
        </div>
      </JCard>

      <JCard :spotlight="false" class="p-4">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-xs font-medium text-ink-3">授课天数 / 课次</div>
            <div class="num-tabular mt-1.5 font-serif text-2xl font-extrabold tracking-tight text-ink">
              {{ stats?.teachingDays ?? 0 }}
              <span class="font-sans text-xs font-medium text-ink-3">天</span>
              <span class="mx-1 text-base font-normal text-ink-3">·</span>
              {{ stats?.totalLessons ?? 0 }}
              <span class="font-sans text-xs font-medium text-ink-3">节</span>
            </div>
          </div>
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sk-yellow-face text-sk-yellow">
            <CalendarDays class="h-4.5 w-4.5" />
          </div>
        </div>
        <div class="mt-2.5 flex items-center justify-between border-t border-line-hair pt-2 text-[11px] text-ink-3">
          <span>已结 {{ stats?.completedLessons ?? 0 }} 节 · 待上 {{ stats?.upcomingLessons ?? 0 }} 节</span>
          <span v-if="(stats?.cancelledLessons ?? 0) > 0">取消 {{ stats?.cancelledLessons }}</span>
        </div>
      </JCard>

      <JCard :spotlight="false" class="p-4">
        <div class="flex items-start justify-between gap-2">
          <div>
            <div class="text-xs font-medium text-ink-3">出勤率 / 均价</div>
            <div class="num-tabular mt-1.5 font-serif text-2xl font-extrabold tracking-tight text-ink">
              {{ stats?.attendanceRate ?? 100 }}%
              <span class="ml-1.5 font-sans text-xs font-semibold text-ink-2">
                ¥{{ formatMoney(stats?.avgUnitPrice) }}/h
              </span>
            </div>
          </div>
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper-elevated text-ink-2">
            <Users class="h-4.5 w-4.5" />
          </div>
        </div>
        <div class="mt-2.5 flex items-center justify-between border-t border-line-hair pt-2 text-[11px]">
          <span class="text-ink-3">课时余额预警</span>
          <JBadge v-if="(stats?.lowHoursStudentCount ?? 0) > 0" tone="red">
            {{ stats?.lowHoursStudentCount }} 名学员 ≤ 3h
          </JBadge>
          <span v-else class="font-medium text-sk-green">全部充足</span>
        </div>
      </JCard>
    </div>

    <!-- 主工作区：左侧日历 + 右侧三标签明细 -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <!-- 左侧：月度/跨月授课日历 -->
      <JCard :spotlight="false" class="p-4 lg:col-span-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h3 class="font-serif text-base font-bold text-ink">
              {{ coveredMonths[activeMonthIndex]?.label || dayjs(activeMonthKey + '-01').format('YYYY年M月') }}
            </h3>
            <JBadge tone="green">
              上了 {{ currentMonthTeachingDays }} 天课
            </JBadge>
          </div>

          <div v-if="coveredMonths.length > 1" class="flex items-center gap-1">
            <JButton
              variant="ghost"
              size="xs"
              :disabled="activeMonthIndex <= 0"
              @click="shiftMonth(-1)"
            >
              <ChevronLeft class="h-3.5 w-3.5" />
            </JButton>
            <div class="flex items-center gap-1">
              <button
                v-for="m in coveredMonths"
                :key="m.key"
                type="button"
                class="cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors"
                :class="activeMonthKey === m.key
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-3 hover:bg-paper-elevated hover:text-ink'"
                @click="activeMonthKey = m.key"
              >
                {{ dayjs(m.key + '-01').format('M月') }}
              </button>
            </div>
            <JButton
              variant="ghost"
              size="xs"
              :disabled="activeMonthIndex >= coveredMonths.length - 1"
              @click="shiftMonth(1)"
            >
              <ChevronRight class="h-3.5 w-3.5" />
            </JButton>
          </div>
        </div>

        <div class="mt-2 flex items-center justify-between text-[11px] text-ink-3">
          <span>统计区间：{{ normalizedRange.from }} 至 {{ normalizedRange.to }}</span>
          <span v-if="isFetching" class="text-accent">刷新中...</span>
        </div>

        <!-- 星期头 -->
        <div class="mt-3 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-ink-3">
          <div v-for="w in WEEKDAYS" :key="w" class="py-1">周{{ w }}</div>
        </div>

        <!-- 日历格子 -->
        <div class="mt-1 grid grid-cols-7 gap-1">
          <button
            v-for="cell in calendarCells"
            :key="cell.dateStr"
            type="button"
            :disabled="!cell.inRange"
            class="group relative flex min-h-[54px] flex-col items-center justify-between rounded-xl border p-1.5 text-center transition-colors"
            :class="[
              !cell.inRange
                ? 'cursor-default border-transparent bg-transparent opacity-30'
                : cell.isSelected
                  ? 'cursor-pointer border-accent bg-accent-soft text-accent ring-1 ring-accent/35'
                  : cell.lessonCount > 0
                    ? 'cursor-pointer border-line-hair bg-card-warm hover:border-accent/50'
                    : 'cursor-pointer border-transparent bg-paper-elevated/45 hover:border-line-weak',
              !cell.inMonth && cell.inRange ? 'opacity-65' : ''
            ]"
            @click="toggleSelectDay(cell)"
          >
            <div class="flex w-full items-center justify-between">
              <span
                class="num-tabular text-xs font-semibold"
                :class="cell.isSelected ? 'text-accent' : cell.isToday ? 'text-accent font-bold' : 'text-ink'"
              >
                {{ cell.day }}
              </span>
              <span
                v-if="cell.isToday"
                class="h-1.5 w-1.5 rounded-full bg-accent"
              />
            </div>

            <div v-if="cell.inRange && cell.lessonCount > 0" class="w-full">
              <span
                class="num-tabular block truncate rounded-md px-1 py-0.5 text-[10px] font-semibold"
                :class="cell.isSelected
                  ? 'bg-accent/15 text-accent'
                  : cell.completedCount === cell.lessonCount
                    ? 'bg-sk-green-face text-sk-green'
                    : 'bg-sk-yellow-face text-sk-yellow'"
              >
                {{ cell.lessonCount }}节
              </span>
            </div>
            <div v-else class="h-[18px]" />
          </button>
        </div>

        <!-- 图例与日期筛选提示 -->
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-hair pt-3 text-[11px] text-ink-3">
          <div class="flex items-center gap-3">
            <span class="inline-flex items-center gap-1">
              <span class="h-2 w-2 rounded-full bg-sk-green" /> 全结课
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="h-2 w-2 rounded-full bg-sk-yellow" /> 含待上
            </span>
            <span class="inline-flex items-center gap-1">
              <span class="h-2 w-2 rounded-full bg-accent" /> 已选中
            </span>
          </div>
          <JButton
            v-if="selectedDate"
            variant="ghost"
            size="xs"
            @click="selectedDate = null"
          >
            <X class="h-3 w-3" />
            清除日期筛选
          </JButton>
        </div>
      </JCard>

      <!-- 右侧：授课明细 / 学员课时 / 课程对账 -->
      <JCard :spotlight="false" class="flex flex-col p-4 lg:col-span-7">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line-hair pb-3">
          <JTabs v-model="activeDetailTab" :items="detailTabItems" />

          <div v-if="selectedDate && activeDetailTab === 'lessons'" class="flex items-center gap-1.5">
            <JBadge tone="accent">
              {{ formatDayHeading(selectedDate) }}
            </JBadge>
            <JButton variant="ghost" size="xs" @click="selectedDate = null">
              看全区间
            </JButton>
          </div>
        </div>

        <div v-if="isLoading" class="space-y-2.5 py-6">
          <div v-for="n in 4" :key="n" class="h-14 animate-pulse rounded-xl bg-paper-elevated" />
        </div>

        <!-- Tab 1：授课明细 -->
        <div v-else-if="activeDetailTab === 'lessons'" class="mt-3 max-h-[540px] space-y-4 overflow-y-auto pr-1">
          <JEmpty
            v-if="!visibleDays.length"
            compact
            :title="selectedDate ? `${selectedDate} 暂无排课记录` : '当前区间暂无排课记录'"
            description="尝试切换日期区间或点击日历上有课次标记的日期查看明细"
          />

          <div v-for="day in visibleDays" :key="day.date" class="space-y-2">
            <div class="flex items-center justify-between rounded-lg bg-paper-elevated/75 px-3 py-1.5 text-xs">
              <span class="font-semibold text-ink">{{ formatDayHeading(day.date) }}</span>
              <span class="num-tabular text-ink-2">
                {{ day.lessonCount }} 节 · {{ formatHours(day.hours) }} 课时 · ¥{{ formatMoney(day.amount) }}
              </span>
            </div>

            <div class="space-y-2">
              <div
                v-for="lesson in day.lessons"
                :key="lesson.scheduleId"
                class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-hair bg-card p-3 transition-colors hover:border-line-weak"
              >
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="num-tabular rounded-md bg-paper-elevated px-2 py-0.5 text-xs font-semibold text-ink-2">
                      {{ lesson.startTime }}–{{ lesson.endTime }}
                    </span>
                    <span class="truncate font-semibold text-ink">{{ lesson.courseName }}</span>
                    <JBadge :tone="lessonStatusMeta(lesson.status).tone" dot>
                      {{ lessonStatusMeta(lesson.status).label }}
                    </JBadge>
                  </div>
                  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
                    <span v-if="userStore.isAdmin && lesson.teacherName">
                      授课：{{ lesson.teacherName }}
                    </span>
                    <span v-if="lesson.studentNames.length">
                      学员：{{ lesson.studentNames.join('、') }}
                    </span>
                    <span v-else>未绑定学员</span>
                  </div>
                </div>

                <div class="text-right">
                  <div class="num-tabular text-sm font-bold text-ink">¥{{ formatMoney(lesson.amount) }}</div>
                  <div class="num-tabular text-[11px] text-ink-3">
                    {{ formatHours(lesson.hours) }}h × ¥{{ formatMoney(lesson.unitPrice) }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Tab 2：学员课时（含可折叠总计栏） -->
        <div v-else-if="activeDetailTab === 'students'" class="mt-3 max-h-[540px] space-y-3 overflow-y-auto pr-1">
          <!-- 范围内总课时可折叠总计条 -->
          <button
            type="button"
            class="flex w-full cursor-pointer items-center justify-between rounded-xl border border-line-hair bg-card-warm px-4 py-3 text-left transition-colors hover:border-accent/40"
            @click="studentListExpanded = !studentListExpanded"
          >
            <div class="space-y-0.5">
              <div class="text-xs font-semibold text-ink-2">
                范围内课时总统计（{{ stats?.students.length ?? 0 }} 位学员）
              </div>
              <div class="num-tabular text-sm font-bold text-ink">
                总计 {{ formatHours(stats?.totalHours) }} 课时 · 已结 ¥{{ formatMoney(stats?.completedAmount) }}
                <span class="ml-1.5 text-xs font-normal text-ink-3">
                  待结 ¥{{ formatMoney(stats?.estimatedAmount) }}
                </span>
              </div>
            </div>
            <span class="inline-flex items-center gap-1 rounded-full bg-card px-2.5 py-1 text-xs font-medium text-ink-2">
              {{ studentListExpanded ? '收起明细' : '展开明细' }}
              <ChevronDown
                class="h-3.5 w-3.5 transition-transform duration-200"
                :class="studentListExpanded ? 'rotate-180' : ''"
              />
            </span>
          </button>

          <JEmpty
            v-if="!(stats?.students.length)"
            compact
            title="当前区间暂无学员上课记录"
            description="请先在日历区间内安排课程并完成考勤"
          />

          <div v-else-if="studentListExpanded" class="space-y-2">
            <div
              v-for="stu in stats?.students"
              :key="stu.studentId"
              class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-hair bg-card p-3"
            >
              <div class="flex min-w-0 flex-1 items-center gap-3">
                <JAvatarCard
                  :name="stu.realName"
                  :avatar-url="stu.avatarUrl"
                  size="sm"
                  :tone="genderAvatarTone(stu.gender, 'male')"
                  fallback="学"
                  :subtitle="stu.studentNo ? `学号：${stu.studentNo}` : '在读学员'"
                  :badge="genderBadgeText(stu.gender)"
                  :badge-tone="genderBadgeTone(stu.gender)"
                  :meta="[
                    { label: '年级', value: stu.grade },
                    { label: '学校', value: stu.schoolName },
                    { label: '电话', value: stu.mobile },
                    { label: '剩余课时', value: `${formatHours(stu.remainingHours)} 课时` }
                  ]"
                  :footer-title="stu.courseNames.join(' · ') || '暂无课程'"
                  :footer-sub="`区间上课 ${stu.lessonCount} 节 · 消耗 ${formatHours(stu.hours)} 课时`"
                />
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="truncate font-semibold text-ink">{{ stu.realName }}</span>
                    <JBadge v-if="stu.lowHours" tone="red">
                      <AlertTriangle class="mr-0.5 h-3 w-3" />
                      余 {{ formatHours(stu.remainingHours) }}h
                    </JBadge>
                    <JBadge v-else tone="neutral">
                      余 {{ formatHours(stu.remainingHours) }}h
                    </JBadge>
                  </div>
                  <div class="mt-0.5 truncate text-xs text-ink-3">
                    {{ stu.courseNames.join(' · ') || '—' }}
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-4 text-right">
                <div>
                  <div class="num-tabular text-xs font-semibold text-ink">
                    {{ formatHours(stu.hours) }} 课时
                  </div>
                  <div class="num-tabular text-[11px] text-ink-3">
                    {{ stu.completedCount }}/{{ stu.lessonCount }} 节已结
                  </div>
                </div>
                <div class="min-w-[84px]">
                  <div class="num-tabular text-sm font-bold text-ink">
                    ¥{{ formatMoney(stu.amount) }}
                  </div>
                  <div v-if="stu.estimatedAmount > 0" class="num-tabular text-[11px] text-ink-3">
                    待结 ¥{{ formatMoney(stu.estimatedAmount) }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Tab 3：课程对账 -->
        <div v-else class="mt-3 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
          <JEmpty
            v-if="!(stats?.courses.length)"
            compact
            title="当前区间暂无课程对账数据"
            description="完成排课与结课后，将按课程汇总课次、课时与营收占比"
          />

          <div
            v-for="crs in stats?.courses"
            :key="crs.courseId"
            class="space-y-2 rounded-xl border border-line-hair bg-card p-3.5"
          >
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <BookOpen class="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span class="truncate font-semibold text-ink">{{ crs.courseName }}</span>
                  <JBadge v-if="userStore.isAdmin && crs.teacherName" tone="neutral">
                    {{ crs.teacherName }}
                  </JBadge>
                </div>
                <div class="num-tabular mt-1 text-xs text-ink-3">
                  单价 ¥{{ formatMoney(crs.unitPrice) }}/h · {{ crs.studentCount }} 位学员 · {{ crs.lessonCount }} 节 · {{ formatHours(crs.hours) }} 课时
                </div>
              </div>

              <div class="text-right">
                <div class="num-tabular text-sm font-bold text-ink">
                  ¥{{ formatMoney(crs.amount) }}
                </div>
                <div class="text-[11px] text-ink-3">已结金额</div>
              </div>
            </div>

            <div class="h-1.5 w-full overflow-hidden rounded-full bg-paper-elevated">
              <div
                class="h-full rounded-full bg-accent transition-all duration-300"
                :style="{ width: `${Math.max(4, Math.round((crs.amount / maxCourseAmount) * 100))}%` }"
              />
            </div>
          </div>
        </div>
      </JCard>
    </div>
  </div>
</template>
