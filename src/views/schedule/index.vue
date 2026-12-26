<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import dayjs from 'dayjs'
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Clock,
  MapPin,
  Users,
  Play,
  CheckCircle2,
  XCircle,
  RefreshCw,
  BookOpen,
  AlertTriangle,
  ArrowRight,
  Search,
  RotateCcw
} from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatar from '@/components/ui/JAvatar.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JInput from '@/components/ui/JInput.vue'
import JDatePicker from '@/components/ui/JDatePicker.vue'
import JTextarea from '@/components/ui/JTextarea.vue'
import JTabs from '@/components/ui/JTabs.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JDialog from '@/components/ui/JDialog.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JTimeRuler from '@/components/ui/JTimeRuler.vue'
import JAvatarStackPicker from '@/components/ui/JAvatarStackPicker.vue'
import JStamp from '@/components/ui/JStamp.vue'
import JTaskStatusIcon from '@/components/ui/JTaskStatusIcon.vue'
import ScheduleGantt from '@/components/ScheduleGantt.vue'
import { launchConfetti } from '@/utils/confetti'
import {
  getCalendar,
  getSchedules,
  getSchedule,
  createSchedule,
  startSchedule,
  completeSchedule,
  cancelSchedule,
  reschedule,
  getLeaveRequests,
  approveLeave,
  getRescheduleRecords,
  getRules,
  saveRule,
  deleteRule,
  generateSchedules,
  makeup
} from '@/api/schedule'
import { createStudyRecord, updateStudyRecord } from '@/api/study'
import JStarRating from '@/components/ui/JStarRating.vue'
import JFileUploader, { type UploadedAttachment } from '@/components/ui/JFileUploader.vue'
import { createHomework, updateHomework } from '@/api/homework'
import { useUserStore } from '@/stores/user'
import { getTeacherOptions } from '@/api/teacher'
import { getCourseOptions } from '@/api/course'
import { getStudentOptions } from '@/api/student'
import { signIn } from '@/api/attendance'
import SignInTimeDialog from '@/components/attendance/SignInTimeDialog.vue'
import { today, parseTime, formatTimeRange, formatDateTimeShort, toUtcIso } from '@/utils/date'
import { getScheduleStatus, getAttendanceStatus, getSignInType } from '@/constants/dicts'
import { confirmAction, scheduleFuseUndo, toast } from '@/composables/useToast'
import { toCourseSelectOptions, toStudentSelectOptions, toTeacherSelectOptions, genderAvatarTone, genderBadgeText, genderBadgeTone } from '@/utils/selectOptions'
import type { ScheduleItem, ScheduleDetailItem } from '@/types/api'

const queryClient = useQueryClient()

const viewMode = ref<'board' | 'list'>('board')
const teacherFilter = ref<number[]>([])
const selectedDate = ref(today())
const viewMonth = ref(today().slice(0, 7)) // YYYY-MM
const listPage = ref(1)
const listPageSize = ref(10)
const listKeyword = ref('')
const listCourseFilter = ref<string | number | undefined>(undefined)
const listStudentFilter = ref<number[]>([])
const listStatusFilter = ref<string | number | undefined>(undefined)
const listFromDate = ref<string>('')
const listToDate = ref<string>('')

const SCHEDULE_STATUS_OPTIONS = [
  { label: '已排课', value: 1, dotTone: 'blue' as const },
  { label: '进行中', value: 2, dotTone: 'yellow' as const },
  { label: '已完成', value: 3, dotTone: 'green' as const },
  { label: '已取消', value: 4, dotTone: 'neutral' as const }
]

const normalizedTeacherIds = computed(() =>
  teacherFilter.value.map(Number).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b)
)
const normalizedStudentIds = computed(() =>
  listStudentFilter.value.map(Number).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b)
)
const teacherIdsParam = computed(() =>
  normalizedTeacherIds.value.length ? normalizedTeacherIds.value.join(',') : undefined
)
const studentIdsParam = computed(() =>
  normalizedStudentIds.value.length ? normalizedStudentIds.value.join(',') : undefined
)

const hasListFilters = computed(() =>
  Boolean(
    listKeyword.value.trim() ||
    listCourseFilter.value !== undefined ||
    listStudentFilter.value.length > 0 ||
    listStatusFilter.value !== undefined ||
    teacherFilter.value.length > 0 ||
    listFromDate.value ||
    listToDate.value
  )
)

function resetListFilters() {
  listKeyword.value = ''
  listCourseFilter.value = undefined
  listStudentFilter.value = []
  listStatusFilter.value = undefined
  teacherFilter.value = []
  listFromDate.value = ''
  listToDate.value = ''
  listPage.value = 1
}

// 缓存下拉选项（5 分钟 staleTime，全站复用）
const { data: teacherOpts } = useQuery({
  queryKey: ['options', 'teachers'],
  queryFn: () => getTeacherOptions(),
  staleTime: 5 * 60_000
})
const { data: courseOpts } = useQuery({
  queryKey: ['options', 'courses'],
  queryFn: () => getCourseOptions(),
  staleTime: 5 * 60_000
})
const { data: studentOpts } = useQuery({
  queryKey: ['options', 'students'],
  queryFn: () => getStudentOptions(),
  staleTime: 5 * 60_000
})

const userStore = useUserStore()
const selfTeacherId = computed(() => userStore.profile?.teacherId)

const scopedTeachers = computed(() => {
  const list = teacherOpts.value ?? []
  if (!userStore.isAdmin && selfTeacherId.value) {
    const mine = list.filter((t) => Number(t.id) === Number(selfTeacherId.value))
    return mine.length ? mine : list
  }
  return list
})

const teacherSelectOptions = computed(() => toTeacherSelectOptions(teacherOpts.value))
const courseSelectOptions = computed(() => toCourseSelectOptions(courseOpts.value))
const studentSelectOptions = computed(() => toStudentSelectOptions(studentOpts.value))
const studentOptsMap = computed(() => {
  const map = new Map<number, { gender?: number; studentNo?: string }>()
  for (const s of studentOpts.value ?? []) {
    map.set(Number(s.id), { gender: s.gender, studentNo: s.studentNo })
  }
  return map
})
const teacherOptsMap = computed(() => {
  const map = new Map<number, { gender?: number; teacherNo?: string }>()
  for (const t of teacherOpts.value ?? []) {
    map.set(Number(t.id), { gender: t.gender, teacherNo: t.teacherNo })
  }
  return map
})
const studentPickerOptions = computed(() =>
  (studentOpts.value ?? []).map((s) => ({ id: s.id, label: s.realName, hint: s.studentNo, gender: s.gender }))
)

// 计算当月起止日期
const monthRange = computed(() => {
  const [y, m] = viewMonth.value.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const last = new Date(y, m, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    from: `${y}-${pad(m)}-01`,
    to: `${y}-${pad(m)}-${pad(last.getDate())}`,
    firstWeekday: (first.getDay() + 6) % 7, // 周一=0
    daysInMonth: last.getDate(),
    year: y,
    month: m
  }
})

// 月历整月课次查询（将按天分组结果展平为 ScheduleItem[]）
const {
  data: monthSchedules,
  isLoading: loadingMonth,
  isFetching: fetchingMonth,
  refetch: refetchMonth
} = useQuery<ScheduleItem[]>({
  queryKey: computed(() => [
    'schedules',
    'calendar',
    viewMonth.value,
    teacherIdsParam.value ?? 'all'
  ]),
  queryFn: async () => {
    const groups = await getCalendar(monthRange.value.from, monthRange.value.to, {
      teacherId: normalizedTeacherIds.value.length === 1 ? normalizedTeacherIds.value[0] : undefined,
      teacherIds: teacherIdsParam.value
    })
    return groups.flatMap((g) => g.schedules ?? [])
  }
})

// 列表视图分页查询（完整支持关键词 / 课程 / 学员 / 老师 / 状态 / 日期区间筛选）
const {
  data: listRes,
  isLoading: loadingList,
  isFetching: fetchingList,
  refetch: refetchList
} = useQuery({
  queryKey: computed(() => [
    'schedules',
    'list',
    listPage.value,
    listPageSize.value,
    listKeyword.value.trim(),
    listCourseFilter.value ?? 'all',
    studentIdsParam.value ?? 'all',
    listStatusFilter.value ?? 'all',
    teacherIdsParam.value ?? 'all',
    listFromDate.value,
    listToDate.value
  ]),
  enabled: computed(() => viewMode.value === 'list'),
  queryFn: () => {
    const fromUtc = listFromDate.value ? toUtcIso(`${listFromDate.value} 00:00:00`) : undefined
    const toUtc = listToDate.value
      ? toUtcIso(`${dayjs(listToDate.value).add(1, 'day').format('YYYY-MM-DD')} 00:00:00`)
      : undefined
    return getSchedules({
      page: listPage.value,
      pageSize: listPageSize.value,
      keyword: listKeyword.value.trim() || undefined,
      courseId: listCourseFilter.value !== undefined ? Number(listCourseFilter.value) : undefined,
      studentId: normalizedStudentIds.value.length === 1 ? normalizedStudentIds.value[0] : undefined,
      studentIds: studentIdsParam.value,
      status: listStatusFilter.value !== undefined ? Number(listStatusFilter.value) : undefined,
      teacherId: normalizedTeacherIds.value.length === 1 ? normalizedTeacherIds.value[0] : undefined,
      teacherIds: teacherIdsParam.value,
      from: fromUtc,
      to: toUtc
    })
  }
})

const tsOf = (v?: string | null) => parseTime(v)?.valueOf() ?? 0

/** 按日期归组 + 统一按老师维度判冲突（根治旧版跨老师误判红点 Bug） */
const dayMetaMap = computed(() => {
  const map = new Map<string, { items: ScheduleItem[]; hasConflict: boolean }>()
  for (const s of monthSchedules.value ?? []) {
    const key = parseTime(s.startTime)?.format('YYYY-MM-DD')
    if (!key) continue
    if (!map.has(key)) map.set(key, { items: [], hasConflict: false })
    map.get(key)!.items.push(s)
  }
  map.forEach((entry) => {
    const byTeacher = new Map<number, ScheduleItem[]>()
    for (const s of entry.items) {
      if (s.status === 4) continue
      if (!byTeacher.has(s.teacherId)) byTeacher.set(s.teacherId, [])
      byTeacher.get(s.teacherId)!.push(s)
    }
    byTeacher.forEach((list) => {
      list.sort((a, b) => tsOf(a.startTime) - tsOf(b.startTime))
      for (let i = 1; i < list.length; i++) {
        if (tsOf(list[i].startTime) < tsOf(list[i - 1].endTime)) {
          entry.hasConflict = true
        }
      }
    })
  })
  return map
})

const calendarCells = computed(() => {
  const cells: Array<{ date: string; day: number; inMonth: boolean }> = []
  const { firstWeekday, daysInMonth, year, month } = monthRange.value
  const pad = (n: number) => String(n).padStart(2, '0')
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ date: `pad-${i}`, day: 0, inMonth: false })
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: `${year}-${pad(month)}-${pad(d)}`, day: d, inMonth: true })
  }
  return cells
})

const selectedDayItems = computed(() =>
  (dayMetaMap.value.get(selectedDate.value)?.items ?? []).slice().sort(
    (a, b) => tsOf(a.startTime) - tsOf(b.startTime)
  )
)

/** 按老师分组的泳道视图 */
const teacherLanes = computed(() => {
  const map = new Map<number, { teacherId: number; teacherName: string; items: ScheduleItem[] }>()
  for (const item of selectedDayItems.value) {
    if (!map.has(item.teacherId)) {
      map.set(item.teacherId, {
        teacherId: item.teacherId,
        teacherName: item.teacherName || '未分配老师',
        items: []
      })
    }
    map.get(item.teacherId)!.items.push(item)
  }
  return Array.from(map.values())
})

function shiftMonth(delta: number) {
  const [y, m] = viewMonth.value.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  viewMonth.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

function jumpToday() {
  const t = today()
  selectedDate.value = t
  viewMonth.value = t.slice(0, 7)
}

// ====== 课次详情侧滑抽屉 ======
const detailId = ref<number | null>(null)
const detailOpen = ref(false)
const { data: detailData, isLoading: loadingDetail, refetch: refetchDetail } = useQuery<ScheduleDetailItem>({
  queryKey: ['schedules', 'detail', detailId],
  enabled: computed(() => detailOpen.value && detailId.value !== null),
  queryFn: () => getSchedule(detailId.value!)
})

function openDetail(id: number) {
  detailId.value = id
  detailOpen.value = true
}

function invalidateSchedules() {
  queryClient.invalidateQueries({ queryKey: ['schedules'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
  queryClient.invalidateQueries({ queryKey: ['attendance'] })
  queryClient.invalidateQueries({ queryKey: ['students'] })
}

const isFetching = computed(() =>
  viewMode.value === 'board' ? fetchingMonth.value : fetchingList.value
)

async function handleRefresh() {
  const tasks: Promise<unknown>[] = [
    viewMode.value === 'board' ? refetchMonth() : refetchList()
  ]
  if (detailOpen.value && detailId.value !== null) {
    tasks.push(refetchDetail())
  }
  await Promise.all(tasks)
  toast.success('已刷新')
}

async function handleStart(id: number) {
  await startSchedule(id)
  toast.success('已标记为上课中')
  invalidateSchedules()
  refetchDetail()
}

async function handleComplete(id: number) {
  await completeSchedule(id)
  toast.success('已结课，辛苦啦！')
  launchConfetti()
  invalidateSchedules()
  refetchDetail()
}

function handleCancel(id: number) {
  const title = detailData.value?.courseName ? `正在取消「${detailData.value.courseName}」` : '正在取消本次排课'
  scheduleFuseUndo(title, async () => {
    await cancelSchedule(id, '后台手动取消')
    toast.success('排课已取消')
    invalidateSchedules()
    refetchDetail()
  })
}

const quickSignOpen = ref(false)
const quickSignSubmitting = ref(false)
const quickSignTarget = ref<{ scheduleId: number; studentId: number; studentName: string } | null>(null)

function handleQuickSign(scheduleId: number, studentId: number, studentName = '学员') {
  quickSignTarget.value = { scheduleId, studentId, studentName }
  quickSignOpen.value = true
}

async function confirmQuickSign(payload: { signInTime: string; displayTime: string; isCustom: boolean }) {
  const target = quickSignTarget.value
  if (!target || quickSignSubmitting.value) return
  quickSignSubmitting.value = true
  try {
    await signIn({
      scheduleId: target.scheduleId,
      studentId: target.studentId,
      status: 1,
      signInTime: payload.signInTime
    })
    quickSignOpen.value = false
    toast.success(`${target.studentName} 已代签到（${payload.displayTime}）`)
    refetchDetail()
    invalidateSchedules()
  } finally {
    quickSignSubmitting.value = false
  }
}

// ====== 调课弹窗 ======
const rescheduleOpen = ref(false)
const rescheduleForm = reactive({
  id: 0,
  courseName: '',
  origDate: '',
  origRange: '',
  date: today(),
  startClock: '09:00',
  endClock: '10:30',
  location: '',
  reason: ''
})
const rescheduling = ref(false)

function openReschedule(item: ScheduleDetailItem) {
  rescheduleForm.id = item.id
  rescheduleForm.courseName = item.courseName || '当前课次'
  rescheduleForm.origDate = parseTime(item.startTime)?.format('YYYY-MM-DD') ?? ''
  rescheduleForm.origRange = `${parseTime(item.startTime)?.format('HH:mm') ?? ''} ~ ${parseTime(item.endTime)?.format('HH:mm') ?? ''}`
  rescheduleForm.date = parseTime(item.startTime)?.format('YYYY-MM-DD') ?? today()
  rescheduleForm.startClock = parseTime(item.startTime)?.format('HH:mm') ?? '09:00'
  rescheduleForm.endClock = parseTime(item.endTime)?.format('HH:mm') ?? '10:30'
  rescheduleForm.location = item.location || ''
  rescheduleForm.reason = ''
  rescheduleOpen.value = true
}

async function submitReschedule() {
  if (!rescheduleForm.reason.trim()) {
    toast.warning('请填写调课原因')
    return
  }
  rescheduling.value = true
  try {
    await reschedule(rescheduleForm.id, {
      newStartTime: toUtcIso(`${rescheduleForm.date} ${rescheduleForm.startClock}:00`),
      newEndTime: toUtcIso(`${rescheduleForm.date} ${rescheduleForm.endClock}:00`),
      location: rescheduleForm.location || undefined,
      reason: rescheduleForm.reason.trim()
    })
    toast.success('调课成功')
    rescheduleOpen.value = false
    invalidateSchedules()
    refetchDetail()
  } finally {
    rescheduling.value = false
  }
}

// ====== 新增排课抽屉 ======
const createOpen = ref(false)
const creating = ref(false)
const hasCustomEndClock = ref(false)
const createForm = reactive({
  courseId: undefined as number | undefined,
  teacherId: undefined as number | undefined,
  studentIds: [] as number[],
  date: today(),
  startClock: '09:00',
  endClock: '10:30',
  location: '',
  remark: ''
})

function addMinutesToClock(clock: string, mins: number): string {
  const [h, m] = (clock || '09:00').split(':').map(Number)
  const base = (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0)
  const total = Math.min(22 * 60, Math.max(base + 15, base + mins))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

const selectedCourseDuration = computed(() => {
  if (!createForm.courseId) return 0
  const hit = (courseOpts.value ?? []).find((c) => Number(c.id) === Number(createForm.courseId))
  return hit?.durationMinutes && hit.durationMinutes > 0 ? hit.durationMinutes : 60
})

/** 切换课程时，始终重置手动结束时间标记，并立即按新课程的标准时长重新推算结束时间 */
watch(
  () => createForm.courseId,
  (courseId, oldCourseId) => {
    if (!courseId) return
    hasCustomEndClock.value = false
    const dur = selectedCourseDuration.value || 60
    if (createForm.startClock) {
      createForm.endClock = addMinutesToClock(createForm.startClock, dur)
    }
    const hit = (courseOpts.value ?? []).find((c) => Number(c.id) === Number(courseId))
    if (!hit?.teacherId || hit.teacherId <= 0) return
    const prev = oldCourseId
      ? (courseOpts.value ?? []).find((c) => Number(c.id) === Number(oldCourseId))
      : undefined
    if (!createForm.teacherId || (prev?.teacherId && Number(createForm.teacherId) === Number(prev.teacherId))) {
      createForm.teacherId = hit.teacherId
    }
  }
)

/** 滑动开始时间刻度尺时，未手动改动结束时间则自动按课程标准时长顺延结束时间 */
watch(
  () => createForm.startClock,
  (startClock) => {
    if (!createForm.courseId || !startClock || hasCustomEndClock.value) return
    const dur = selectedCourseDuration.value || 60
    createForm.endClock = addMinutesToClock(startClock, dur)
  }
)

function openCreate(preset?: { teacherId?: number; startClock?: string; endClock?: string }) {
  hasCustomEndClock.value = false
  createForm.courseId = undefined
  createForm.teacherId = !userStore.isAdmin && selfTeacherId.value
    ? Number(selfTeacherId.value)
    : preset?.teacherId ?? (teacherFilter.value.length ? Number(teacherFilter.value[0]) : undefined)
  createForm.studentIds = []
  createForm.date = selectedDate.value
  createForm.startClock = preset?.startClock ?? '09:00'
  createForm.endClock = preset?.endClock ?? '10:30'
  createForm.location = ''
  createForm.remark = ''
  createOpen.value = true
}

/** 甘特图空白 30 分钟格点击：自动带入老师与该时段直接打开新建排课抽屉 */
function onGanttSlotClick(payload: { teacherId: number; startClock: string; endClock: string }) {
  openCreate(payload)
}

/** 甘特图水平拖拽 30 分钟吸附调课 */
async function onGanttDragReschedule(payload: {
  schedule: ScheduleItem
  newStartClock: string
  newEndClock: string
}) {
  const dateStr = parseTime(payload.schedule.startTime)?.format('YYYY-MM-DD') ?? selectedDate.value
  await reschedule(payload.schedule.id, {
    newStartTime: toUtcIso(`${dateStr} ${payload.newStartClock}:00`),
    newEndTime: toUtcIso(`${dateStr} ${payload.newEndClock}:00`),
    location: payload.schedule.location || undefined,
    reason: '甘特图拖拽调课'
  })
  toast.success(`已调整至 ${payload.newStartClock} ~ ${payload.newEndClock}`)
  invalidateSchedules()
}

const ganttTeachers = computed(() => {
  const list = scopedTeachers.value
  if (userStore.isAdmin && teacherFilter.value.length) {
    const picked = new Set(teacherFilter.value.map(String))
    return list.filter((t) => picked.has(String(t.id)))
  }
  return list
})

const isCreateCrossMonth = computed(
  () => createOpen.value && Boolean(createForm.date) && createForm.date.slice(0, 7) !== viewMonth.value
)

const { data: crossMonthDayRes } = useQuery({
  queryKey: computed(() => ['schedules', 'conflict-day', createForm.date, createForm.teacherId ?? 'all']),
  enabled: isCreateCrossMonth,
  queryFn: async () => {
    const res = await getCalendar(
      toUtcIso(`${createForm.date} 00:00:00`),
      toUtcIso(`${createForm.date} 23:59:59`),
      { teacherId: createForm.teacherId ? Number(createForm.teacherId) : undefined }
    )
    return (res ?? []).flatMap((d) => d.schedules ?? [])
  },
  staleTime: 30_000
})

/** 新增排课实时冲突预警（始终按 form.date 动态匹配，支持跨月实时拉取该日排课校验） */
const createConflictWarning = computed(() => {
  if (!createForm.teacherId || !createForm.date) return ''
  const dayItems = isCreateCrossMonth.value
    ? (crossMonthDayRes.value ?? [])
    : (dayMetaMap.value.get(createForm.date)?.items ?? [])
  const startMs = tsOf(`${createForm.date} ${createForm.startClock}:00`)
  const endMs = tsOf(`${createForm.date} ${createForm.endClock}:00`)
  if (endMs <= startMs) return '结束时间必须晚于开始时间'
  const hit = dayItems.find(
    (s) =>
      s.status !== 4 &&
      Number(s.teacherId) === Number(createForm.teacherId) &&
      startMs < tsOf(s.endTime) &&
      endMs > tsOf(s.startTime)
  )
  return hit ? `与该老师「${hit.courseName}」(${formatTimeRange(hit.startTime, hit.endTime)}) 时间重叠` : ''
})

async function submitCreate() {
  if (!createForm.courseId) {
    toast.warning('请选择课程')
    return
  }
  if (!createForm.teacherId) {
    toast.warning('请选择任课老师')
    return
  }
  if (createForm.endClock <= createForm.startClock) {
    toast.warning('结束时间必须晚于开始时间')
    return
  }
  creating.value = true
  try {
    await createSchedule({
      courseId: Number(createForm.courseId),
      teacherId: Number(createForm.teacherId),
      studentIds: createForm.studentIds,
      startTime: toUtcIso(`${createForm.date} ${createForm.startClock}:00`),
      endTime: toUtcIso(`${createForm.date} ${createForm.endClock}:00`),
      location: createForm.location || undefined,
      remark: createForm.remark || undefined
    })
    toast.success('排课创建成功')
    createOpen.value = false
    selectedDate.value = createForm.date
    viewMonth.value = createForm.date.slice(0, 7)
    invalidateSchedules()
  } finally {
    creating.value = false
  }
}

const listColumns: TableColumn<ScheduleItem>[] = [
  { key: 'courseName', label: '课程' },
  { key: 'teacherName', label: '任课老师', width: '132px' },
  { key: 'students', label: '上课学员', width: '188px' },
  { key: 'time', label: '上课时间' },
  { key: 'location', label: '教室/地点' },
  { key: 'attendance', label: '签到人数', align: 'center' },
  { key: 'status', label: '状态', align: 'center' },
  { key: 'actions', label: '操作', align: 'right' }
]

// 教务工具箱（请假审批 / 调课记录 / 周期排课规则）
const toolboxOpen = ref(false)
const toolboxTab = ref<'leave' | 'reschedule' | 'rules'>('leave')
const leaveFilter = ref<'all' | 'pending' | 'handled'>('all')
const generatingRules = ref(false)

const { data: leaveRes, isLoading: leaveLoading, refetch: refetchLeaves } = useQuery({
  queryKey: ['schedules', 'leaves'],
  enabled: computed(() => toolboxOpen.value && toolboxTab.value === 'leave'),
  queryFn: () => getLeaveRequests({ page: 1, pageSize: 50 })
})

const { data: rescheduleRes, isLoading: rescheduleLoading } = useQuery({
  queryKey: ['schedules', 'reschedule-records'],
  enabled: computed(() => toolboxOpen.value && toolboxTab.value === 'reschedule'),
  queryFn: () => getRescheduleRecords({ page: 1, pageSize: 50 })
})

const { data: rulesList, isLoading: rulesLoading, refetch: refetchRules } = useQuery({
  queryKey: ['schedules', 'rules'],
  enabled: computed(() => toolboxOpen.value && toolboxTab.value === 'rules'),
  queryFn: () => getRules()
})

// 后端 LeaveRequestStatus 枚举：1=待审批 / 2=已同意 / 3=已驳回 / 4=已取消
const pendingLeaveCount = computed(
  () => (leaveRes.value?.items ?? []).filter((lv) => Number(lv.status) === 1).length
)
const filteredLeaves = computed(() => {
  const items = leaveRes.value?.items ?? []
  if (leaveFilter.value === 'pending') return items.filter((lv) => Number(lv.status) === 1)
  if (leaveFilter.value === 'handled') return items.filter((lv) => Number(lv.status) !== 1)
  return items
})
const activeRuleCount = computed(
  () => (rulesList.value ?? []).filter((r) => Number(r.status ?? 1) === 1).length
)

function getLeaveStatusMeta(status?: number): { label: string; tone: 'yellow' | 'green' | 'red' | 'neutral' } {
  switch (Number(status)) {
    case 1:
      return { label: '待审批', tone: 'yellow' }
    case 2:
      return { label: '已同意', tone: 'green' }
    case 3:
      return { label: '已驳回', tone: 'red' }
    case 4:
      return { label: '已取消', tone: 'neutral' }
    default:
      return { label: '未知', tone: 'neutral' }
  }
}

function getLeaveCourseName(lv: unknown): string {
  if (lv && typeof lv === 'object' && 'courseName' in lv) {
    return String((lv as Record<string, unknown>).courseName ?? '').trim()
  }
  return ''
}

function formatSlotBrief(start?: string | null, end?: string | null): string {
  if (!start) return '未记录'
  const datePart = formatDateTimeShort(start)
  if (!end) return datePart
  const endClock = parseTime(end)?.format('HH:mm') ?? ''
  return endClock ? `${datePart} – ${endClock}` : datePart
}

function getRuleWeekdayLabels(rule: Record<string, unknown>): string[] {
  const days = Array.isArray(rule.weekdays) ? rule.weekdays.map(Number) : []
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d)).map((d) => weekdayNameMap[d] ?? '')
}

async function handleApproveLeave(id: number, approved: boolean) {
  await approveLeave(id, { approved, approveRemark: approved ? '同意请假' : '驳回请假' })
  toast.success(approved ? '已同意请假' : '已驳回请假')
  refetchLeaves()
  invalidateSchedules()
}

async function handleDeleteRule(id: number) {
  const ok = await confirmAction({
    title: '删除周期排课规则',
    message: '删除后该周期排课规则将被永久移除，确定继续吗？',
    confirmText: '确认删除',
    danger: true
  })
  if (!ok) return
  await deleteRule(id)
  toast.success('周期规则已删除')
  refetchRules()
}

async function handleGenerateFromRules() {
  generatingRules.value = true
  try {
    const count = Number((await generateSchedules({ days: 60 })) ?? 0)
    if (count > 0) {
      toast.success(`已按规则新生成 ${count} 节排课`)
    } else {
      toast.info('未来 60 天排课均已生成，本次无新增（重复或冲突时段已自动跳过）')
    }
    invalidateSchedules()
  } finally {
    generatingRules.value = false
  }
}

// 新增 / 编辑周期排课规则弹窗
const ruleDialogOpen = ref(false)
const ruleSaving = ref(false)
const repeatTypeOptions = [
  { value: 2, label: '每周重复', hint: '按选定星期循环', dotTone: 'accent' as const },
  { value: 1, label: '每天重复', hint: '每日固定时段', dotTone: 'blue' as const },
  { value: 3, label: '每月重复', hint: '按开始日期号数', dotTone: 'yellow' as const }
]
const weekdayOptions = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 0, label: '周日' }
]
const weekdayNameMap: Record<number, string> = {
  0: '周日',
  1: '周一',
  2: '周二',
  3: '周三',
  4: '周四',
  5: '周五',
  6: '周六'
}
const ruleForm = reactive({
  id: 0,
  courseId: undefined as number | undefined,
  repeatType: 2,
  weekdays: [1, 3] as number[],
  startDate: dayjs().format('YYYY-MM-DD'),
  endDate: dayjs().add(60, 'day').format('YYYY-MM-DD'),
  startTime: '18:00',
  endTime: '19:30',
  location: '',
  remark: '',
  status: 1
})

watch(
  () => [ruleForm.courseId, ruleForm.startTime] as const,
  ([cid, startClock]) => {
    if (!ruleDialogOpen.value || !cid) return
    const hit = (courseOpts.value ?? []).find((c) => Number(c.id) === Number(cid))
    if (hit?.durationMinutes && hit.durationMinutes > 0) {
      ruleForm.endTime = addMinutesToClock(startClock, hit.durationMinutes)
    }
    if (hit?.location && !ruleForm.location) {
      ruleForm.location = hit.location
    }
  }
)

function formatRuleRepeat(rule: Record<string, unknown>): string {
  const rt = Number(rule.repeatType ?? 2)
  if (rt === 1) return '每天'
  if (rt === 3) {
    const dayNum = rule.startDate ? dayjs(String(rule.startDate)).date() : ''
    return dayNum ? `每月 ${dayNum} 日` : '每月'
  }
  const days = Array.isArray(rule.weekdays) ? rule.weekdays.map(Number) : []
  if (!days.length) return '每周'
  const sorted = [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d))
  return `每${sorted.map((d) => weekdayNameMap[d] ?? '').join('、')}`
}

function formatRuleDateRange(rule: Record<string, unknown>): string {
  const s = rule.startDate ? dayjs(String(rule.startDate)).format('YYYY-MM-DD') : ''
  const e = rule.endDate ? dayjs(String(rule.endDate)).format('YYYY-MM-DD') : ''
  if (s && e) return `${s} ~ ${e}`
  return s || e || ''
}

function toggleRuleWeekday(day: number) {
  const idx = ruleForm.weekdays.indexOf(day)
  if (idx >= 0) {
    ruleForm.weekdays.splice(idx, 1)
  } else {
    ruleForm.weekdays.push(day)
  }
}

function openRuleDialog(rule?: Record<string, unknown>) {
  if (rule) {
    ruleForm.id = Number(rule.id ?? 0)
    ruleForm.courseId = rule.courseId ? Number(rule.courseId) : undefined
    ruleForm.repeatType = Number(rule.repeatType ?? 2)
    ruleForm.weekdays = Array.isArray(rule.weekdays) ? rule.weekdays.map(Number) : []
    ruleForm.startDate = rule.startDate ? dayjs(String(rule.startDate)).format('YYYY-MM-DD') : dayjs().format('YYYY-MM-DD')
    ruleForm.endDate = rule.endDate ? dayjs(String(rule.endDate)).format('YYYY-MM-DD') : dayjs().add(60, 'day').format('YYYY-MM-DD')
    ruleForm.startTime = String(rule.startTime || '18:00').slice(0, 5)
    ruleForm.endTime = String(rule.endTime || '19:30').slice(0, 5)
    ruleForm.location = String(rule.location ?? '')
    ruleForm.remark = String(rule.remark ?? '')
    ruleForm.status = Number(rule.status ?? 1)
  } else {
    ruleForm.id = 0
    ruleForm.courseId = undefined
    ruleForm.repeatType = 2
    ruleForm.weekdays = [dayjs(selectedDate.value).day()]
    ruleForm.startDate = selectedDate.value || dayjs().format('YYYY-MM-DD')
    ruleForm.endDate = dayjs(ruleForm.startDate).add(60, 'day').format('YYYY-MM-DD')
    ruleForm.startTime = '18:00'
    ruleForm.endTime = '19:30'
    ruleForm.location = ''
    ruleForm.remark = ''
    ruleForm.status = 1
  }
  ruleDialogOpen.value = true
}

async function handleSaveRule() {
  if (!ruleForm.courseId) {
    toast.warning('请选择课程')
    return
  }
  if (!ruleForm.startDate || !ruleForm.endDate) {
    toast.warning('请选择生效起止日期')
    return
  }
  if (ruleForm.endDate < ruleForm.startDate) {
    toast.warning('结束日期不能早于开始日期')
    return
  }
  if (ruleForm.endTime <= ruleForm.startTime) {
    toast.warning('结束时间需晚于开始时间')
    return
  }
  if (ruleForm.repeatType === 2 && ruleForm.weekdays.length === 0) {
    toast.warning('每周重复至少需要选择一个星期')
    return
  }
  ruleSaving.value = true
  try {
    await saveRule({
      id: ruleForm.id,
      courseId: Number(ruleForm.courseId),
      startDate: ruleForm.startDate,
      endDate: ruleForm.endDate,
      weekdays: ruleForm.repeatType === 2 ? [...ruleForm.weekdays] : [],
      startTime: ruleForm.startTime,
      endTime: ruleForm.endTime,
      location: ruleForm.location.trim() || undefined,
      repeatType: Number(ruleForm.repeatType),
      studentIds: [],
      remark: ruleForm.remark.trim() || undefined,
      status: ruleForm.status
    })
    toast.success(ruleForm.id ? '周期规则已更新' : '周期规则已新增，已自动生成未来排课')
    ruleDialogOpen.value = false
    refetchRules()
    invalidateSchedules()
  } finally {
    ruleSaving.value = false
  }
}

// 课后反馈快速提交弹窗（同一课次同一学员仅一份，已发则编辑更新，防止无限重复发）
const feedbackOpen = ref(false)
const feedbackSaving = ref(false)
const feedbackStarLabels = ['', '需重点辅导', '基础待巩固', '表现良好', '认真优秀', '状态超棒']
const feedbackForm = reactive({
  id: 0,
  scheduleId: 0,
  studentId: 0,
  studentName: '',
  rating: 5,
  hasFlower: false,
  performance: '',
  summary: '',
  weakness: '',
  nextPlan: ''
})


function openFeedback(scheduleId: number, studentId: number, studentName: string) {
  const existingList: Array<Record<string, any>> = ((detailData.value as any)?.feedbacks) ?? []
  const existing = existingList.find((f) => Number(f.studentId) === Number(studentId))
  feedbackForm.id = existing ? Number(existing.id) : 0
  feedbackForm.scheduleId = scheduleId
  feedbackForm.studentId = studentId
  feedbackForm.studentName = studentName
  feedbackForm.rating = existing ? (Number(existing.rating) || 5) : 5
  feedbackForm.hasFlower = Boolean(existing?.hasFlower)
  feedbackForm.performance = existing?.performance || ''
  feedbackForm.summary = existing?.summary || ''
  feedbackForm.weakness = existing?.weakness || ''
  feedbackForm.nextPlan = existing?.nextPlan || ''
  feedbackOpen.value = true
}

async function submitFeedback() {
  if (!feedbackForm.summary.trim()) {
    toast.warning('请填写本节课堂总结')
    return
  }
  feedbackSaving.value = true
  try {
    const payload = {
      scheduleId: feedbackForm.scheduleId,
      studentId: feedbackForm.studentId,
      rating: Number(feedbackForm.rating) || 5,
      hasFlower: Boolean(feedbackForm.hasFlower),
      performance: feedbackForm.performance.trim() || undefined,
      summary: feedbackForm.summary.trim(),
      weakness: feedbackForm.weakness.trim() || undefined,
      nextPlan: feedbackForm.nextPlan.trim() || undefined
    }
    if (feedbackForm.id > 0) {
      await updateStudyRecord(feedbackForm.id, payload)
      toast.success(feedbackForm.hasFlower ? '课后反馈已更新，并送出小红花' : '课后反馈已更新')
    } else {
      await createStudyRecord(payload)
      toast.success(feedbackForm.hasFlower ? '课后反馈已发送，并送出小红花' : '课后反馈已发送')
    }
    feedbackOpen.value = false
    queryClient.invalidateQueries({ queryKey: ['schedules', 'detail', feedbackForm.scheduleId] })
    queryClient.invalidateQueries({ queryKey: ['schedules'] })
  } finally {
    feedbackSaving.value = false
  }
}

// 安排补课抽屉（必传有效 studentId，防止后端落库 studentId = 0）
const makeupOpen = ref(false)
const makeupSaving = ref(false)
const makeupStudentOptions = ref<Array<{ value: number; label: string; hint?: string }>>([])
const makeupForm = reactive({
  scheduleId: 0,
  courseName: '',
  studentId: undefined as number | undefined,
  date: today(),
  startClock: '16:00',
  endClock: '17:00',
  reason: '后台安排补课'
})

function openMakeup(detail: ScheduleDetailItem) {
  const details = detail.studentDetails ?? []
  const opts = details
    .filter((s) => Number(s.studentId) > 0)
    .map((s) => ({
      value: Number(s.studentId),
      label: s.realName || `学员 #${s.studentId}`,
      hint: getAttendanceStatus(s.attendanceStatus).label
    }))
  makeupStudentOptions.value = opts
  const preferred = details.find((s) => Number(s.attendanceStatus) === 3 && Number(s.studentId) > 0) ?? details.find((s) => Number(s.studentId) > 0)
  makeupForm.scheduleId = detail.id
  makeupForm.courseName = detail.courseName || '当前课次'
  makeupForm.studentId = preferred ? Number(preferred.studentId) : undefined
  makeupForm.date = selectedDate.value || today()
  makeupForm.startClock = '16:00'
  makeupForm.endClock = '17:00'
  makeupForm.reason = '后台安排补课'
  if (!opts.length) {
    toast.warning('当前课次暂无可补课学员，请先确认排课学员名单')
    return
  }
  makeupOpen.value = true
}

async function submitMakeup() {
  const sid = Number(makeupForm.studentId)
  if (!Number.isFinite(sid) || sid <= 0) {
    toast.warning('请选择需要补课的学员')
    return
  }
  if (!makeupForm.date || makeupForm.endClock <= makeupForm.startClock) {
    toast.warning('请选择有效的补课日期与时间段')
    return
  }
  makeupSaving.value = true
  try {
    await makeup(makeupForm.scheduleId, {
      studentId: sid,
      newStartTime: toUtcIso(`${makeupForm.date} ${makeupForm.startClock}:00`),
      newEndTime: toUtcIso(`${makeupForm.date} ${makeupForm.endClock}:00`),
      reason: makeupForm.reason.trim() || '后台安排补课'
    })
    toast.success('补课已安排')
    makeupOpen.value = false
    invalidateSchedules()
    refetchDetail()
  } finally {
    makeupSaving.value = false
  }
}

// ====== 课次详情快捷布置/编辑作业（每节排课仅允许 1 份作业，支持上传文档/图片资料） ======
const hwOpen = ref(false)
const hwSaving = ref(false)
const hwForm = reactive({
  id: 0,
  courseId: 0,
  scheduleId: 0,
  courseName: '',
  timeRange: '',
  studentCount: 0,
  title: '',
  content: '',
  deadlineDate: '',
  maxScore: 100,
  files: [] as UploadedAttachment[]
})



function openScheduleHomework(d: ScheduleDetailItem) {
  const existingHw = (d as any).homework
  hwForm.id = existingHw ? Number(existingHw.id) : 0
  hwForm.courseId = d.courseId
  hwForm.scheduleId = d.id
  hwForm.courseName = d.courseName
  hwForm.timeRange = formatTimeRange(d.startTime, d.endTime)
  hwForm.studentCount = Array.isArray((d as any).students) ? (d as any).students.length : 0
  hwForm.title = existingHw?.title || `${d.courseName} 课后作业`
  hwForm.content = existingHw?.content || ''
  hwForm.deadlineDate = existingHw?.deadline
    ? dayjs(existingHw.deadline).format('YYYY-MM-DD')
    : dayjs().add(3, 'day').format('YYYY-MM-DD')
  hwForm.maxScore = existingHw?.maxScore != null ? Number(existingHw.maxScore) : 100
  hwForm.files = Array.isArray(existingHw?.files)
    ? existingHw.files.map((f: any) => ({
        id: Number(f.id),
        fileName: f.fileName || '作业资料',
        fileUrl: f.fileUrl,
        viewUrl: f.viewUrl || f.fileUrl,
        mimeType: f.mimeType,
        size: f.size
      }))
    : []
  hwOpen.value = true
}

async function submitScheduleHomework() {
  if (!hwForm.title.trim()) {
    toast.warning('请填写作业标题')
    return
  }
  hwSaving.value = true
  try {
    const payload = {
      courseId: hwForm.courseId,
      scheduleId: hwForm.scheduleId,
      title: hwForm.title.trim(),
      content: hwForm.content.trim() || undefined,
      deadline: hwForm.deadlineDate ? toUtcIso(`${hwForm.deadlineDate} 23:59:00`) : undefined,
      scoreEnabled: true,
      maxScore: Number(hwForm.maxScore) || 100,
      fileIds: hwForm.files.map((f) => f.id)
    }
    if (hwForm.id > 0) {
      await updateHomework(hwForm.id, payload)
      toast.success('本节课作业已更新')
    } else {
      await createHomework(payload)
      toast.success('作业已布置并派发给本节课学员')
    }
    hwOpen.value = false
    queryClient.invalidateQueries({ queryKey: ['homeworks'] })
    queryClient.invalidateQueries({ queryKey: ['homework'] })
    queryClient.invalidateQueries({ queryKey: ['schedules', 'detail', hwForm.scheduleId] })
    queryClient.invalidateQueries({ queryKey: ['schedules'] })
  } finally {
    hwSaving.value = false
  }
}

</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="排课手账" subtitle="月历总览与老师泳道时间轴，点击课次从右侧滑出详情抽屉">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <div v-if="userStore.isAdmin && viewMode === 'board'" class="w-44">
          <JSelect
            v-model="teacherFilter"
            :options="teacherSelectOptions"
            placeholder="全部老师"
            multiple
            clearable
            searchable
          />
        </div>
        <JTabs
          v-model="viewMode"
          :items="[
            { value: 'board', label: '日历泳道' },
            { value: 'list', label: '全部列表' }
          ]"
        />
        <JButton variant="secondary" @click="toolboxOpen = true">
          请假 · 调课 · 规则
        </JButton>
        <JButton @click="openCreate()">
          <Plus class="h-4 w-4" />
          新建排课
        </JButton>
      </template>
    </JPageHeader>

    <!-- 双栏日历 + 30 分钟基准排课甘特图视图 -->
    <div v-if="viewMode === 'board'" class="stagger-2 space-y-5">
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <!-- 左侧手账月历 -->
        <JCard tape class="lg:col-span-5">
          <div class="mb-4 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <CalendarDays class="h-4.5 w-4.5 text-accent" />
              <span class="num-tabular font-serif text-lg font-bold text-ink">
                {{ monthRange.year }} 年 {{ monthRange.month }} 月
              </span>
            </div>
            <div class="flex items-center gap-1">
              <JButton variant="ghost" size="xs" @click="shiftMonth(-1)">
                <ChevronLeft class="h-4 w-4" />
              </JButton>
              <JButton variant="secondary" size="xs" @click="jumpToday">今天</JButton>
              <JButton variant="ghost" size="xs" @click="shiftMonth(1)">
                <ChevronRight class="h-4 w-4" />
              </JButton>
            </div>
          </div>

          <div class="mb-2 grid grid-cols-7 text-center text-[11px] font-bold text-ink-3">
            <span v-for="w in ['一', '二', '三', '四', '五', '六', '日']" :key="w">{{ w }}</span>
          </div>

          <Transition name="month-turn" mode="out-in">
            <div :key="viewMonth" class="grid grid-cols-7 gap-1.5">
              <template v-for="cell in calendarCells" :key="cell.date">
              <div v-if="!cell.inMonth" class="h-11" />
              <button
                v-else
                type="button"
                class="btn-spring relative flex h-11 cursor-pointer flex-col items-center justify-center rounded-xl border text-xs font-semibold transition-all"
                :class="[
                  selectedDate === cell.date
                    ? 'border-accent bg-accent text-accent-fg shadow-sm'
                    : cell.date === today()
                      ? 'border-dashed border-accent bg-accent-soft text-accent'
                      : 'border-transparent bg-paper/55 text-ink hover:border-line hover:bg-paper-elevated'
                ]"
                @click="selectedDate = cell.date"
              >
                <span class="num-tabular">{{ cell.day }}</span>
                <span v-if="dayMetaMap.get(cell.date)?.items.length" class="mt-0.5 flex items-center gap-0.5">
                  <span
                    class="h-1.5 w-1.5 rounded-full"
                    :class="
                      dayMetaMap.get(cell.date)?.hasConflict
                        ? 'bg-sk-red'
                        : selectedDate === cell.date
                          ? 'bg-accent-fg'
                          : 'bg-sk-blue'
                    "
                  />
                  <span class="num-tabular text-[10px] opacity-80">
                    {{ dayMetaMap.get(cell.date)?.items.length }}
                  </span>
                </span>
              </button>
              </template>
            </div>
          </Transition>

          <div class="mt-4 flex items-center justify-between border-t border-dashed border-line-hair pt-3 text-[11px] text-ink-3">
            <span class="flex items-center gap-1.5">
              <span class="h-2 w-2 rounded-full bg-sk-blue" /> 正常排课
              <span class="ml-2 h-2 w-2 rounded-full bg-sk-red" /> 同老师时段冲突
            </span>
            <span class="num-tabular">本月共 {{ monthSchedules?.length ?? 0 }} 节</span>
          </div>
        </JCard>

        <!-- 右侧：当日课次摘要卡 -->
        <JCard class="lg:col-span-7">
          <div class="mb-4 flex items-center justify-between border-b border-dashed border-line-weak pb-3">
            <div>
              <h2 class="num-tabular font-serif text-lg font-bold text-ink">
                {{ selectedDate }} · 当日课表摘要
              </h2>
              <p class="text-xs text-ink-3">
                共 {{ selectedDayItems.length }} 节课 · 下方甘特图支持点击空白 30 分钟格直接新建课或拖拽调课
              </p>
            </div>
            <JButton size="sm" variant="soft" @click="openCreate()">
              <Plus class="h-3.5 w-3.5" />
              排这天
            </JButton>
          </div>

          <div v-if="loadingMonth" class="space-y-3 py-6">
            <div v-for="n in 3" :key="n" class="h-16 animate-pulse rounded-xl bg-paper-elevated" />
          </div>

          <div v-else-if="teacherLanes.length" class="max-h-[300px] space-y-4 overflow-y-auto pr-1">
            <div v-for="lane in teacherLanes" :key="lane.teacherId" class="space-y-2">
              <div class="flex items-center gap-2 text-xs font-bold text-ink-2">
                <span class="flex h-6 w-6 items-center justify-center rounded-lg bg-accent-soft text-[11px] text-accent">
                  {{ lane.teacherName.charAt(0) }}
                </span>
                <span>{{ lane.teacherName }}</span>
                <span class="h-px flex-1 border-b border-dashed border-line-hair" />
                <span class="num-tabular text-[11px] text-ink-3">{{ lane.items.length }} 节</span>
              </div>

              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div
                  v-for="item in lane.items"
                  :key="item.id"
                  class="group cursor-pointer rounded-xl border border-line-weak bg-paper/55 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-card hover:shadow-sm"
                  @click="openDetail(item.id)"
                >
                  <div class="flex items-start justify-between gap-2">
                    <div class="truncate text-sm font-bold text-ink group-hover:text-accent">
                      {{ item.courseName }}
                    </div>
                    <JStamp v-if="item.status === 3" text="已结课" tone="green" />
                    <JBadge v-else :tone="getScheduleStatus(item.status).tone" dot>
                      {{ getScheduleStatus(item.status).label }}
                    </JBadge>
                  </div>
                  <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                    <span class="num-tabular flex items-center gap-1 font-semibold text-accent">
                      <Clock class="h-3.5 w-3.5" />
                      {{ formatTimeRange(item.startTime, item.endTime) }}
                    </span>
                    <span v-if="item.location" class="flex items-center gap-1">
                      <MapPin class="h-3.5 w-3.5 text-ink-3" />
                      {{ item.location }}
                    </span>
                    <span class="num-tabular flex items-center gap-1">
                      <Users class="h-3.5 w-3.5 text-ink-3" />
                      {{ item.signedCount }}/{{ item.studentCount }} 签到
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <JEmpty
            v-else
            compact
            title="这一天还没有排课"
            description="直接点击下方甘特图任意老师的 30 分钟空白格，或点右上角「排这天」"
          />
        </JCard>
      </div>

      <!-- 30 分钟基准排课甘特图（点击空白格新建 + 拖拽调课） -->
      <ScheduleGantt
        :date="selectedDate"
        :schedules="selectedDayItems"
        :teachers="ganttTeachers"
        :loading="loadingMonth"
        @select-schedule="openDetail"
        @slot-click="onGanttSlotClick"
        @drag-reschedule="onGanttDragReschedule"
      />
    </div>

    <!-- 列表视图 -->
    <div v-else class="stagger-2">
      <JDataTable
        :data="listRes?.items ?? []"
        :columns="listColumns"
        :loading="loadingList"
        :total="listRes?.total ?? 0"
        v-model:page="listPage"
        v-model:page-size="listPageSize"
      >
        <template #toolbar>
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="w-56">
              <JInput
                v-model="listKeyword"
                placeholder="搜索课程名 / 排课号 / 教室"
                clearable
                @enter="listPage = 1"
              >
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <div class="w-44">
              <JSelect
                v-model="listCourseFilter"
                placeholder="全部课程"
                clearable
                searchable
                :options="courseSelectOptions"
                @change="listPage = 1"
              />
            </div>
            <div class="w-44">
              <JSelect
                v-model="listStudentFilter"
                placeholder="全部学员"
                multiple
                clearable
                searchable
                :options="studentSelectOptions"
                @change="listPage = 1"
              />
            </div>
            <div v-if="userStore.isAdmin" class="w-44">
              <JSelect
                v-model="teacherFilter"
                placeholder="全部老师"
                multiple
                clearable
                searchable
                :options="teacherSelectOptions"
                @change="listPage = 1"
              />
            </div>
            <div class="w-32">
              <JSelect
                v-model="listStatusFilter"
                placeholder="全部状态"
                clearable
                :options="SCHEDULE_STATUS_OPTIONS"
                @change="listPage = 1"
              />
            </div>
            <div class="flex items-center gap-1.5">
              <div class="w-36">
                <JDatePicker
                  v-model="listFromDate"
                  placeholder="开始日期"
                  clearable
                  @change="listPage = 1"
                />
              </div>
              <span class="text-xs text-ink-3">至</span>
              <div class="w-36">
                <JDatePicker
                  v-model="listToDate"
                  placeholder="结束日期"
                  clearable
                  @change="listPage = 1"
                />
              </div>
            </div>
            <JButton v-if="hasListFilters" variant="ghost" size="xs" @click="resetListFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
        </template>

        <template #cell-students="{ row }">
          <div v-if="row.students?.length" class="flex items-center">
            <div class="flex items-center -space-x-2">
              <JAvatarCard
                v-for="stu in row.students.slice(0, 5)"
                :key="stu.id"
                ring
                :name="stu.realName"
                :avatar-url="stu.avatarUrl"
                size="sm"
                :tone="genderAvatarTone(stu.gender ?? studentOptsMap.get(Number(stu.id))?.gender, 'male')"
                fallback="学"
                :subtitle="`学号：${stu.studentNo || studentOptsMap.get(Number(stu.id))?.studentNo || '未编学号'}`"
                :badge="genderBadgeText(stu.gender ?? studentOptsMap.get(Number(stu.id))?.gender)"
                :badge-tone="genderBadgeTone(stu.gender ?? studentOptsMap.get(Number(stu.id))?.gender)"
                :meta="[
                  { label: '年级', value: stu.grade },
                  { label: '学校', value: stu.schoolName },
                  { label: '电话', value: stu.mobile }
                ]"
                :footer-title="row.courseName"
                :footer-sub="`${formatDateTimeShort(row.startTime)} ~ ${parseTime(row.endTime)?.format('HH:mm') ?? ''}`"
              />
              <span
                v-if="row.students.length > 5"
                class="num-tabular relative z-0 inline-flex h-7 w-7 items-center justify-center rounded-full border border-line-weak bg-paper-elevated text-[10px] font-bold text-ink-2 ring-2 ring-card"
              >
                +{{ row.students.length - 5 }}
              </span>
            </div>
            <span
              v-if="row.students.length === 1"
              class="ml-2.5 max-w-[92px] truncate text-xs font-medium text-ink-2"
            >
              {{ row.students[0].realName }}
            </span>
          </div>
          <span v-else class="text-xs text-ink-3">未安排学员</span>
        </template>

        <template #cell-teacherName="{ row }">
          <div v-if="row.teacherName" class="flex items-center gap-2">
            <JAvatarCard
              :name="row.teacherName"
              size="sm"
              :tone="genderAvatarTone(teacherOptsMap.get(Number(row.teacherId))?.gender, 'male')"
              fallback="师"
              :subtitle="teacherOptsMap.get(Number(row.teacherId))?.teacherNo ? `工号：${teacherOptsMap.get(Number(row.teacherId))?.teacherNo}` : '任课老师'"
              :badge="genderBadgeText(teacherOptsMap.get(Number(row.teacherId))?.gender)"
              :badge-tone="genderBadgeTone(teacherOptsMap.get(Number(row.teacherId))?.gender)"
              :meta="[
                { label: '本节课程', value: row.courseName },
                { label: '上课地点', value: row.location },
                { label: '签到人数', value: `${row.signedCount} / ${row.studentCount}` }
              ]"
              :footer-title="`${formatDateTimeShort(row.startTime)} ~ ${parseTime(row.endTime)?.format('HH:mm') ?? ''}`"
            />
            <span class="text-[13px] font-medium text-ink-2">{{ row.teacherName }}</span>
          </div>
          <span v-else class="text-[13px] text-ink-3">—</span>
        </template>
        <template #cell-time="{ row }">
          <span class="num-tabular text-xs font-medium">
            {{ formatDateTimeShort(row.startTime) }} ~ {{ parseTime(row.endTime)?.format('HH:mm') ?? '' }}
          </span>
        </template>
        <template #cell-location="{ row }">
          {{ row.location || '—' }}
        </template>
        <template #cell-attendance="{ row }">
          <span class="num-tabular font-semibold">{{ row.signedCount }} / {{ row.studentCount }}</span>
        </template>
        <template #cell-status="{ row }">
          <JBadge :tone="getScheduleStatus(row.status).tone" dot>
            {{ getScheduleStatus(row.status).label }}
          </JBadge>
        </template>
        <template #cell-actions="{ row }">
          <JButton variant="ghost" size="xs" @click.stop="openDetail(row.id)">查看详情</JButton>
        </template>
      </JDataTable>
    </div>

    <!-- 右侧滑出：课次详情与课堂操作抽屉 -->
    <JDrawer
      v-model:open="detailOpen"
      :title="detailData?.courseName || '课次详情'"
      :subtitle="detailData ? `${detailData.teacherName} · ${formatDateTimeShort(detailData.startTime)}` : ''"
    >
      <div v-if="loadingDetail" class="space-y-3">
        <div class="h-28 animate-pulse rounded-2xl bg-paper-elevated" />
        <div v-for="n in 3" :key="n" class="h-14 animate-pulse rounded-xl bg-paper-elevated" />
      </div>

      <div v-else-if="detailData" class="space-y-6">
        <!-- 顶部柔光课次通行卡 -->
        <div
          class="relative overflow-hidden rounded-[22px] border border-line-hair bg-gradient-to-br from-[#faf3e8] via-[#f6efe6] to-[#efe7dc] p-5 dark:from-[#2b231c] dark:via-[#221f1b] dark:to-[#1c1a17]"
        >
          <div class="relative flex items-start justify-between gap-3">
            <div class="min-w-0 space-y-1.5">
              <div class="text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
                课次编号 · {{ detailData.scheduleNo }}
              </div>
              <div class="num-tabular font-serif text-lg font-extrabold tracking-tight text-ink">
                {{ formatDateTimeShort(detailData.startTime) }} ~ {{ parseTime(detailData.endTime)?.format('HH:mm') ?? '' }}
              </div>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                <span>主讲 · {{ detailData.teacherName }}</span>
                <span class="text-ink-3">·</span>
                <span>{{ detailData.location || '教室未指定' }}</span>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1.5 rounded-full border border-line-hair bg-card/85 px-2.5 py-1 shadow-2xs">
              <JTaskStatusIcon
                :status="
                  detailData.status === 3
                    ? 'done'
                    : detailData.status === 2
                      ? 'running'
                      : detailData.status === 4
                        ? 'failed'
                        : 'pending'
                "
                :size="16"
              />
              <span class="text-xs font-semibold text-ink">
                {{ getScheduleStatus(detailData.status).label }}
              </span>
            </div>
          </div>
        </div>

        <!-- 快捷流转操作带 -->
        <div class="flex flex-wrap gap-2">
          <JButton v-if="detailData.status === 1" size="sm" @click="handleStart(detailData.id)">
            <Play class="h-3.5 w-3.5" /> 开始上课
          </JButton>
          <JButton v-if="detailData.status === 2" size="sm" @click="handleComplete(detailData.id)">
            <CheckCircle2 class="h-3.5 w-3.5" /> 结束结课
          </JButton>
          <JButton
            v-if="detailData.status === 1 || detailData.status === 5"
            variant="secondary"
            size="sm"
            @click="openReschedule(detailData)"
          >
            <RefreshCw class="h-3.5 w-3.5" /> 调课
          </JButton>
          <JButton
            v-if="detailData.status === 1"
            variant="danger"
            size="sm"
            @click="handleCancel(detailData.id)"
          >
            <XCircle class="h-3.5 w-3.5" /> 取消排课
          </JButton>
          <JButton
            v-if="detailData.status === 4"
            variant="soft"
            size="sm"
            @click="openMakeup(detailData)"
          >
            安排补课
          </JButton>
          <JButton
            v-if="detailData.status !== 4"
            :variant="(detailData as any).homework ? 'secondary' : 'soft'"
            size="sm"
            @click="openScheduleHomework(detailData)"
          >
            <BookOpen class="h-3.5 w-3.5" /> {{ (detailData as any).homework ? '编辑本节作业' : '布置作业' }}
          </JButton>
        </div>

        <!-- 本课次已布置作业状态条 -->
        <div
          v-if="(detailData as any).homework"
          class="flex items-center justify-between gap-3 rounded-2xl border-l-[3px] border-l-emerald-500 bg-emerald-50/70 px-4 py-3 text-xs dark:bg-emerald-950/30"
        >
          <div class="min-w-0">
            <div class="truncate font-bold text-emerald-900 dark:text-emerald-200">
              已布置：{{ (detailData as any).homework.title }}
            </div>
            <div class="num-tabular mt-0.5 text-[11px] text-emerald-700/85 dark:text-emerald-300/80">
              已提交 {{ (detailData as any).homework.submittedCount ?? 0 }}/{{ (detailData as any).homework.studentCount ?? 0 }}
              · 已批改 {{ (detailData as any).homework.reviewedCount ?? 0 }}
            </div>
          </div>
          <JBadge tone="green">不可重复布置</JBadge>
        </div>

        <!-- 学员签到名单 -->
        <section class="space-y-3">
          <div class="sheet-section-head">
            <span>上课学员与签到 · {{ detailData.studentDetails?.length ?? 0 }} 人</span>
          </div>
          <div v-if="detailData.studentDetails?.length" class="space-y-2">
            <div
              v-for="st in detailData.studentDetails"
              :key="st.studentId"
              class="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-paper/70 px-3.5 py-2.5 text-xs transition-colors hover:bg-paper-elevated/80"
            >
              <div class="flex items-center gap-2.5">
                <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent">
                  {{ (st.realName || '学').charAt(0) }}
                </div>
                <div>
                  <div class="font-bold text-ink">{{ st.realName }}</div>
                  <div class="num-tabular text-[11px] text-ink-3">
                    {{ st.signInTime ? `签到 ${formatDateTimeShort(st.signInTime)}` : '尚未签到' }}
                  </div>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <JBadge :tone="getAttendanceStatus(st.attendanceStatus).tone" dot>
                  {{ getAttendanceStatus(st.attendanceStatus).label }}
                </JBadge>
                <JBadge
                  v-if="(st.attendanceStatus === 1 || st.attendanceStatus === 2) && getSignInType(st.signInType, st.signInTypeName)"
                  :tone="getSignInType(st.signInType, st.signInTypeName)!.tone"
                >
                  {{ getSignInType(st.signInType, st.signInTypeName)!.label }}
                </JBadge>
                <JButton
                  v-if="st.attendanceStatus === 0 && detailData.status !== 4"
                  size="xs"
                  variant="soft"
                  @click="handleQuickSign(detailData.id, st.studentId, st.realName)"
                >
                  代签
                </JButton>
                <JBadge v-if="(st as any).feedbackId" tone="green">
                  ★{{ (st as any).feedbackRating ?? 5 }}{{ (st as any).feedbackHasFlower ? ' 🌸' : '' }}
                </JBadge>
                <JButton
                  size="xs"
                  :variant="(st as any).feedbackId ? 'secondary' : 'ghost'"
                  @click="openFeedback(detailData.id, st.studentId, st.realName)"
                >
                  {{ (st as any).feedbackId ? '编辑反馈' : '课后反馈' }}
                </JButton>
              </div>
            </div>
          </div>
          <JEmpty v-else compact title="暂未关联学员" />
        </section>

        <!-- 变更审计时间线 -->
        <section v-if="detailData.changeLogs?.length" class="space-y-3">
          <div class="sheet-section-head">
            <span>变更审计记录</span>
          </div>
          <div class="relative space-y-3 pl-4 before:absolute before:top-1.5 before:bottom-1.5 before:left-1.5 before:w-px before:bg-line-weak">
            <div
              v-for="(log, idx) in detailData.changeLogs"
              :key="idx"
              class="relative text-xs"
            >
              <span class="absolute top-1.5 -left-[13px] h-2 w-2 rounded-full bg-accent ring-4 ring-card" />
              <div class="flex items-center justify-between gap-2">
                <span class="font-semibold text-ink">{{ log.changeTypeName }}</span>
                <span class="num-tabular text-[11px] text-ink-3">{{ formatDateTimeShort(log.createdTime) }}</span>
              </div>
              <div v-if="log.reason" class="mt-0.5 text-ink-2">{{ log.reason }}</div>
            </div>
          </div>
        </section>
      </div>
    </JDrawer>

    <!-- 新建排课抽屉 -->
    <JDrawer v-model:open="createOpen" title="新建排课" subtitle="系统自动校验老师同日时段是否冲突" width="max-w-lg">
      <div class="space-y-6">
        <section class="space-y-4">
          <div class="sheet-section-head"><span>课程与师资</span></div>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <JFormField label="选择课程" required>
              <JSelect v-model="createForm.courseId" :options="courseSelectOptions" searchable placeholder="搜索并选择课程" />
            </JFormField>
            <JFormField label="任课老师" required>
              <JSelect
                v-model="createForm.teacherId"
                :options="teacherSelectOptions"
                :disabled="!userStore.isAdmin && !!selfTeacherId"
                searchable
                placeholder="选择任课老师"
              />
            </JFormField>
          </div>
        </section>

        <section class="space-y-4">
          <div class="sheet-section-head"><span>上课时间与地点</span></div>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <JFormField label="上课日期" required>
              <JDatePicker v-model="createForm.date" placeholder="选择上课日期" />
            </JFormField>
            <JFormField label="教室 / 地点">
              <JInput v-model="createForm.location" placeholder="如：302 钢琴室 / 线上腾讯会议" />
            </JFormField>
          </div>
          <JFormField label="开始时间（拨动刻度尺）" required>
            <JTimeRuler v-model="createForm.startClock" />
          </JFormField>
          <JFormField
            label="结束时间（拨动刻度尺）"
            :hint="selectedCourseDuration ? `已按课程时长 ${selectedCourseDuration} 分钟自动推算` : '选课后随开始时间自动推算'"
            required
          >
            <JTimeRuler v-model="createForm.endClock" @update:model-value="hasCustomEndClock = true" />
          </JFormField>

          <div
            v-if="createConflictWarning"
            class="flex items-center gap-2.5 rounded-2xl border-l-[3px] border-l-sk-red bg-sk-red-face/90 px-3.5 py-2.5 text-xs font-medium text-sk-red"
          >
            <AlertTriangle class="h-4 w-4 shrink-0" />
            <span>{{ createConflictWarning }}</span>
          </div>
        </section>

        <section class="space-y-4">
          <div class="sheet-section-head"><span>上课学员与备注</span></div>
          <JFormField label="选择上课学员">
            <JAvatarStackPicker v-model="createForm.studentIds" :options="studentPickerOptions" empty-text="未选择学员" search-placeholder="搜索学员姓名或学号…" />
          </JFormField>
          <JFormField label="课前备注">
            <JTextarea v-model="createForm.remark" :rows="2" placeholder="可选填写课前提醒或教材准备" />
          </JFormField>
        </section>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="createOpen = false">取消</JButton>
        <JButton :loading="creating" @click="submitCreate">确认排课</JButton>
      </template>
    </JDrawer>

    <!-- 调课弹窗 -->
    <JDialog v-model:open="rescheduleOpen" title="调整上课时间" subtitle="调课后将自动记录变更审计并通知相关人员" width="max-w-lg">
      <div class="space-y-5">
        <!-- 实时前后时段对比卡 -->
        <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl bg-paper/85 px-4 py-3.5">
          <div class="min-w-0">
            <div class="text-[11px] font-medium text-ink-3">原定时间</div>
            <div class="num-tabular mt-0.5 truncate text-xs font-bold text-ink-2 line-through decoration-ink-3/50">
              {{ rescheduleForm.origDate }}
            </div>
            <div class="num-tabular text-[11px] text-ink-3">{{ rescheduleForm.origRange }}</div>
          </div>
          <div class="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-accent">
            <RefreshCw class="h-3.5 w-3.5" />
          </div>
          <div class="min-w-0 text-right">
            <div class="text-[11px] font-semibold text-accent">调整后</div>
            <div class="num-tabular mt-0.5 truncate text-xs font-bold text-ink">
              {{ rescheduleForm.date }}
            </div>
            <div class="num-tabular text-[11px] font-semibold text-accent">
              {{ rescheduleForm.startClock }} ~ {{ rescheduleForm.endClock }}
            </div>
          </div>
        </div>

        <section class="space-y-4">
          <div class="sheet-section-head"><span>新时段与教室</span></div>
          <JFormField label="新日期" required>
            <JDatePicker v-model="rescheduleForm.date" placeholder="选择新日期" />
          </JFormField>
          <JFormField label="新开始时间" required>
            <JTimeRuler v-model="rescheduleForm.startClock" />
          </JFormField>
          <JFormField label="新结束时间" required>
            <JTimeRuler v-model="rescheduleForm.endClock" />
          </JFormField>
          <JFormField label="新地点">
            <JInput v-model="rescheduleForm.location" placeholder="留空表示保持原地点" />
          </JFormField>
        </section>

        <section class="space-y-3">
          <div class="sheet-section-head"><span>变更说明</span></div>
          <JFormField label="调课原因" required>
            <JTextarea v-model="rescheduleForm.reason" :rows="2" placeholder="请简述调课原因，将同步通知师生与家长" />
          </JFormField>
        </section>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="rescheduleOpen = false">取消</JButton>
        <JButton :loading="rescheduling" @click="submitReschedule">确认调课</JButton>
      </template>
    </JDialog>

    <!-- 教务工具箱抽屉：请假审批 / 调课记录 / 周期规则 -->
    <JDrawer
      v-model:open="toolboxOpen"
      title="排课教务工具箱"
      subtitle="集中处理请假审批、追溯调课记录与管理周期排课规则"
      width="max-w-xl"
    >
      <div class="space-y-4">
        <JTabs
          v-model="toolboxTab"
          :items="[
            { value: 'leave', label: pendingLeaveCount > 0 ? `请假审批 (${pendingLeaveCount})` : '请假审批' },
            { value: 'reschedule', label: rescheduleRes?.items?.length ? `调课记录 (${rescheduleRes.items.length})` : '调课记录' },
            { value: 'rules', label: rulesList?.length ? `周期规则 (${rulesList.length})` : '周期规则' }
          ]"
        />

        <!-- Tab 1: 请假审批 -->
        <div v-if="toolboxTab === 'leave'" class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-hair bg-paper/65 px-3 py-2">
            <div class="flex items-center gap-1">
              <button
                v-for="tab in [
                  { key: 'all', label: `全部 ${leaveRes?.items?.length ?? 0}` },
                  { key: 'pending', label: `待审批 ${pendingLeaveCount}` },
                  { key: 'handled', label: '已处理' }
                ]"
                :key="tab.key"
                type="button"
                class="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors"
                :class="
                  leaveFilter === tab.key
                    ? 'bg-card font-semibold text-ink shadow-2xs ring-1 ring-line-weak'
                    : 'text-ink-3 hover:text-ink'
                "
                @click="leaveFilter = tab.key as 'all' | 'pending' | 'handled'"
              >
                {{ tab.label }}
              </button>
            </div>
            <span v-if="pendingLeaveCount > 0" class="text-[11px] font-medium text-amber-600 dark:text-amber-300">
              有 {{ pendingLeaveCount }} 条待处理
            </span>
          </div>

          <div v-if="leaveLoading" class="space-y-2.5">
            <div v-for="n in 3" :key="n" class="h-28 animate-pulse rounded-2xl border border-line-hair bg-paper/70" />
          </div>

          <div v-else-if="filteredLeaves.length" class="space-y-3">
            <div
              v-for="lv in filteredLeaves"
              :key="lv.id"
              class="overflow-hidden rounded-2xl border border-line-weak bg-card p-4 text-xs shadow-2xs transition-colors hover:border-line"
            >
              <!-- 头部：学员头像 + 姓名 + 课程 + 状态 -->
              <div class="flex items-start justify-between gap-3">
                <div class="flex min-w-0 items-center gap-2.5">
                  <JAvatar :name="lv.studentName" size="sm" tone="sky" fallback="学" />
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="truncate text-[13px] font-bold text-ink">
                        {{ lv.studentName || `学员 #${lv.studentId}` }}
                      </span>
                      <span
                        v-if="getLeaveCourseName(lv)"
                        class="inline-flex items-center gap-1 rounded-md bg-paper px-1.5 py-0.5 text-[11px] font-medium text-ink-2"
                      >
                        <BookOpen class="h-3 w-3 text-ink-3" />
                        {{ getLeaveCourseName(lv) }}
                      </span>
                    </div>
                    <div class="num-tabular mt-0.5 text-[11px] text-ink-3">
                      申请时间：{{ lv.createdTime ? formatDateTimeShort(lv.createdTime) : '-' }}
                    </div>
                  </div>
                </div>
                <JBadge :tone="getLeaveStatusMeta(lv.status).tone" dot>
                  {{ getLeaveStatusMeta(lv.status).label }}
                </JBadge>
              </div>

              <!-- 课次时间 & 请假原因 -->
              <div class="mt-3 space-y-2 rounded-xl bg-paper/70 px-3 py-2.5">
                <div class="flex items-center gap-2 text-[12px]">
                  <Clock class="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span class="text-ink-3">请假课次</span>
                  <span class="num-tabular font-semibold text-ink">
                    {{ lv.scheduleStartTime ? formatDateTimeShort(lv.scheduleStartTime) : `课次 #${lv.scheduleId}` }}
                  </span>
                </div>
                <div class="flex items-start gap-2 text-[12px] leading-relaxed">
                  <span class="shrink-0 text-ink-3">请假原因</span>
                  <span class="text-ink-2">{{ lv.reason || '未填写请假原因' }}</span>
                </div>
                <div
                  v-if="lv.approveRemark"
                  class="flex items-start gap-2 border-t border-line-hair pt-2 text-[11.5px]"
                >
                  <span class="shrink-0 text-ink-3">审批备注</span>
                  <span class="text-ink-2">{{ lv.approveRemark }}</span>
                </div>
              </div>

              <!-- 待审批操作 -->
              <div v-if="Number(lv.status) === 1" class="mt-3 flex items-center justify-end gap-2">
                <JButton size="xs" variant="secondary" @click="handleApproveLeave(lv.id, false)">
                  <XCircle class="h-3.5 w-3.5" />
                  驳回
                </JButton>
                <JButton size="xs" variant="primary" @click="handleApproveLeave(lv.id, true)">
                  <CheckCircle2 class="h-3.5 w-3.5" />
                  同意请假
                </JButton>
              </div>
            </div>
          </div>

          <JEmpty
            v-else
            compact
            :title="leaveFilter === 'pending' ? '当前没有待审批的请假' : '暂无请假申请'"
          />
        </div>

        <!-- Tab 2: 调课记录 -->
        <div v-else-if="toolboxTab === 'reschedule'" class="space-y-3">
          <div class="flex items-center justify-between rounded-xl border border-line-hair bg-paper/65 px-3.5 py-2 text-xs">
            <span class="text-ink-2">
              共 <strong class="num-tabular text-ink">{{ rescheduleRes?.items?.length ?? 0 }}</strong> 条调课记录
            </span>
            <span class="text-[11px] text-ink-3">按操作时间倒序</span>
          </div>

          <div v-if="rescheduleLoading" class="space-y-2.5">
            <div v-for="n in 3" :key="n" class="h-32 animate-pulse rounded-2xl border border-line-hair bg-paper/70" />
          </div>

          <div v-else-if="rescheduleRes?.items?.length" class="space-y-3">
            <div
              v-for="rec in rescheduleRes.items"
              :key="rec.id"
              class="overflow-hidden rounded-2xl border border-line-weak bg-card p-4 text-xs shadow-2xs transition-colors hover:border-line"
            >
              <!-- 头部：课程名 + 课次编号 + 操作时间 -->
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="truncate text-[13px] font-bold text-ink">
                      {{ rec.courseName || `调课 #${rec.id}` }}
                    </span>
                    <span
                      v-if="rec.scheduleNo"
                      class="num-tabular rounded-md bg-paper px-1.5 py-0.5 font-mono text-[10.5px] text-ink-3"
                    >
                      {{ rec.scheduleNo }}
                    </span>
                  </div>
                  <div class="mt-1 flex items-center gap-1.5 text-[11px] text-ink-3">
                    <JAvatar :name="rec.operatorName" size="sm" tone="warm" fallback="教" class="!h-4.5 !w-4.5 !text-[10px]" />
                    <span>{{ rec.operatorName || '教务操作' }}</span>
                    <span>·</span>
                    <span class="num-tabular">{{ formatDateTimeShort(rec.createdTime) }}</span>
                  </div>
                </div>
                <JBadge tone="accent">已调课</JBadge>
              </div>

              <!-- 调课前后时间与地点对比 -->
              <div class="mt-3 grid grid-cols-1 gap-2 rounded-xl bg-paper/75 p-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                <div class="min-w-0 space-y-1">
                  <div class="text-[10.5px] font-semibold uppercase tracking-wide text-ink-3">原定时间</div>
                  <div class="num-tabular text-[12px] text-ink-3 line-through">
                    {{ formatSlotBrief(rec.oldStartTime, rec.oldEndTime) }}
                  </div>
                  <div v-if="rec.oldLocation" class="flex items-center gap-1 truncate text-[11px] text-ink-3">
                    <MapPin class="h-3 w-3 shrink-0" />
                    <span class="truncate">{{ rec.oldLocation }}</span>
                  </div>
                </div>

                <div class="flex items-center justify-center text-accent">
                  <ArrowRight class="h-4 w-4 rotate-90 sm:rotate-0" />
                </div>

                <div class="min-w-0 space-y-1">
                  <div class="text-[10.5px] font-semibold uppercase tracking-wide text-accent">调整后时间</div>
                  <div class="num-tabular text-[12px] font-bold text-ink">
                    {{ formatSlotBrief(rec.newStartTime, rec.newEndTime) }}
                  </div>
                  <div v-if="rec.newLocation" class="flex items-center gap-1 truncate text-[11px] text-ink-2">
                    <MapPin class="h-3 w-3 shrink-0 text-accent" />
                    <span class="truncate">{{ rec.newLocation }}</span>
                  </div>
                </div>
              </div>

              <!-- 调课原因 -->
              <div class="mt-2.5 flex items-start gap-2 text-[12px] leading-relaxed">
                <span class="shrink-0 text-ink-3">调课原因</span>
                <span class="text-ink-2">{{ rec.reason || '未说明原因' }}</span>
              </div>
            </div>
          </div>

          <JEmpty v-else compact title="暂无调课记录" />
        </div>

        <!-- Tab 3: 周期规则 -->
        <div v-else class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-hair bg-paper/65 px-3.5 py-2.5">
            <div class="text-xs text-ink-2">
              共 <strong class="num-tabular text-ink">{{ rulesList?.length ?? 0 }}</strong> 条规则
              <span v-if="rulesList?.length" class="ml-1 text-ink-3">（启用中 {{ activeRuleCount }}）</span>
            </div>
            <div class="flex items-center gap-2">
              <JButton size="xs" variant="primary" @click="openRuleDialog()">
                <Plus class="h-3.5 w-3.5" />
                新增规则
              </JButton>
              <JButton size="xs" variant="secondary" :loading="generatingRules" @click="handleGenerateFromRules">
                <RefreshCw class="h-3.5 w-3.5" />
                生成排课
              </JButton>
            </div>
          </div>

          <div v-if="rulesLoading" class="space-y-2.5">
            <div v-for="n in 3" :key="n" class="h-28 animate-pulse rounded-2xl border border-line-hair bg-paper/70" />
          </div>

          <div v-else-if="rulesList?.length" class="space-y-3">
            <div
              v-for="(rule, rIdx) in rulesList"
              :key="String(rule.id ?? rIdx)"
              class="overflow-hidden rounded-2xl border border-line-weak bg-card p-4 text-xs shadow-2xs transition-colors hover:border-line"
            >
              <!-- 头部：课程名 + 启用状态 + 编辑/删除 -->
              <div class="flex items-start justify-between gap-2">
                <div class="flex min-w-0 flex-wrap items-center gap-2">
                  <span class="truncate text-[13.5px] font-bold text-ink">
                    {{ rule.courseName || `规则 #${rule.id}` }}
                  </span>
                  <JBadge :tone="Number(rule.status ?? 1) === 1 ? 'green' : 'neutral'" dot>
                    {{ Number(rule.status ?? 1) === 1 ? '启用中' : '已停用' }}
                  </JBadge>
                </div>
                <div class="flex shrink-0 items-center gap-1">
                  <JButton v-if="rule.id" size="xs" variant="ghost" @click="openRuleDialog(rule)">
                    编辑
                  </JButton>
                  <JButton v-if="rule.id" size="xs" variant="ghost" class="text-sk-red" @click="handleDeleteRule(Number(rule.id))">
                    删除
                  </JButton>
                </div>
              </div>

              <!-- 周期频率 + 星期胶囊 + 上课时段 -->
              <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span class="inline-flex items-center gap-1 rounded-lg bg-accent-soft px-2 py-1 text-[11.5px] font-semibold text-accent">
                  <Clock class="h-3 w-3" />
                  <span class="num-tabular">{{ rule.startTime || '--:--' }} – {{ rule.endTime || '--:--' }}</span>
                </span>
                <template v-if="Number(rule.repeatType ?? 2) === 2 && getRuleWeekdayLabels(rule).length">
                  <span
                    v-for="wd in getRuleWeekdayLabels(rule)"
                    :key="wd"
                    class="rounded-lg border border-line-weak bg-paper px-2 py-0.5 text-[11px] font-medium text-ink-2"
                  >
                    {{ wd }}
                  </span>
                </template>
                <span
                  v-else
                  class="rounded-lg border border-line-weak bg-paper px-2 py-0.5 text-[11px] font-medium text-ink-2"
                >
                  {{ formatRuleRepeat(rule) }}
                </span>
              </div>

              <!-- 生效区间 + 地点 + 备注 -->
              <div class="mt-3 space-y-1.5 rounded-xl bg-paper/65 px-3 py-2.5 text-[11.5px] text-ink-2">
                <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span class="inline-flex items-center gap-1.5">
                    <CalendarDays class="h-3.5 w-3.5 text-ink-3" />
                    <span class="text-ink-3">生效期</span>
                    <span class="num-tabular font-medium text-ink">{{ formatRuleDateRange(rule) || '未设置' }}</span>
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <MapPin class="h-3.5 w-3.5 text-ink-3" />
                    <span>{{ rule.location || '沿用课程默认地点' }}</span>
                  </span>
                </div>
                <div v-if="rule.remark" class="border-t border-line-hair pt-1.5 text-ink-3">
                  备注：{{ rule.remark }}
                </div>
              </div>
            </div>
          </div>

          <JEmpty
            v-else
            compact
            title="暂无周期排课规则"
            description="点击上方「新增规则」创建固定周期排课模板"
          />
        </div>
      </div>
    </JDrawer>

    <!-- 新增 / 编辑周期排课规则弹窗 -->
    <JDialog
      v-model:open="ruleDialogOpen"
      :title="ruleForm.id ? '编辑周期排课规则' : '新增周期排课规则'"
      subtitle="配置完成后可点击「按现有规则生成排课」自动批量排课（默认带入课程下启用学员）"
      width="max-w-lg"
    >
      <div class="space-y-4">
        <JFormField label="课程" required>
          <JSelect v-model="ruleForm.courseId" :options="courseSelectOptions" searchable placeholder="搜索并选择课程" />
        </JFormField>

        <JFormField label="重复周期" required>
          <JSelect v-model="ruleForm.repeatType" :options="repeatTypeOptions" />
        </JFormField>

        <JFormField v-if="ruleForm.repeatType === 2" label="上课星期" required>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="wd in weekdayOptions"
              :key="wd.value"
              type="button"
              class="rounded-full border px-3 py-1.5 text-xs font-medium transition-colors"
              :class="
                ruleForm.weekdays.includes(wd.value)
                  ? 'border-accent bg-accent text-white'
                  : 'border-line-weak bg-paper text-ink-2 hover:border-accent/40 hover:text-ink'
              "
              @click="toggleRuleWeekday(wd.value)"
            >
              {{ wd.label }}
            </button>
          </div>
        </JFormField>

        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <JFormField label="生效开始日期" required>
            <JDatePicker v-model="ruleForm.startDate" placeholder="选择开始日期" />
          </JFormField>
          <JFormField label="生效结束日期" required>
            <JDatePicker v-model="ruleForm.endDate" :min="ruleForm.startDate" placeholder="选择结束日期" />
          </JFormField>
        </div>

        <JFormField label="开始时间" required>
          <JTimeRuler v-model="ruleForm.startTime" />
        </JFormField>
        <JFormField label="结束时间" required>
          <JTimeRuler v-model="ruleForm.endTime" />
        </JFormField>

        <JFormField label="上课地点">
          <JInput v-model="ruleForm.location" placeholder="可选，如：302 钢琴室 / 线上腾讯会议" />
        </JFormField>

        <JFormField label="备注">
          <JTextarea v-model="ruleForm.remark" :rows="2" placeholder="可选，将同步写入按该规则生成的课次备注" />
        </JFormField>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="ruleDialogOpen = false">取消</JButton>
        <JButton variant="primary" :loading="ruleSaving" @click="handleSaveRule">
          {{ ruleForm.id ? '保存修改' : '保存规则' }}
        </JButton>
      </template>
    </JDialog>

    <!-- 课后学习反馈弹窗 -->
    <JDialog
      v-model:open="feedbackOpen"
      :title="`${feedbackForm.id ? '编辑' : '发送'}课后学习反馈 · ${feedbackForm.studentName}`"
      subtitle="保存后将同步展示在家长端课次详情与学员档案中"
      width="max-w-lg"
    >
      <div class="space-y-5">
        <!-- 星级评分 + 醒目小红花荣誉条 -->
        <div
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5 transition-colors"
          :class="feedbackForm.hasFlower ? 'bg-rose-50/85 dark:bg-rose-950/30' : 'bg-paper/85'"
        >
          <div class="space-y-1">
            <div class="text-[11px] font-semibold tracking-wide text-ink-3">本节课堂星级</div>
            <div class="flex items-center gap-2.5">
              <JStarRating v-model="feedbackForm.rating" :size="26" />
              <span class="rounded-full bg-amber-100/90 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                {{ feedbackStarLabels[feedbackForm.rating] || '表现良好' }}
              </span>
            </div>
          </div>

          <button
            type="button"
            class="inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-extrabold transition-all duration-200 active:scale-95"
            :class="feedbackForm.hasFlower
              ? 'border-rose-500 bg-gradient-to-r from-rose-500 to-red-500 text-white shadow-md shadow-rose-500/25'
              : 'border-rose-300/80 bg-white/80 text-rose-600 hover:border-rose-400 hover:bg-rose-50 dark:bg-card'"
            @click="feedbackForm.hasFlower = !feedbackForm.hasFlower"
          >
            <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="6.2" r="3.4" :fill="feedbackForm.hasFlower ? '#fff1f2' : '#f43f5e'" />
              <circle cx="17.5" cy="10.2" r="3.4" :fill="feedbackForm.hasFlower ? '#fff1f2' : '#f43f5e'" />
              <circle cx="15.4" cy="16.6" r="3.4" :fill="feedbackForm.hasFlower ? '#fff1f2' : '#f43f5e'" />
              <circle cx="8.6" cy="16.6" r="3.4" :fill="feedbackForm.hasFlower ? '#fff1f2' : '#f43f5e'" />
              <circle cx="6.5" cy="10.2" r="3.4" :fill="feedbackForm.hasFlower ? '#fff1f2' : '#f43f5e'" />
              <circle cx="12" cy="12" r="2.7" fill="#facc15" />
            </svg>
            <span>{{ feedbackForm.hasFlower ? '已送小红花' : '送一朵小红花' }}</span>
          </button>
        </div>

        <section class="space-y-4">
          <div class="sheet-section-head"><span>课堂表现与总结</span></div>
          <JFormField label="课堂亮点">
            <JInput v-model="feedbackForm.performance" placeholder="例如：听讲非常专注，互动积极，例题举一反三能力强" />
          </JFormField>
          <JFormField label="本节学习总结" required>
            <JTextarea v-model="feedbackForm.summary" :rows="3" placeholder="记录本节课核心知识点掌握情况、练习正确率与进步之处…" />
          </JFormField>
        </section>

        <section class="space-y-3">
          <div class="sheet-section-head"><span>后续跟进（选填）</span></div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <JFormField label="薄弱环节 / 需加强">
              <JTextarea v-model="feedbackForm.weakness" :rows="2" placeholder="如：审题易遗漏隐含条件" />
            </JFormField>
            <JFormField label="下节计划 / 家长配合">
              <JTextarea v-model="feedbackForm.nextPlan" :rows="2" placeholder="如：课后复习错题本第 3 题" />
            </JFormField>
          </div>
        </section>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="feedbackOpen = false">取消</JButton>
        <JButton :loading="feedbackSaving" @click="submitFeedback">{{ feedbackForm.id ? '更新反馈' : '发送反馈' }}</JButton>
      </template>
    </JDialog>

    <!-- 课次快捷布置作业抽屉 -->
    <JDrawer
      v-model:open="hwOpen"
      :title="hwForm.id ? '编辑本节课作业' : '布置本节课作业'"
      subtitle="支持上传文档、图片与音视频，提交后自动派发给本节课全部学员"
      width="max-w-xl"
    >
      <div class="space-y-6">
        <!-- 柔光作业单头卡 -->
        <div
          class="relative overflow-hidden rounded-[22px] border border-line-hair bg-gradient-to-br from-[#faf3e8] via-[#f6efe6] to-[#efe7dc] p-5 dark:from-[#2b231c] dark:via-[#221f1b] dark:to-[#1c1a17]"
        >
          <div class="relative flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="text-[11px] font-semibold tracking-wider text-accent">
                本节课作业单
              </div>
              <div class="mt-1 truncate font-serif text-lg font-extrabold text-ink">
                {{ hwForm.title || hwForm.courseName || '本节课作业' }}
              </div>
              <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                <span class="inline-flex items-center gap-1">
                  <BookOpen class="h-3.5 w-3.5 text-accent" /> {{ hwForm.courseName || '当前课次' }}
                </span>
                <span v-if="hwForm.timeRange" class="num-tabular inline-flex items-center gap-1">
                  <Clock class="h-3.5 w-3.5 text-accent" /> {{ hwForm.timeRange }}
                </span>
                <span class="num-tabular inline-flex items-center gap-1">
                  <Users class="h-3.5 w-3.5 text-accent" /> {{ hwForm.studentCount }} 位学员
                </span>
              </div>
            </div>
            <JBadge :tone="hwForm.id ? 'blue' : 'accent'">
              {{ hwForm.id ? '编辑中' : '首次布置' }}
            </JBadge>
          </div>
        </div>

        <section class="space-y-4">
          <div class="sheet-section-head"><span>作业设定</span></div>
          <JFormField label="作业标题" required>
            <JInput v-model="hwForm.title" placeholder="例如：第五讲课后巩固练习" />
          </JFormField>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <JFormField label="截止日期">
              <JDatePicker v-model="hwForm.deadlineDate" clearable placeholder="可选截止日期" />
            </JFormField>
            <JFormField label="满分分值">
              <JInput v-model="hwForm.maxScore" type="number" placeholder="默认 100" />
            </JFormField>
          </div>
        </section>

        <section class="space-y-3">
          <div class="sheet-section-head"><span>作业要求与说明</span></div>
          <JFormField label="具体内容与提交要求">
            <JTextarea v-model="hwForm.content" :rows="4" placeholder="填写练习题号、预习要点、提交格式或注意事项…" />
          </JFormField>
        </section>

        <section class="space-y-3">
          <div class="sheet-section-head">
            <span>附带资料与讲义</span>
            <span class="ml-auto text-[11px] font-normal tracking-normal text-ink-3 normal-case">
              {{ hwForm.files.length ? `已上传 ${hwForm.files.length} 份` : '小程序端同步展示' }}
            </span>
          </div>
          <JFileUploader v-model="hwForm.files" biz-type="homework" />
        </section>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="hwOpen = false">取消</JButton>
        <JButton :loading="hwSaving" @click="submitScheduleHomework">{{ hwForm.id ? '保存作业修改' : '确认布置' }}</JButton>
      </template>
    </JDrawer>

    <!-- 安排补课抽屉 -->
    <JDrawer v-model:open="makeupOpen" title="安排补课" :subtitle="makeupForm.courseName || '选择补课学员与时段'" width="max-w-md">
      <div class="space-y-4">
        <JFormField label="补课学员" required>
          <JSelect
            v-model="makeupForm.studentId"
            :options="makeupStudentOptions"
            placeholder="请选择补课学员"
          />
        </JFormField>
        <JFormField label="补课日期" required>
          <JDatePicker v-model="makeupForm.date" placeholder="选择补课日期" />
        </JFormField>
        <JFormField label="开始时间" required>
          <JTimeRuler v-model="makeupForm.startClock" />
        </JFormField>
        <JFormField label="结束时间" required>
          <JTimeRuler v-model="makeupForm.endClock" />
        </JFormField>
        <JFormField label="补课原因">
          <JInput v-model="makeupForm.reason" placeholder="例如：请假补课 / 调休补课" />
        </JFormField>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="makeupOpen = false">取消</JButton>
        <JButton :loading="makeupSaving" @click="submitMakeup">确认安排补课</JButton>
      </template>
    </JDrawer>

    <SignInTimeDialog
      v-model:open="quickSignOpen"
      :student-name="quickSignTarget?.studentName || '学员'"
      :course-name="detailData?.courseName"
      :schedule-start-time="detailData?.startTime"
      :schedule-end-time="detailData?.endTime"
      status-label="老师代签"
      :loading="quickSignSubmitting"
      @confirm="confirmQuickSign"
    />
  </div>
</template>