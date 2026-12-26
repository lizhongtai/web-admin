<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import QrcodeVue from 'qrcode.vue'
import dayjs from 'dayjs'
import {
  QrCode,
  CheckCircle2,
  Clock,
  Download,
  Ban,
  LogOut,
  RefreshCw,
  MapPin,
  Users,
  CheckCheck,
  CalendarDays
} from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JDatePicker from '@/components/ui/JDatePicker.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JDialog from '@/components/ui/JDialog.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import SignInTimeDialog from '@/components/attendance/SignInTimeDialog.vue'
import { launchConfetti } from '@/utils/confetti'
import { getSchedules } from '@/api/schedule'
import {
  getScheduleAttendance,
  signIn,
  signOut,
  updateAttendance,
  createQrCode,
  disableQrCode
} from '@/api/attendance'
import { requestAttendanceExport, getExportTasks, type ExportTaskItem } from '@/api/export'
import { today, formatTimeRange, formatDateTimeShort, toUtcIso } from '@/utils/date'
import { getAttendanceStatus, getScheduleStatus, getSignInType } from '@/constants/dicts'
import { toast } from '@/composables/useToast'
import type { AttendanceItem, ScheduleItem } from '@/types/api'

const queryClient = useQueryClient()
const selectedDate = ref(today())
const activeScheduleId = ref<number | null>(null)
const statusFilter = ref<'all' | 'pending' | 'present' | 'abnormal'>('all')
const batchSigning = ref(false)
const updatingStudentId = ref<number | null>(null)

const {
  data: daySchedulesRes,
  isLoading: loadingSchedules,
  isFetching: fetchingSchedules,
  refetch: refetchSchedules
} = useQuery({
  queryKey: ['schedules', 'attendance-day', selectedDate],
  queryFn: () => {
    const startUtc = toUtcIso(`${selectedDate.value} 00:00:00`)
    const nextDay = dayjs(selectedDate.value).add(1, 'day').format('YYYY-MM-DD')
    const endUtc = toUtcIso(`${nextDay} 00:00:00`)
    return getSchedules({ from: startUtc, to: endUtc, page: 1, pageSize: 50 })
  }
})

const daySchedules = computed<ScheduleItem[]>(() => daySchedulesRes.value?.items ?? [])

watch(
  daySchedules,
  (list) => {
    if (!list.length) {
      activeScheduleId.value = null
    } else if (!activeScheduleId.value || !list.some((s) => s.id === activeScheduleId.value)) {
      // 优先选中正在上课或待上课的第一节
      const preferred = list.find((s) => s.status === 2) ?? list.find((s) => s.status === 1) ?? list[0]
      activeScheduleId.value = preferred.id
    }
  },
  { immediate: true }
)

watch(activeScheduleId, () => {
  statusFilter.value = 'all'
})

const activeSchedule = computed(() => daySchedules.value.find((s) => s.id === activeScheduleId.value) ?? null)

const {
  data: attendanceList,
  isLoading: loadingAttendance,
  isFetching: fetchingAttendance,
  refetch
} = useQuery<AttendanceItem[]>({
  queryKey: ['attendance', 'schedule', activeScheduleId],
  enabled: computed(() => activeScheduleId.value !== null),
  queryFn: () => getScheduleAttendance(activeScheduleId.value!)
})

const isFetching = computed(() => fetchingSchedules.value || fetchingAttendance.value)

async function handleRefresh() {
  const tasks: Promise<unknown>[] = [refetchSchedules()]
  if (activeScheduleId.value !== null) {
    tasks.push(refetch())
  }
  await Promise.all(tasks)
  toast.success('已刷新')
}

// 点名统计指标
const stats = computed(() => {
  const list = attendanceList.value ?? []
  const total = list.length
  const present = list.filter((x) => x.status === 1).length
  const late = list.filter((x) => x.status === 2).length
  const leave = list.filter((x) => x.status === 3).length
  const absent = list.filter((x) => x.status === 4).length
  const pending = list.filter((x) => !x.status || x.status === 0).length
  const checked = present + late
  const rate = total > 0 ? Math.round((checked / total) * 100) : 0
  return { total, present, late, leave, absent, pending, abnormal: late + leave + absent, checked, rate }
})

const filteredAttendance = computed(() => {
  const list = attendanceList.value ?? []
  if (statusFilter.value === 'pending') return list.filter((x) => !x.status || x.status === 0)
  if (statusFilter.value === 'present') return list.filter((x) => x.status === 1)
  if (statusFilter.value === 'abnormal') return list.filter((x) => x.status === 2 || x.status === 3 || x.status === 4)
  return list
})

const STATUS_OPTIONS = [
  { value: 1, label: '到课', activeClass: 'bg-sk-green text-white shadow-xs' },
  { value: 2, label: '迟到', activeClass: 'bg-sk-yellow text-ink shadow-xs' },
  { value: 3, label: '请假', activeClass: 'bg-sk-blue text-white shadow-xs' },
  { value: 4, label: '缺勤', activeClass: 'bg-sk-red text-white shadow-xs' }
] as const

function avatarToneClass(status: number) {
  switch (status) {
    case 1:
      return 'bg-sk-green-face text-sk-green border-sk-green/30'
    case 2:
      return 'bg-sk-yellow-face text-ink border-sk-yellow/40'
    case 3:
      return 'bg-sk-blue-face text-sk-blue border-sk-blue/30'
    case 4:
      return 'bg-sk-red-face text-sk-red border-sk-red/30'
    default:
      return 'bg-paper-elevated text-ink-2 border-line-weak'
  }
}

function invalidateAttendanceRelated() {
  queryClient.invalidateQueries({ queryKey: ['schedules'] })
  queryClient.invalidateQueries({ queryKey: ['attendance'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
  queryClient.invalidateQueries({ queryKey: ['students'] })
}

// 签到时间确认弹窗状态
const signDialogOpen = ref(false)
const signDialogMode = ref<'single' | 'batch'>('single')
const signDialogItem = ref<AttendanceItem | null>(null)
const signDialogStatus = ref(1)
const signDialogEvent = ref<{ x: number; y: number } | undefined>(undefined)
const signDialogSubmitting = ref(false)

const signDialogStudentName = computed(() => {
  if (signDialogMode.value === 'batch') {
    const count = (attendanceList.value ?? []).filter((x) => !x.status || x.status === 0).length
    return `${count} 名未签到学员`
  }
  return signDialogItem.value?.studentName || '学员'
})

async function markStatus(item: AttendanceItem, status: number, e?: MouseEvent) {
  if (item.status === status && item.id) return
  if (status === 1 || status === 2) {
    signDialogMode.value = 'single'
    signDialogItem.value = item
    signDialogStatus.value = status
    signDialogEvent.value = e ? { x: e.clientX, y: e.clientY } : undefined
    signDialogOpen.value = true
    return
  }
  updatingStudentId.value = item.studentId
  try {
    if (item.id) {
      await updateAttendance(item.id, { status })
    } else if (activeScheduleId.value) {
      await signIn({ scheduleId: activeScheduleId.value, studentId: item.studentId, status })
    }
    toast.success(`${item.studentName} 状态已更新`)
    refetch()
    invalidateAttendanceRelated()
  } finally {
    updatingStudentId.value = null
  }
}

async function handleBatchMarkPresent() {
  if (!activeScheduleId.value || batchSigning.value) return
  const targets = (attendanceList.value ?? []).filter((x) => !x.status || x.status === 0)
  if (!targets.length) return
  signDialogMode.value = 'batch'
  signDialogItem.value = null
  signDialogStatus.value = 1
  signDialogEvent.value = undefined
  signDialogOpen.value = true
}

async function handleConfirmSignDialog(payload: { signInTime: string; displayTime: string; isCustom: boolean }) {
  if (!activeScheduleId.value || signDialogSubmitting.value) return
  const scheduleId = activeScheduleId.value
  signDialogSubmitting.value = true

  if (signDialogMode.value === 'batch') {
    const targets = (attendanceList.value ?? []).filter((x) => !x.status || x.status === 0)
    if (!targets.length) {
      signDialogSubmitting.value = false
      signDialogOpen.value = false
      return
    }
    batchSigning.value = true
    let succeededCount = 0
    try {
      for (const item of targets) {
        if (item.id) {
          await updateAttendance(item.id, { status: 1, signInTime: payload.signInTime })
        } else {
          await signIn({ scheduleId, studentId: item.studentId, status: 1, signInTime: payload.signInTime })
        }
        succeededCount += 1
      }
      signDialogOpen.value = false
      toast.success(`已为 ${targets.length} 名未签到学员一键签到（${payload.displayTime}）`)
      launchConfetti()
    } catch {
      if (succeededCount > 0) {
        toast.warning(`已成功标记 ${succeededCount}/${targets.length} 名学员到课，其余失败，请重试`)
      }
    } finally {
      if (succeededCount > 0) {
        refetch()
        invalidateAttendanceRelated()
      }
      batchSigning.value = false
      signDialogSubmitting.value = false
    }
    return
  }

  const item = signDialogItem.value
  if (!item) {
    signDialogSubmitting.value = false
    signDialogOpen.value = false
    return
  }
  const status = signDialogStatus.value
  updatingStudentId.value = item.studentId
  try {
    if (item.id) {
      await updateAttendance(item.id, { status, signInTime: payload.signInTime })
    } else {
      await signIn({ scheduleId, studentId: item.studentId, status, signInTime: payload.signInTime })
    }
    signDialogOpen.value = false
    toast.success(
      status === 1
        ? `${item.studentName} 已到课签到（${payload.displayTime}）`
        : `${item.studentName} 已记录迟到（${payload.displayTime}）`
    )
    if (status === 1) {
      launchConfetti(signDialogEvent.value)
    }
    refetch()
    invalidateAttendanceRelated()
  } finally {
    updatingStudentId.value = null
    signDialogSubmitting.value = false
  }
}

async function handleSignOut(item: AttendanceItem) {
  if (!activeScheduleId.value) return
  updatingStudentId.value = item.studentId
  try {
    await signOut({ scheduleId: activeScheduleId.value, studentId: item.studentId })
    toast.success(`${item.studentName} 已签退`)
    refetch()
    invalidateAttendanceRelated()
  } finally {
    updatingStudentId.value = null
  }
}

// 当前选中课次的二维码签到弹窗
const qrOpen = ref(false)
const qrLoading = ref(false)
const qrDisabling = ref(false)
const qrId = ref<number | null>(null)
const qrToken = ref('')

async function openQr() {
  if (!activeSchedule.value) return
  if (activeSchedule.value.status !== 2) {
    toast.warning(
      activeSchedule.value.status === 1
        ? '请先开始上课后再生成签到二维码'
        : '仅进行中的课次可生成签到二维码'
    )
    return
  }
  qrLoading.value = true
  try {
    const res = await createQrCode({ scheduleId: activeSchedule.value.id, expireSeconds: 600 })
    qrId.value = res.id
    qrToken.value = res.token || String(res.id)
    qrOpen.value = true
  } finally {
    qrLoading.value = false
  }
}

async function handleDisableQr() {
  if (!qrId.value) return
  qrDisabling.value = true
  try {
    await disableQrCode(qrId.value)
    toast.success('签到二维码已作废')
    qrOpen.value = false
  } finally {
    qrDisabling.value = false
  }
}

// 考勤导出与任务查看
const exportOpen = ref(false)
const exporting = ref(false)
const { data: exportTasksRes, refetch: refetchExportTasks } = useQuery({
  queryKey: ['export', 'tasks'],
  enabled: exportOpen,
  queryFn: () => getExportTasks({ page: 1, pageSize: 20 })
})

async function handleExportAttendance() {
  exporting.value = true
  try {
    const startUtc = toUtcIso(`${selectedDate.value} 00:00:00`)
    const nextDay = dayjs(selectedDate.value).add(1, 'day').format('YYYY-MM-DD')
    const endUtc = toUtcIso(`${nextDay} 00:00:00`)
    await requestAttendanceExport({ from: startUtc, to: endUtc })
    toast.success('考勤导出任务已提交，稍后可刷新下载')
    exportOpen.value = true
    window.setTimeout(() => refetchExportTasks(), 1000)
  } finally {
    exporting.value = false
  }
}

function exportStatusText(t: ExportTaskItem): { label: string; tone: 'green' | 'red' | 'blue' | 'neutral' } {
  if (t.status === 2) return { label: '已完成', tone: 'green' }
  if (t.status === 3) return { label: '失败', tone: 'red' }
  if (t.status === 1) return { label: '处理中', tone: 'blue' }
  return { label: '排队中', tone: 'neutral' }
}

function scheduleProgressPercent(s: ScheduleItem): number {
  if (!s.studentCount) return 0
  return Math.min(100, Math.round(((s.signedCount ?? 0) / s.studentCount) * 100))
}
</script>

<template>
  <div class="space-y-5">
    <!-- 顶部仅保留页面级操作：日期切换与当日导出，不再放容易混淆课次的签到码按钮 -->
    <JPageHeader title="签到点名簿" subtitle="左侧切换当日课次，右侧直接进行点名、一键全员到课与生成该节课签到二维码">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <div class="w-40">
          <JDatePicker v-model="selectedDate" />
        </div>
        <JButton
          v-if="selectedDate !== today()"
          variant="ghost"
          size="sm"
          @click="selectedDate = today()"
        >
          <CalendarDays class="h-3.5 w-3.5" /> 回到今天
        </JButton>
        <JButton variant="secondary" size="sm" :loading="exporting" @click="handleExportAttendance">
          <Download class="h-3.5 w-3.5" />
          导出当日考勤
        </JButton>
      </template>
    </JPageHeader>

    <!-- 左右独立高度布局：items-start 避免右侧被左侧高度强行拉伸或压扁 -->
    <div class="stagger-2 grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <!-- 左侧：当日课次列表（独立滚动 + sticky 跟随） -->
      <JCard class="lg:sticky lg:top-5 lg:col-span-4">
        <div class="mb-3 flex items-center justify-between border-b border-dashed border-line-weak pb-2.5">
          <span class="text-xs font-bold text-ink">
            {{ selectedDate }} 课次
          </span>
          <span class="num-tabular rounded-full bg-paper-elevated px-2 py-0.5 text-[11px] font-semibold text-ink-2">
            共 {{ daySchedules.length }} 节
          </span>
        </div>

        <div v-if="loadingSchedules" class="space-y-2.5">
          <div v-for="n in 3" :key="n" class="h-20 animate-pulse rounded-xl bg-paper-elevated" />
        </div>

        <div
          v-else-if="daySchedules.length"
          class="max-h-[calc(100vh-230px)] space-y-2.5 overflow-y-auto pr-0.5"
        >
          <button
            v-for="s in daySchedules"
            :key="s.id"
            type="button"
            class="btn-spring relative w-full cursor-pointer overflow-hidden rounded-xl border p-3.5 text-left transition-all"
            :class="
              activeScheduleId === s.id
                ? 'border-accent bg-accent-soft/75 shadow-sm'
                : 'border-line-weak bg-paper/55 hover:border-line hover:bg-card'
            "
            @click="activeScheduleId = s.id"
          >
            <!-- 选中态左侧强调条 -->
            <span
              v-if="activeScheduleId === s.id"
              class="absolute top-2.5 bottom-2.5 left-0 w-1 rounded-r-full bg-accent"
            />
            <div class="flex items-start justify-between gap-2 pl-1">
              <div class="min-w-0 flex-1">
                <div class="truncate text-sm font-bold text-ink">{{ s.courseName }}</div>
                <div class="mt-0.5 truncate text-[11px] text-ink-3">
                  {{ s.teacherName }}<template v-if="s.location"> · {{ s.location }}</template>
                </div>
              </div>
              <JBadge :tone="getScheduleStatus(s.status).tone" dot class="shrink-0">
                {{ getScheduleStatus(s.status).label }}
              </JBadge>
            </div>

            <div class="mt-2.5 flex items-center justify-between pl-1 text-xs text-ink-2">
              <span class="num-tabular flex items-center gap-1">
                <Clock class="h-3.5 w-3.5 text-accent" />
                {{ formatTimeRange(s.startTime, s.endTime) }}
              </span>
              <span class="num-tabular text-[11px] font-semibold text-ink-2">
                已签 {{ s.signedCount ?? 0 }}/{{ s.studentCount ?? 0 }}
              </span>
            </div>

            <!-- 迷你签到进度条 -->
            <div class="mt-2 ml-1 h-1.5 w-full overflow-hidden rounded-full bg-paper-elevated">
              <div
                class="h-full rounded-full transition-all duration-300"
                :class="scheduleProgressPercent(s) === 100 ? 'bg-sk-green' : 'bg-sk-blue'"
                :style="{ width: `${scheduleProgressPercent(s)}%` }"
              />
            </div>
          </button>
        </div>

        <JEmpty v-else compact title="当日无排课" description="切换上方日期查看其他排课" />
      </JCard>

      <!-- 右侧：独立高度的选中课次点名工作台 -->
      <JCard tape class="flex min-h-[540px] flex-col lg:col-span-8">
        <template v-if="activeSchedule">
          <!-- 课次 Hero 头部 + 明确归属当前课次的操作按钮 -->
          <div class="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-line-weak pb-4">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="font-serif text-xl font-bold text-ink">
                  {{ activeSchedule.courseName }}
                </h2>
                <JBadge :tone="getScheduleStatus(activeSchedule.status).tone" dot>
                  {{ getScheduleStatus(activeSchedule.status).label }}
                </JBadge>
              </div>
              <div class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
                <span class="inline-flex items-center gap-1">
                  <Users class="h-3.5 w-3.5 text-ink-3" /> {{ activeSchedule.teacherName }}
                </span>
                <span class="num-tabular inline-flex items-center gap-1">
                  <Clock class="h-3.5 w-3.5 text-ink-3" />
                  {{ formatTimeRange(activeSchedule.startTime, activeSchedule.endTime) }}
                </span>
                <span v-if="activeSchedule.location" class="inline-flex items-center gap-1">
                  <MapPin class="h-3.5 w-3.5 text-ink-3" /> {{ activeSchedule.location }}
                </span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <JButton
                v-if="stats.pending > 0 && activeSchedule.status !== 4"
                size="sm"
                variant="secondary"
                :loading="batchSigning"
                @click="handleBatchMarkPresent"
              >
                <CheckCheck class="h-4 w-4 text-sk-green" />
                一键全员到课
              </JButton>
              <JButton
                v-if="activeSchedule.status !== 4"
                size="sm"
                :disabled="activeSchedule.status !== 2"
                :title="activeSchedule.status === 2 ? '生成本节动态签到二维码（学生/家长均可扫码）' : (activeSchedule.status === 1 ? '请先开始上课后再生成签到二维码' : '仅进行中的课次可生成签到二维码')"
                :loading="qrLoading"
                @click="openQr"
              >
                <QrCode class="h-4 w-4" />
                {{ activeSchedule.status === 2 ? '本节签到二维码' : (activeSchedule.status === 1 ? '开课后可生码' : '本节签到二维码') }}
              </JButton>
            </div>
          </div>

          <!-- 实时考勤数据带 + 进度条 -->
          <div class="mt-4 rounded-2xl border border-line-weak bg-paper/65 p-3.5">
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div class="rounded-xl bg-card px-3 py-2 shadow-2xs">
                <div class="text-[11px] text-ink-3">应到人数</div>
                <div class="num-tabular mt-0.5 text-lg font-bold text-ink">{{ stats.total }}</div>
              </div>
              <div class="rounded-xl bg-card px-3 py-2 shadow-2xs">
                <div class="text-[11px] text-ink-3">已到课</div>
                <div class="num-tabular mt-0.5 text-lg font-bold text-sk-green">{{ stats.present }}</div>
              </div>
              <div class="rounded-xl bg-card px-3 py-2 shadow-2xs">
                <div class="text-[11px] text-ink-3">未签到</div>
                <div class="num-tabular mt-0.5 text-lg font-bold text-ink-2">{{ stats.pending }}</div>
              </div>
              <div class="rounded-xl bg-card px-3 py-2 shadow-2xs">
                <div class="text-[11px] text-ink-3">迟到 / 请假 / 缺勤</div>
                <div class="num-tabular mt-0.5 text-lg font-bold" :class="stats.abnormal > 0 ? 'text-sk-red' : 'text-ink-3'">
                  {{ stats.late }} / {{ stats.leave }} / {{ stats.absent }}
                </div>
              </div>
            </div>

            <div class="mt-3 flex items-center gap-3">
              <div class="h-2 flex-1 overflow-hidden rounded-full bg-paper-elevated">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  :class="stats.rate === 100 ? 'bg-sk-green' : 'bg-sk-blue'"
                  :style="{ width: `${stats.rate}%` }"
                />
              </div>
              <span class="num-tabular shrink-0 text-xs font-bold text-ink-2">
                出勤率 {{ stats.rate }}%
              </span>
            </div>
          </div>

          <!-- 快捷筛选胶囊 -->
          <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                v-for="tab in [
                  { key: 'all', label: `全部 (${stats.total})` },
                  { key: 'pending', label: `未签到 (${stats.pending})` },
                  { key: 'present', label: `已到课 (${stats.present})` },
                  { key: 'abnormal', label: `迟到/请假/缺勤 (${stats.abnormal})` }
                ]"
                :key="tab.key"
                type="button"
                class="cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-all"
                :class="
                  statusFilter === tab.key
                    ? 'bg-ink text-paper shadow-xs'
                    : 'bg-paper-elevated/80 text-ink-2 hover:bg-paper-elevated hover:text-ink'
                "
                @click="statusFilter = tab.key as typeof statusFilter"
              >
                {{ tab.label }}
              </button>
            </div>
            <span class="text-[11px] text-ink-3">点击右侧分段开关即时保存考勤</span>
          </div>

          <!-- 学员点名卡片列表 -->
          <div class="mt-3.5 flex-1">
            <div v-if="loadingAttendance" class="space-y-2.5">
              <div v-for="n in 4" :key="n" class="h-16 animate-pulse rounded-2xl bg-paper-elevated" />
            </div>

            <div v-else-if="filteredAttendance.length" class="space-y-2.5">
              <div
                v-for="item in filteredAttendance"
                :key="item.studentId"
                class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line-weak bg-paper/45 px-4 py-3 transition-colors hover:border-line hover:bg-card"
              >
                <div class="flex min-w-0 items-center gap-3">
                  <div
                    class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-sm font-bold"
                    :class="avatarToneClass(item.status)"
                  >
                    {{ (item.studentName || '学').charAt(0) }}
                  </div>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="truncate text-sm font-bold text-ink">{{ item.studentName }}</span>
                      <JBadge :tone="getAttendanceStatus(item.status).tone" dot>
                        {{ getAttendanceStatus(item.status).label }}
                      </JBadge>
                      <JBadge
                        v-if="(item.status === 1 || item.status === 2) && getSignInType(item.signInType, item.signInTypeName)"
                        :tone="getSignInType(item.signInType, item.signInTypeName)!.tone"
                      >
                        {{ getSignInType(item.signInType, item.signInTypeName)!.label }}
                      </JBadge>
                    </div>
                    <div class="mt-0.5 text-[11px] text-ink-3">
                      <template v-if="item.signInTime">
                        签到 {{ formatDateTimeShort(item.signInTime) }}
                        <template v-if="item.signOutTime"> · 签退 {{ formatDateTimeShort(item.signOutTime) }}</template>
                      </template>
                      <template v-else>尚未签到</template>
                    </div>
                  </div>
                </div>

                <!-- 精致分段式考勤状态选择器 -->
                <div class="flex items-center gap-2">
                  <div
                    class="inline-flex items-center gap-0.5 rounded-xl border border-line-weak bg-paper-elevated/80 p-1"
                    :class="updatingStudentId === item.studentId && 'pointer-events-none opacity-60'"
                  >
                    <button
                      v-for="opt in STATUS_OPTIONS"
                      :key="opt.value"
                      type="button"
                      class="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-all"
                      :class="
                        item.status === opt.value
                          ? opt.activeClass
                          : 'text-ink-2 hover:bg-card hover:text-ink'
                      "
                      @click="(e: MouseEvent) => markStatus(item, opt.value, e)"
                    >
                      {{ opt.label }}
                    </button>
                  </div>

                  <JButton
                    v-if="(item.status === 1 || item.status === 2) && !item.signOutTime"
                    size="xs"
                    variant="ghost"
                    title="记录签退时间"
                    :disabled="updatingStudentId === item.studentId"
                    @click="handleSignOut(item)"
                  >
                    <LogOut class="h-3.5 w-3.5" /> 签退
                  </JButton>
                  <span
                    v-else-if="item.signOutTime"
                    class="inline-flex items-center gap-1 rounded-lg bg-paper-elevated px-2 py-1 text-[11px] font-medium text-ink-3"
                  >
                    <CheckCircle2 class="h-3 w-3 text-sk-green" /> 已签退
                  </span>
                </div>
              </div>
            </div>

            <JEmpty
              v-else
              compact
              :title="statusFilter === 'all' ? '本节课暂无关联学员' : '当前筛选下没有学员'"
              :description="statusFilter === 'all' ? '可在排课详情中为本节课添加上课学员' : '切换上方筛选标签查看全部名单'"
            />
          </div>
        </template>

        <div v-else class="flex flex-1 items-center justify-center">
          <JEmpty title="请选择左侧课次" description="点击左侧任意一节课即可开始点名或生成该节课签到二维码" />
        </div>
      </JCard>
    </div>

    <!-- 扫码签到弹窗：取景框扫码卡片 + 实时状态指示 -->
    <JDialog
      v-model:open="qrOpen"
      title="本节课堂扫码签到"
      subtitle="请学生或家长使用小程序扫描下方二维码"
      width="max-w-sm"
    >
      <div class="flex flex-col items-center py-2">
        <!-- 实时生效状态胶囊 -->
        <div class="mb-4 inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <span class="relative flex h-2 w-2">
            <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span class="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          签到码生效中 · 10 分钟内有效
        </div>

        <!-- 四角取景框二维码容器 -->
        <div class="relative p-3">
          <span class="pointer-events-none absolute top-0 left-0 h-5 w-5 rounded-tl-xl border-t-2 border-l-2 border-accent" />
          <span class="pointer-events-none absolute top-0 right-0 h-5 w-5 rounded-tr-xl border-t-2 border-r-2 border-accent" />
          <span class="pointer-events-none absolute bottom-0 left-0 h-5 w-5 rounded-bl-xl border-b-2 border-l-2 border-accent" />
          <span class="pointer-events-none absolute right-0 bottom-0 h-5 w-5 rounded-br-xl border-r-2 border-b-2 border-accent" />

          <div class="relative overflow-hidden rounded-2xl bg-white p-4 shadow-md ring-1 ring-black/5">
            <QrcodeVue :value="qrToken" :size="200" level="M" />
            <div class="qr-laser pointer-events-none absolute right-2 left-2 h-[3px] rounded-full bg-[#06b6d4] shadow-[0_0_16px_4px_rgba(34,211,238,0.75)]" />
          </div>
        </div>

        <!-- 柔光课次通行摘要卡 -->
        <div
          v-if="activeSchedule"
          class="mt-5 w-full rounded-2xl border border-line-hair bg-gradient-to-br from-[#faf3e8] via-[#f6efe6] to-[#efe7dc] px-4 py-3 text-center dark:from-[#2b231c] dark:via-[#221f1b] dark:to-[#1c1a17]"
        >
          <div class="truncate font-serif text-sm font-extrabold text-ink">{{ activeSchedule.courseName }}</div>
          <div class="num-tabular mt-1 text-[11px] text-ink-2">
            {{ activeSchedule.teacherName }} · {{ selectedDate }} {{ formatTimeRange(activeSchedule.startTime, activeSchedule.endTime) }}
          </div>
        </div>
      </div>
      <template #footer>
        <JButton variant="ghost" class="text-sk-red" :loading="qrDisabling" @click="handleDisableQr">
          <Ban class="h-3.5 w-3.5" /> 作废此码
        </JButton>
        <JButton variant="secondary" @click="qrOpen = false">关闭</JButton>
      </template>
    </JDialog>

    <!-- 异步导出任务抽屉 -->
    <JDrawer v-model:open="exportOpen" title="异步导出任务" subtitle="考勤报表在后台生成，完成后可直接下载 CSV" width="max-w-md">
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <span class="text-xs text-ink-3">共 {{ exportTasksRes?.items?.length ?? 0 }} 条导出记录</span>
          <JButton size="xs" variant="secondary" @click="refetchExportTasks()">
            <RefreshCw class="h-3 w-3" /> 刷新进度
          </JButton>
        </div>

        <div v-if="exportTasksRes?.items?.length" class="space-y-3">
          <div
            v-for="t in exportTasksRes.items"
            :key="t.id"
            class="rounded-2xl border-l-[3px] bg-paper/75 px-4 py-3.5 text-xs transition-colors hover:bg-paper-elevated/70"
            :class="
              t.status === 2
                ? 'border-l-sk-green'
                : t.status === 3
                  ? 'border-l-sk-red'
                  : t.status === 1
                    ? 'border-l-sk-blue'
                    : 'border-l-line'
            "
          >
            <div class="flex items-start justify-between gap-2">
              <span class="truncate font-bold text-ink">{{ t.fileName || `${t.businessType} #${t.id}` }}</span>
              <JBadge :tone="exportStatusText(t).tone" dot>{{ exportStatusText(t).label }}</JBadge>
            </div>
            <div class="mt-2 flex items-center justify-between gap-2 text-[11px] text-ink-3">
              <span class="num-tabular">{{ t.rowCount }} 行 · {{ formatDateTimeShort(t.createdTime) }}</span>
              <a
                v-if="t.status === 2 && t.fileUrl"
                :href="t.fileUrl"
                target="_blank"
                rel="noreferrer"
                class="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 font-semibold text-accent transition-colors hover:bg-accent hover:text-white"
              >
                <Download class="h-3 w-3" /> 下载文件
              </a>
            </div>
            <p v-if="t.errorMessage" class="mt-1.5 rounded-lg bg-sk-red-face/80 px-2.5 py-1 text-[11px] text-sk-red">
              {{ t.errorMessage }}
            </p>
          </div>
        </div>
        <JEmpty v-else compact title="暂无导出任务" />
      </div>
    </JDrawer>

    <SignInTimeDialog
      v-model:open="signDialogOpen"
      :student-name="signDialogStudentName"
      :course-name="activeSchedule?.courseName"
      :schedule-start-time="activeSchedule?.startTime"
      :schedule-end-time="activeSchedule?.endTime"
      :status-label="signDialogStatus === 2 ? '迟到签到' : '到课签到'"
      :loading="signDialogSubmitting"
      @confirm="handleConfirmSignDialog"
    />
  </div>
</template>
