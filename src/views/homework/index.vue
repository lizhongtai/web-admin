<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import dayjs from 'dayjs'
import {
  Plus,
  Search,
  ClipboardCheck,
  Trash2,
  Pencil,
  UserPlus,
  Download,
  BookOpen,
  CalendarDays,
  RotateCcw,
  RefreshCw,
  Play,
  Volume2,
  FileText,
  ExternalLink,
  ZoomIn,
  Maximize2,
  Image as ImageIcon,
  Check,
  Users,
  Clock
} from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JDatePicker from '@/components/ui/JDatePicker.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JAvatarStackPicker from '@/components/ui/JAvatarStackPicker.vue'
import JTextarea from '@/components/ui/JTextarea.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatar from '@/components/ui/JAvatar.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JDialog from '@/components/ui/JDialog.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JStarRating from '@/components/ui/JStarRating.vue'
import JSignaturePad from '@/components/ui/JSignaturePad.vue'
import JRichEditor from '@/components/ui/JRichEditor.vue'
import JFileUploader, { type UploadedAttachment } from '@/components/ui/JFileUploader.vue'
import JMediaLightbox from '@/components/ui/JMediaLightbox.vue'
import HomeworkProgressPopover from '@/components/homework/HomeworkProgressPopover.vue'
import {
  getHomeworks,
  getHomework,
  createHomework,
  updateHomework,
  assignHomework,
  getSubmissions,
  reviewSubmission,
  reviewStudentHomework,
  deleteHomework,
  type HomeworkSubmissionItem
} from '@/api/homework'
import { groupSubmissionFiles, type MediaPreviewItem } from '@/utils/media'
import { requestHomeworkExport } from '@/api/export'
import { getCourseOptions } from '@/api/course'
import { getSchedules } from '@/api/schedule'
import { getStudentOptions } from '@/api/student'
import { formatDate, formatDateTimeShort, formatDayWithWeek, formatTimeRange, toUtcIso } from '@/utils/date'
import { genderAvatarTone, toCourseSelectOptions } from '@/utils/selectOptions'
import { confirmAction, toast } from '@/composables/useToast'
import type { HomeworkItem, HomeworkStudentPreviewItem, ScheduleItem } from '@/types/api'

const queryClient = useQueryClient()
const page = ref(1)
const pageSize = ref(10)
const keyword = ref('')
const courseFilter = ref<string | number | undefined>(undefined)

const hasFilters = computed(() => Boolean(keyword.value.trim() || courseFilter.value !== undefined))
function resetFilters() {
  keyword.value = ''
  courseFilter.value = undefined
  page.value = 1
}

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

const courseSelectOptions = computed(() => toCourseSelectOptions(courseOpts.value))

const studentOptsMap = computed(() => {
  const m = new Map<number, { studentNo?: string; gender?: number }>()
  for (const s of studentOpts.value ?? []) {
    m.set(Number(s.id), { studentNo: s.studentNo, gender: s.gender })
  }
  return m
})

const studentPickerOptions = computed(() =>
  (studentOpts.value ?? []).map((s) => ({
    id: Number(s.id),
    label: s.realName,
    hint: s.studentNo || undefined,
    gender: s.gender
  }))
)

function hwStatusBadgeText(status: number): string {
  if (status >= 3) return '已批改'
  if (status >= 2) return '待批改'
  return '未提交'
}

function hwStatusBadgeTone(status: number): 'green' | 'yellow' | 'neutral' {
  if (status >= 3) return 'green'
  if (status >= 2) return 'yellow'
  return 'neutral'
}

function hwStudentMeta(stu: HomeworkStudentPreviewItem) {
  const rows: Array<{ label: string; value?: string | number | null }> = [
    { label: '作业状态', value: hwStatusBadgeText(stu.status) }
  ]
  if (stu.submitTime) {
    rows.push({ label: '提交时间', value: formatDateTimeShort(stu.submitTime) })
  }
  if (stu.status >= 2 && stu.isLate) {
    rows.push({ label: '提交标记', value: '迟交 / 补交' })
  }
  return rows
}

function lessonDateRangeText(start?: string | null, end?: string | null): string {
  if (!start) return ''
  return `${formatDayWithWeek(start)} ${formatTimeRange(start, end, '')}`.trim()
}

function scheduleStudentsSummary(s: ScheduleItem): string {
  const list = s.students ?? []
  if (!list.length) return s.studentCount ? `${s.studentCount} 位学员` : '暂未关联学员'
  const names = list.slice(0, 3).map((x) => x.realName).filter(Boolean).join('、')
  return list.length > 3 ? `${names} 等 ${list.length} 人` : `${names}（${list.length} 人）`
}

const { data: listRes, isLoading, isFetching, refetch } = useQuery({
  queryKey: ['homework', page, pageSize, keyword, courseFilter],
  queryFn: () =>
    getHomeworks({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value.trim() || undefined,
      courseId: courseFilter.value ? Number(courseFilter.value) : undefined
    })
})

async function handleRefresh() {
  await refetch()
  toast.success('已刷新')
}

// 布置/编辑作业抽屉
const createOpen = ref(false)
const saving = ref(false)
const loadingEditDetail = ref(false)
const editingId = ref<number | null>(null)
const scheduleKeyword = ref('')
const editingLessonInfo = ref<{
  courseName: string
  timeText: string
  teacherName: string
  studentCount?: number
} | null>(null)
const form = reactive({
  title: '',
  courseId: undefined as number | undefined,
  scheduleId: undefined as number | undefined,
  content: '',
  deadline: '',
  maxScore: 100,
  files: [] as UploadedAttachment[]
})

// 仅查询已上完(status=3)的课次，再过滤掉已布置作业的课次
const {
  data: completedSchedulesRes,
  isLoading: loadingCompletedSchedules,
  refetch: refetchCompletedSchedules
} = useQuery({
  queryKey: ['schedules', 'completed-for-homework'],
  enabled: computed(() => createOpen.value && !editingId.value),
  queryFn: () => getSchedules({ status: 3, desc: true, page: 1, pageSize: 100 })
})

const availableSchedules = computed<ScheduleItem[]>(() => {
  const list = (completedSchedulesRes.value?.items ?? []).filter(
    (s) => Number(s.status) === 3 && !s.homeworkId
  )
  const kw = scheduleKeyword.value.trim().toLowerCase()
  if (!kw) return list
  return list.filter((s) => {
    const timeText = lessonDateRangeText(s.startTime, s.endTime).toLowerCase()
    const stuNames = (s.students ?? []).map((x) => x.realName || '').join(' ').toLowerCase()
    return (
      (s.courseName || '').toLowerCase().includes(kw) ||
      (s.teacherName || '').toLowerCase().includes(kw) ||
      timeText.includes(kw) ||
      stuNames.includes(kw)
    )
  })
})

const selectedSchedule = computed<ScheduleItem | null>(() => {
  if (!form.scheduleId) return null
  return (completedSchedulesRes.value?.items ?? []).find((s) => s.id === form.scheduleId) ?? null
})

const selectedCourseName = computed(() => {
  if (editingId.value && editingLessonInfo.value?.courseName) return editingLessonInfo.value.courseName
  if (selectedSchedule.value?.courseName) return selectedSchedule.value.courseName
  if (!form.courseId) return ''
  return (courseOpts.value ?? []).find((c) => Number(c.id) === Number(form.courseId))?.courseName || ''
})

function pickSchedule(s: ScheduleItem) {
  form.scheduleId = s.id
  form.courseId = s.courseId
}

function openCreate() {
  editingId.value = null
  editingLessonInfo.value = null
  scheduleKeyword.value = ''
  form.title = ''
  form.courseId = undefined
  form.scheduleId = undefined
  form.content = ''
  form.deadline = dayjs().add(3, 'day').format('YYYY-MM-DD')
  form.maxScore = 100
  form.files = []
  createOpen.value = true
  nextTick(() => {
    refetchCompletedSchedules()
  })
}

async function openEdit(row: HomeworkItem) {
  editingId.value = row.id
  scheduleKeyword.value = ''
  form.title = row.title
  form.courseId = row.courseId
  form.scheduleId = row.scheduleId ?? undefined
  form.content = (row as HomeworkItem & { content?: string }).content || ''
  form.deadline = row.deadline ? formatDate(row.deadline, '') : ''
  form.maxScore = Number(row.maxScore ?? 100) || 100
  form.files = []
  editingLessonInfo.value = {
    courseName: row.courseName || '课程作业',
    timeText: lessonDateRangeText(row.scheduleStartTime, row.scheduleEndTime),
    teacherName: row.scheduleTeacherName || row.teacherName || '',
    studentCount: row.studentCount
  }
  createOpen.value = true
  loadingEditDetail.value = true
  try {
    const detail = await getHomework(row.id)
    if (editingId.value !== row.id) return
    if (detail) {
      form.content = detail.content ?? form.content
      form.scheduleId = detail.scheduleId ?? form.scheduleId
      if (detail.maxScore != null) form.maxScore = Number(detail.maxScore) || 100
      editingLessonInfo.value = {
        courseName: detail.courseName || editingLessonInfo.value?.courseName || '课程作业',
        timeText:
          lessonDateRangeText(detail.scheduleStartTime, detail.scheduleEndTime) ||
          editingLessonInfo.value?.timeText ||
          '',
        teacherName:
          detail.scheduleTeacherName ||
          detail.teacherName ||
          editingLessonInfo.value?.teacherName ||
          '',
        studentCount: detail.studentCount ?? editingLessonInfo.value?.studentCount
      }
      if (Array.isArray(detail.files)) {
        form.files = detail.files.map((f) => ({
          id: Number(f.id),
          fileName: f.fileName || '作业附件',
          fileUrl: f.fileUrl,
          viewUrl: f.viewUrl || f.fileUrl,
          mimeType: f.mimeType,
          size: f.size
        }))
      }
    }
  } catch {
    // 保留已有列表字段，不阻断编辑
  } finally {
    loadingEditDetail.value = false
  }
}

async function submitCreate() {
  if (!editingId.value && (!form.scheduleId || !form.courseId)) {
    toast.warning('请选择一节已上完且未布置作业的课次')
    return
  }
  if (!form.title.trim() || !form.courseId) {
    toast.warning('请填写作业标题并选择关联课次')
    return
  }
  saving.value = true
  try {
    const payload = {
      title: form.title.trim(),
      courseId: form.courseId,
      scheduleId: form.scheduleId,
      content: form.content.trim() || undefined,
      deadline: form.deadline ? toUtcIso(`${form.deadline} 23:59:00`) : undefined,
      scoreEnabled: true,
      maxScore: Number(form.maxScore) || 100,
      fileIds: form.files.map((f) => f.id)
    }
    if (editingId.value) {
      await updateHomework(editingId.value, payload)
      toast.success('作业已更新')
    } else {
      await createHomework(payload)
      toast.success('作业已布置')
    }
    createOpen.value = false
    queryClient.invalidateQueries({ queryKey: ['homework'] })
    queryClient.invalidateQueries({ queryKey: ['homeworks'] })
    queryClient.invalidateQueries({ queryKey: ['schedules'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  } finally {
    saving.value = false
  }
}

// 补发作业弹窗
const assignOpen = ref(false)
const assignTarget = ref<HomeworkItem | null>(null)
const assignStudentIds = ref<number[]>([])
const assignLockedIds = ref<number[]>([])
const loadingAssignDetail = ref(false)
const assigning = ref(false)

async function openAssign(row: HomeworkItem) {
  assignTarget.value = row
  assignStudentIds.value = []
  assignLockedIds.value = (row.studentPreviews ?? [])
    .map((p) => Number(p.studentId))
    .filter((id) => id > 0)
  assignOpen.value = true
  loadingAssignDetail.value = true
  try {
    const detail = await getHomework(row.id)
    if (assignTarget.value?.id !== row.id) return
    if (Array.isArray(detail?.students)) {
      assignLockedIds.value = detail.students
        .map((s) => Number(s.studentId))
        .filter((id) => id > 0)
    }
  } catch {
    // 保留首帧 studentPreviews 兜底
  } finally {
    if (assignTarget.value?.id === row.id) {
      loadingAssignDetail.value = false
    }
  }
}

async function submitAssign() {
  const lockedSet = new Set(assignLockedIds.value.map(Number))
  const ids = assignStudentIds.value.map(Number).filter((id) => id > 0 && !lockedSet.has(id))
  if (!assignTarget.value || !ids.length) {
    toast.warning('请至少选择一位尚未分配的新学员')
    return
  }
  assigning.value = true
  try {
    await assignHomework(assignTarget.value.id, { studentIds: ids })
    toast.success(ids.length > 1 ? `已批量补发给 ${ids.length} 位学员` : '已补发给该学员')
    assignOpen.value = false
    queryClient.invalidateQueries({ queryKey: ['homework'] })
    queryClient.invalidateQueries({ queryKey: ['homeworks'] })
    queryClient.invalidateQueries({ queryKey: ['schedules'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  } finally {
    assigning.value = false
  }
}

// 导出作业 CSV
const exporting = ref(false)
async function handleExportHomework() {
  exporting.value = true
  try {
    await requestHomeworkExport({
      courseId: courseFilter.value ? Number(courseFilter.value) : undefined
    })
    toast.success('作业导出任务已提交，完成后将在消息中心通知')
  } finally {
    exporting.value = false
  }
}

async function handleDelete(row: HomeworkItem) {
  const ok = await confirmAction({
    title: `删除作业「${row.title}」`,
    message: '删除后作业及对应批改记录将被清除，确定继续吗？',
    confirmText: '确认删除',
    danger: true
  })
  if (!ok) return
  await deleteHomework(row.id)
  toast.success('作业已删除')
  queryClient.invalidateQueries({ queryKey: ['homework'] })
  queryClient.invalidateQueries({ queryKey: ['homeworks'] })
  queryClient.invalidateQueries({ queryKey: ['schedules'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
}

// 批改抽屉
const reviewOpen = ref(false)
const reviewBodyRef = ref<HTMLElement | null>(null)
const reviewTarget = ref<(HomeworkItem & { maxScore?: number }) | null>(null)
const { data: submissions, isLoading: loadingSubs, refetch: refetchSubs } = useQuery<HomeworkSubmissionItem[]>({
  queryKey: ['homework', 'subs', computed(() => reviewTarget.value?.id)],
  enabled: computed(() => reviewOpen.value && Boolean(reviewTarget.value?.id)),
  queryFn: () => getSubmissions(reviewTarget.value!.id)
})

// 全屏媒体灯箱预览
const lightboxOpen = ref(false)
const lightboxItems = ref<MediaPreviewItem[]>([])
const lightboxIndex = ref(0)
const lightboxTitle = ref('')

function getSubmissionMedia(sub: HomeworkSubmissionItem) {
  return groupSubmissionFiles(sub.files)
}

function docBadgeStyle(item: MediaPreviewItem): { label: string; cls: string } {
  const name = item.fileName.toLowerCase()
  if (item.kind === 'pdf' || name.endsWith('.pdf')) {
    return { label: 'PDF', cls: 'border-rose-500/25 bg-rose-500/12 text-rose-700 dark:text-rose-300' }
  }
  if (/\.(docx?)$/.test(name)) {
    return { label: 'DOC', cls: 'border-sky-500/25 bg-sky-500/12 text-sky-700 dark:text-sky-300' }
  }
  if (/\.(xlsx?|csv)$/.test(name)) {
    return { label: 'XLS', cls: 'border-emerald-500/25 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' }
  }
  if (/\.(pptx?)$/.test(name)) {
    return { label: 'PPT', cls: 'border-orange-500/25 bg-orange-500/12 text-orange-700 dark:text-orange-300' }
  }
  return { label: 'FILE', cls: 'border-line-weak bg-paper-elevated text-ink-2' }
}

function openVisualLightbox(sub: HomeworkSubmissionItem, index: number) {
  const media = getSubmissionMedia(sub)
  if (!media.visuals.length) return
  lightboxItems.value = media.visuals
  lightboxIndex.value = Math.min(Math.max(0, index), media.visuals.length - 1)
  lightboxTitle.value = `${sub.studentName || `学员 #${sub.studentId}`} · 提交附件`
  lightboxOpen.value = true
}

function openPdfLightbox(sub: HomeworkSubmissionItem, docItem: MediaPreviewItem) {
  lightboxItems.value = [docItem]
  lightboxIndex.value = 0
  lightboxTitle.value = `${sub.studentName || `学员 #${sub.studentId}`} · 文档预览`
  lightboxOpen.value = true
}

function openSignatureLightbox(sub: HomeworkSubmissionItem) {
  if (!sub.signatureData) return
  lightboxItems.value = [
    {
      id: `sig-${sub.id}`,
      url: sub.signatureData,
      fileName: `${sub.studentName || '学员'} · 老师手写签阅`,
      kind: 'image',
      sizeText: ''
    }
  ]
  lightboxIndex.value = 0
  lightboxTitle.value = '批改手写签阅'
  lightboxOpen.value = true
}

function pauseAllReviewAudios(exceptEl?: HTMLAudioElement | null) {
  const root = reviewBodyRef.value
  if (!root) return
  root.querySelectorAll('audio').forEach((el) => {
    if (el !== exceptEl && !el.paused) {
      el.pause()
    }
  })
}

function handleAudioPlay(e: Event) {
  const current = e.target as HTMLAudioElement | null
  pauseAllReviewAudios(current)
}

watch(reviewOpen, (isOpen) => {
  if (!isOpen) {
    pauseAllReviewAudios(null)
  }
})

const reviewMaxScore = computed(() => {
  const m = Number(reviewTarget.value?.maxScore ?? 100)
  return m > 0 ? m : 100
})

const scoreInputs = reactive<
  Record<string, { score: string; stars: number; liked: boolean; comment: string; offlineSubmitted: boolean }>
>({})
const teacherSigned = ref(false)
const teacherSignatureData = ref('')
const sigPadRef = ref<InstanceType<typeof JSignaturePad> | null>(null)

const OFFLINE_SUBMIT_MARKER = '【线下提交】'

function isSubSubmitted(sub: HomeworkSubmissionItem): boolean {
  const sid = Number(sub.submissionId ?? sub.id)
  return sid > 0 && (Number(sub.status) >= 2 || Boolean(sub.submitTime))
}

function isSubReviewed(sub: HomeworkSubmissionItem): boolean {
  return Number(sub.status) >= 3 || sub.score != null
}

function isSubOffline(sub: HomeworkSubmissionItem): boolean {
  return Boolean(sub.isOffline) || String(sub.content || '').trim() === OFFLINE_SUBMIT_MARKER
}

function subDisplayContent(sub: HomeworkSubmissionItem): string {
  const raw = String(sub.content || '')
  if (isSubOffline(sub) && raw.trim() === OFFLINE_SUBMIT_MARKER) return ''
  return raw
}

function getSubKey(sub: HomeworkSubmissionItem, fallbackIdx = 0): string {
  const hwId = reviewTarget.value?.id ?? 0
  if (sub.studentId != null && String(sub.studentId) !== '') return `${hwId}-stu-${sub.studentId}`
  const sid = sub.submissionId ?? sub.id
  if (sid != null && String(sid) !== '' && Number(sid) !== 0) return `${hwId}-sub-${sid}`
  return `${hwId}-idx-${fallbackIdx}-${sub.studentName || 'row'}`
}

function openReview(row: HomeworkItem) {
  Object.keys(scoreInputs).forEach((k) => {
    delete scoreInputs[k]
  })
  reviewTarget.value = row as HomeworkItem & { maxScore?: number }
  teacherSigned.value = false
  teacherSignatureData.value = ''
  reviewOpen.value = true
  nextTick(() => {
    sigPadRef.value?.clearSignature()
  })
}

function scoreToStars(score: number): number {
  const max = reviewMaxScore.value
  if (max <= 5) return Math.min(5, Math.max(1, Math.round(score)))
  const ratio = score / max
  if (ratio >= 0.92) return 5
  if (ratio >= 0.82) return 4
  if (ratio >= 0.7) return 3
  if (ratio >= 0.58) return 2
  return 1
}

function onStarChange(sub: HomeworkSubmissionItem, star: number, idx = 0) {
  const inp = ensureInput(sub, idx)
  inp.stars = star
  const max = reviewMaxScore.value
  if (max <= 5) {
    inp.score = String(Math.min(max, star))
  } else {
    const map = [50, 65, 76, 88, 98]
    inp.score = String(Math.min(max, Math.round(((map[star - 1] ?? 88) / 100) * max)))
  }
}

function ensureInput(sub: HomeworkSubmissionItem, idx = 0) {
  const key = getSubKey(sub, idx)
  if (!scoreInputs[key]) {
    const max = reviewMaxScore.value
    const defaultScore = max <= 5 ? max : Math.min(95, max)
    const scoreNum = sub.score != null ? Number(sub.score) : defaultScore
    scoreInputs[key] = {
      score: String(scoreNum),
      stars: scoreToStars(scoreNum),
      liked: Boolean(sub.hasFlower),
      comment: sub.comment || '',
      offlineSubmitted: false
    }
  }
  return scoreInputs[key]
}

async function submitReview(sub: HomeworkSubmissionItem, idx = 0) {
  const id = Number(sub.submissionId ?? sub.id)
  const inp = ensureInput(sub, idx)
  const isOfflineMode = !id || !isSubSubmitted(sub)
  if (isOfflineMode && !inp.offlineSubmitted) {
    toast.warning('该学员尚未线上提交，请先勾选「线下提交」再批改')
    return
  }
  const numericScore = inp.score !== '' ? Number(inp.score) : undefined
  if (numericScore !== undefined && (numericScore < 0 || numericScore > reviewMaxScore.value)) {
    toast.warning(`分数需在 0 ~ ${reviewMaxScore.value} 之间`)
    return
  }
  const sigData = teacherSignatureData.value || sigPadRef.value?.getDataUrl() || undefined
  const payload = {
    score: numericScore,
    comment: inp.comment.trim() || undefined,
    signatureData: sigData,
    hasFlower: Boolean(inp.liked)
  }
  if (isOfflineMode) {
    if (!reviewTarget.value?.id || !sub.studentId) {
      toast.warning('缺少作业或学员信息，无法保存线下批改')
      return
    }
    await reviewStudentHomework(reviewTarget.value.id, Number(sub.studentId), {
      ...payload,
      offlineSubmitted: true
    })
  } else {
    await reviewSubmission(id, payload)
  }
  toast.success(
    isOfflineMode
      ? (inp.liked ? '已按线下提交保存批改，并送出一朵小红花' : '已按线下提交保存批改')
      : (inp.liked ? '批改结果已保存，并送出一朵小红花' : '批改结果已保存')
  )
  refetchSubs()
  queryClient.invalidateQueries({ queryKey: ['homework'] })
  queryClient.invalidateQueries({ queryKey: ['homeworks'] })
  queryClient.invalidateQueries({ queryKey: ['schedules'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
}

const columns: TableColumn<HomeworkItem>[] = [
  { key: 'title', label: '作业标题' },
  { key: 'courseLesson', label: '所属课次', width: '240px' },
  { key: 'progress', label: '提交进度', align: 'center', width: '230px' },
  { key: 'reviewStatus', label: '批改状态', align: 'center' },
  { key: 'deadline', label: '截止时间', format: (r) => (r.deadline ? formatDateTimeShort(r.deadline) : '不限') },
  { key: 'createdTime', label: '布置时间', format: (r) => formatDateTimeShort(r.createdTime) },
  { key: 'actions', label: '操作', align: 'right', width: '210px' }
]
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="作业批改本" subtitle="布置与编辑课后练习、上传作业资料附件、补发学员并在线打分点评">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <JButton variant="secondary" :loading="exporting" @click="handleExportHomework">
          <Download class="h-4 w-4" />
          导出作业记录
        </JButton>
        <JButton @click="openCreate">
          <Plus class="h-4 w-4" />
          布置作业
        </JButton>
      </template>
    </JPageHeader>

    <div class="stagger-2">
      <JDataTable
        :data="listRes?.items ?? []"
        :columns="columns"
        :loading="isLoading"
        :total="listRes?.total ?? 0"
        v-model:page="page"
        v-model:page-size="pageSize"
      >
        <template #toolbar>
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="w-64">
              <JInput v-model="keyword" placeholder="搜索作业标题" clearable @enter="page = 1">
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <div class="w-48">
              <JSelect
                v-model="courseFilter"
                :options="courseSelectOptions"
                placeholder="全部课程"
                clearable
                searchable
                @change="page = 1"
              />
            </div>
            <JButton v-if="hasFilters" variant="ghost" size="xs" @click="resetFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
        </template>
        <template #cell-title="{ row }">
          <span class="font-bold text-ink">{{ row.title }}</span>
        </template>
        <template #cell-courseLesson="{ row }">
          <div class="min-w-[180px] space-y-1 text-left">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-bold text-ink">{{ row.courseName || '未指定课程' }}</span>
              <span
                v-if="row.scheduleTeacherName || row.teacherName"
                class="inline-flex items-center rounded-full border border-line-weak bg-paper px-1.5 py-0.5 text-[10px] font-semibold text-ink-2"
              >
                {{ row.scheduleTeacherName || row.teacherName }}老师
              </span>
            </div>
            <div class="num-tabular flex items-center gap-1 text-[11px] text-ink-3">
              <Clock class="h-3 w-3 shrink-0" />
              <span v-if="row.scheduleStartTime">
                {{ lessonDateRangeText(row.scheduleStartTime, row.scheduleEndTime) }}
              </span>
              <span v-else>未关联具体课次</span>
            </div>
          </div>
        </template>
        <template #cell-progress="{ row }">
          <div class="flex flex-col items-center gap-1.5 py-0.5">
            <HomeworkProgressPopover
              :title="row.title"
              :submitted-count="row.submittedCount"
              :reviewed-count="row.reviewedCount ?? 0"
              :student-count="row.studentCount"
              :previews="row.studentPreviews"
              :student-meta-map="studentOptsMap"
              @review="openReview(row)"
            >
              <JBadge
                :tone="row.submittedCount >= row.studentCount && row.studentCount > 0 ? 'green' : 'yellow'"
                class="cursor-pointer transition hover:opacity-85"
              >
                {{ row.submittedCount }} / {{ row.studentCount }} 已交
              </JBadge>
            </HomeworkProgressPopover>

            <div v-if="row.studentPreviews?.length" class="flex items-center justify-center -space-x-2">
              <JAvatarCard
                v-for="stu in row.studentPreviews.slice(0, 5)"
                :key="stu.studentId"
                ring
                :name="stu.realName"
                :avatar-url="stu.avatarUrl"
                size="sm"
                :tone="genderAvatarTone(studentOptsMap.get(Number(stu.studentId))?.gender, 'sky')"
                fallback="学"
                :subtitle="`学号：${studentOptsMap.get(Number(stu.studentId))?.studentNo || '未编学号'}`"
                :badge="hwStatusBadgeText(stu.status)"
                :badge-tone="hwStatusBadgeTone(stu.status)"
                :meta="hwStudentMeta(stu)"
                :footer-title="row.courseName"
                :footer-sub="lessonDateRangeText(row.scheduleStartTime, row.scheduleEndTime) || undefined"
                :class="stu.status < 2 ? 'opacity-70' : ''"
              />
              <HomeworkProgressPopover
                v-if="row.studentPreviews.length > 5"
                :title="row.title"
                :submitted-count="row.submittedCount"
                :reviewed-count="row.reviewedCount ?? 0"
                :student-count="row.studentCount"
                :previews="row.studentPreviews"
                :student-meta-map="studentOptsMap"
                @review="openReview(row)"
              >
                <span
                  class="num-tabular relative z-0 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-line-weak bg-paper-elevated text-[10px] font-bold text-ink-2 ring-2 ring-card transition hover:z-20 hover:bg-accent-soft hover:text-accent"
                >
                  +{{ row.studentPreviews.length - 5 }}
                </span>
              </HomeworkProgressPopover>
            </div>
          </div>
        </template>
        <template #cell-reviewStatus="{ row }">
          <JBadge v-if="row.submittedCount === 0" tone="neutral">
            暂无提交
          </JBadge>
          <JBadge
            v-else-if="((row as any).reviewedCount ?? 0) >= row.submittedCount"
            tone="green"
          >
            已全部批改 ({{ (row as any).reviewedCount ?? row.submittedCount }}/{{ row.submittedCount }})
          </JBadge>
          <JBadge v-else tone="yellow">
            待批改 {{ row.submittedCount - ((row as any).reviewedCount ?? 0) }} 份 · 已批 {{ (row as any).reviewedCount ?? 0 }}/{{ row.submittedCount }}
          </JBadge>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex justify-end gap-1">
            <JButton variant="soft" size="xs" @click.stop="openReview(row)">
              <ClipboardCheck class="h-3.5 w-3.5" /> 批改
            </JButton>
            <JButton variant="ghost" size="xs" title="补发学员" @click.stop="openAssign(row)">
              <UserPlus class="h-3.5 w-3.5 text-sk-blue" />
            </JButton>
            <JButton variant="ghost" size="xs" title="编辑作业" @click.stop="openEdit(row)">
              <Pencil class="h-3.5 w-3.5" />
            </JButton>
            <JButton variant="ghost" size="xs" title="删除作业" class="text-sk-red hover:bg-sk-red-face" @click.stop="handleDelete(row)">
              <Trash2 class="h-3.5 w-3.5" />
            </JButton>
          </div>
        </template>
      </JDataTable>
    </div>

    <!-- 布置 / 编辑作业抽屉（去框化编辑排版 + 资料附件上传） -->
    <JDrawer
      v-model:open="createOpen"
      :title="editingId ? '编辑作业' : '布置新作业'"
      subtitle="支持上传文档、图片与音视频资料，保存后同步推送至小程序端"
      width="max-w-xl"
    >
      <div class="space-y-6">
        <!-- 顶部柔光作业单预览 -->
        <div class="relative overflow-hidden rounded-[22px] border border-line-hair bg-gradient-to-br from-[#faf3e8] via-[#f6efe6] to-[#efe7dc] p-5 dark:from-[#2b231c] dark:via-[#221f1b] dark:to-[#1c1a17]">
          <div class="relative flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2 text-[11px] font-semibold text-accent">
                <BookOpen class="h-3.5 w-3.5" />
                <span>{{ selectedCourseName || '待选择所属课程' }}</span>
              </div>
              <h4 class="mt-2 truncate font-serif text-lg font-extrabold tracking-tight text-ink">
                {{ form.title.trim() || '未命名作业任务' }}
              </h4>
              <div class="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-2">
                <span class="inline-flex items-center gap-1">
                  <CalendarDays class="h-3.5 w-3.5 text-ink-3" />
                  {{ form.deadline ? `截止 ${form.deadline}` : '不限截止日期' }}
                </span>
                <span>· 满分 {{ form.maxScore || 100 }} 分</span>
                <span v-if="form.files.length">· {{ form.files.length }} 份资料附件</span>
              </div>
            </div>
            <JBadge v-if="loadingEditDetail" tone="neutral">
              同步资料中…
            </JBadge>
          </div>
        </div>

        <!-- 作业设定 -->
        <section class="space-y-4">
          <div class="sheet-section-head">作业设定</div>

          <!-- 新建模式：仅展示已上完且未布置过作业的课次 -->
          <JFormField
            v-if="!editingId"
            label="关联课次"
            required
            hint="仅显示已上完且未布置过作业的课次"
          >
            <div class="space-y-2.5">
              <JInput v-model="scheduleKeyword" placeholder="搜索课程名、老师、日期或学员…" clearable>
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>

              <div v-if="loadingCompletedSchedules" class="space-y-2">
                <div v-for="n in 3" :key="n" class="h-16 animate-pulse rounded-xl bg-paper-elevated/70" />
              </div>
              <div v-else-if="availableSchedules.length" class="max-h-60 space-y-2 overflow-y-auto pr-1">
                <button
                  v-for="s in availableSchedules"
                  :key="s.id"
                  type="button"
                  class="w-full cursor-pointer rounded-xl border p-3 text-left transition"
                  :class="
                    form.scheduleId === s.id
                      ? 'border-accent bg-accent-soft/55 shadow-xs'
                      : 'border-line-weak bg-paper/55 hover:border-line hover:bg-card'
                  "
                  @click="pickSchedule(s)"
                >
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span class="truncate text-sm font-bold text-ink">{{ s.courseName }}</span>
                      <JBadge v-if="s.teacherName" tone="neutral">{{ s.teacherName }}老师</JBadge>
                    </div>
                    <span
                      class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition"
                      :class="
                        form.scheduleId === s.id
                          ? 'border-accent bg-accent text-white'
                          : 'border-line-strong bg-transparent'
                      "
                    >
                      <Check v-if="form.scheduleId === s.id" class="h-3 w-3" />
                    </span>
                  </div>
                  <div class="num-tabular mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-2">
                    <CalendarDays class="h-3.5 w-3.5 shrink-0 text-ink-3" />
                    <span>{{ lessonDateRangeText(s.startTime, s.endTime) }}</span>
                  </div>
                  <div class="mt-1 flex items-center gap-1.5 text-[11px] text-ink-3">
                    <Users class="h-3.5 w-3.5 shrink-0" />
                    <span class="truncate">{{ scheduleStudentsSummary(s) }}</span>
                  </div>
                </button>
              </div>
              <div
                v-else
                class="rounded-xl border border-dashed border-line-weak bg-paper/55 px-4 py-6 text-center text-xs text-ink-3"
              >
                暂无已上完且未布置过作业的课次
              </div>
            </div>
          </JFormField>

          <!-- 编辑模式：锁定回显原关联课次 -->
          <div
            v-else-if="editingLessonInfo"
            class="rounded-xl border border-line-weak bg-paper/65 px-3.5 py-2.5 text-xs"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-bold text-ink">{{ editingLessonInfo.courseName }}</span>
              <JBadge v-if="editingLessonInfo.teacherName" tone="neutral">{{ editingLessonInfo.teacherName }}老师</JBadge>
              <JBadge v-if="editingLessonInfo.studentCount != null" tone="blue">{{ editingLessonInfo.studentCount }} 位学员</JBadge>
            </div>
            <div v-if="editingLessonInfo.timeText" class="num-tabular mt-1 flex items-center gap-1.5 text-[11px] text-ink-3">
              <CalendarDays class="h-3.5 w-3.5" />
              <span>{{ editingLessonInfo.timeText }}</span>
            </div>
          </div>

          <JFormField label="作业标题" required>
            <JInput v-model="form.title" placeholder="如：第 3 课音阶巩固练习" />
          </JFormField>
          <div class="grid grid-cols-2 gap-4">
            <JFormField label="截止日期" hint="默认当天 23:59">
              <JDatePicker v-model="form.deadline" clearable placeholder="选择截止日期" />
            </JFormField>
            <JFormField label="满分分值" hint="分">
              <JInput v-model="form.maxScore" type="number" placeholder="100" />
            </JFormField>
          </div>
        </section>

        <!-- 要求说明 -->
        <section class="space-y-3.5">
          <div class="sheet-section-head">作业要求与说明</div>
          <JTextarea
            v-model="form.content"
            :rows="4"
            placeholder="写清练习题号、预习要点、提交形式（拍照 / 音频 / 视频）或注意事项…"
          />
        </section>

        <!-- 资料附件 -->
        <section class="space-y-3.5">
          <div class="sheet-section-head">附带资料与讲义</div>
          <JFileUploader v-model="form.files" biz-type="homework" />
        </section>
      </div>

      <template #footer>
        <JButton variant="secondary" @click="createOpen = false">取消</JButton>
        <JButton :loading="saving" @click="submitCreate">{{ editingId ? '保存修改' : '确认布置' }}</JButton>
      </template>
    </JDrawer>

    <!-- 补发作业弹窗 -->
    <JDialog
      v-model:open="assignOpen"
      title="补发作业给学员"
      subtitle="适用于插班生、请假补课学员或漏派学员的定向补发"
      width="max-w-md"
    >
      <div class="space-y-5">
        <div v-if="assignTarget" class="rounded-2xl bg-gradient-to-br from-card-warm to-paper/75 p-4">
          <div class="flex items-center justify-between gap-2">
            <div class="text-[11px] font-semibold text-accent">{{ assignTarget.courseName || '课程作业' }}</div>
            <JBadge v-if="loadingAssignDetail" tone="neutral">同步名单中…</JBadge>
            <JBadge v-else tone="green">已分配 {{ assignLockedIds.length }} 人</JBadge>
          </div>
          <div class="mt-1 font-serif text-base font-extrabold text-ink">{{ assignTarget.title }}</div>
          <div class="mt-1.5 text-xs text-ink-3">
            当前提交进度 {{ assignTarget.submittedCount }} / {{ assignTarget.studentCount }} 人
            <span v-if="assignTarget.scheduleStartTime"> · {{ lessonDateRangeText(assignTarget.scheduleStartTime, assignTarget.scheduleEndTime) }}</span>
          </div>
        </div>
        <JFormField label="选择目标学员（已分配学员已锁定展示，勾选新学员即可补发）" required>
          <JAvatarStackPicker
            v-model="assignStudentIds"
            :locked-ids="assignLockedIds"
            locked-label="已分配"
            :options="studentPickerOptions"
            empty-text="未选择学员"
            search-placeholder="搜索学员姓名或学号…"
          />
        </JFormField>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="assignOpen = false">取消</JButton>
        <JButton :loading="assigning" @click="submitAssign">确认补发</JButton>
      </template>
    </JDialog>

    <!-- 批改抽屉 -->
    <JDrawer
      v-model:open="reviewOpen"
      :title="reviewTarget?.title || '作业批改'"
      :subtitle="reviewTarget?.courseName"
      width="max-w-2xl"
    >
      <div v-if="loadingSubs" class="space-y-3">
        <div v-for="n in 3" :key="n" class="h-24 animate-pulse rounded-2xl bg-paper-elevated/70" />
      </div>
      <div v-else-if="submissions?.length" ref="reviewBodyRef" class="space-y-5">
        <div
          v-for="(sub, subIdx) in submissions"
          :key="getSubKey(sub, subIdx)"
          class="space-y-3.5 rounded-2xl border border-line-hair/90 bg-card p-4 shadow-[0_6px_22px_-12px_rgba(25,24,22,0.12)]"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <JAvatar :name="sub.studentName" size="sm" tone="sky" fallback="学" />
              <span class="text-sm font-bold text-ink">{{ sub.studentName || `学员 #${sub.studentId}` }}</span>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <JBadge v-if="isSubOffline(sub)" tone="blue">线下提交</JBadge>
              <JBadge v-if="isSubReviewed(sub)" tone="green">
                已批改 · {{ sub.score ?? '已阅' }}{{ sub.score != null ? ' / ' + reviewMaxScore : '' }}
              </JBadge>
              <JBadge v-else-if="isSubSubmitted(sub)" tone="yellow">待批改</JBadge>
              <JBadge v-else tone="neutral">未提交</JBadge>
            </div>
          </div>

          <!-- 未线上提交：勾选「线下提交」即可直接批改 -->
          <label
            v-if="!isSubSubmitted(sub)"
            class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-dashed px-3.5 py-2.5 transition"
            :class="
              ensureInput(sub, subIdx).offlineSubmitted
                ? 'border-sk-blue/55 bg-sk-blue-face/45'
                : 'border-line-weak bg-paper/60 hover:border-sk-blue/35'
            "
          >
            <input
              v-model="ensureInput(sub, subIdx).offlineSubmitted"
              type="checkbox"
              class="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#3d6b99]"
            />
            <div class="min-w-0">
              <div class="text-xs font-bold text-ink">线下提交</div>
              <div class="mt-0.5 text-[11px] leading-relaxed text-ink-3">
                该学员尚未线上提交，勾选「线下提交」后可直接打分、送小红花并保存批改
              </div>
            </div>
          </label>

          <p v-if="subDisplayContent(sub)" class="text-xs leading-relaxed text-ink-2">{{ subDisplayContent(sub) }}</p>
          <div
            v-else-if="isSubOffline(sub) && !getSubmissionMedia(sub).all.length"
            class="rounded-xl border border-dashed border-sk-blue/30 bg-sk-blue-face/35 px-3 py-2 text-[11px] font-medium text-sk-blue"
          >
            已按线下提交登记，无线上提交附件
          </div>

          <!-- 提交附件富媒体预览区 -->
          <div v-if="getSubmissionMedia(sub).all.length" class="space-y-3">
            <!-- 图片 / 视频缩略图网格 -->
            <div v-if="getSubmissionMedia(sub).visuals.length" class="space-y-2">
              <div class="flex items-center justify-between text-[11px] text-ink-3">
                <span class="inline-flex items-center gap-1 font-semibold text-ink-2">
                  <ImageIcon class="h-3.5 w-3.5 text-accent" />
                  图片 / 视频 · {{ getSubmissionMedia(sub).visuals.length }} 项
                </span>
                <span>点击全屏放大、滚轮锚点缩放与拖动</span>
              </div>

              <div
                :class="
                  getSubmissionMedia(sub).visuals.length === 1
                    ? 'max-w-md'
                    : 'grid grid-cols-2 gap-2.5 sm:grid-cols-3'
                "
              >
                <button
                  v-for="(item, vi) in getSubmissionMedia(sub).visuals"
                  :key="`${item.id ?? vi}-${item.url}`"
                  type="button"
                  :title="`点击全屏预览：${item.fileName}`"
                  class="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border border-line-weak bg-paper text-left shadow-2xs transition hover:border-accent/55 hover:shadow-md"
                  :class="getSubmissionMedia(sub).visuals.length === 1 ? 'max-h-64 min-h-[140px]' : 'aspect-[4/3]'"
                  @click="openVisualLightbox(sub, vi)"
                >
                  <template v-if="item.kind === 'image'">
                    <img
                      :src="item.url"
                      :alt="item.fileName"
                      loading="lazy"
                      class="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      :class="getSubmissionMedia(sub).visuals.length === 1 ? 'max-h-64' : ''"
                    />
                    <div class="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#181410]/0 transition duration-200 group-hover:bg-[#181410]/32">
                      <span class="inline-flex scale-90 items-center gap-1 rounded-full bg-black/62 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 shadow-md backdrop-blur-sm transition duration-200 group-hover:scale-100 group-hover:opacity-100">
                        <ZoomIn class="h-3.5 w-3.5" />
                        全屏预览
                      </span>
                    </div>
                  </template>
                  <template v-else>
                    <video
                      :src="item.url"
                      preload="metadata"
                      muted
                      playsinline
                      class="h-full w-full object-cover"
                    />
                    <div class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/28 transition group-hover:bg-black/42">
                      <span class="flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-black/55 text-white shadow-lg backdrop-blur-sm transition-transform duration-200 group-hover:scale-110">
                        <Play class="h-4 w-4 translate-x-[1px] fill-current" />
                      </span>
                    </div>
                    <span class="pointer-events-none absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                      视频
                    </span>
                  </template>
                  <div
                    class="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/68 via-black/30 to-transparent px-2 pb-1.5 pt-4 text-[10px] font-medium text-white/95"
                    :class="item.kind === 'video' ? 'pl-11' : ''"
                  >
                    {{ item.fileName }}
                  </div>
                </button>
              </div>
            </div>

            <!-- 语音播放器 -->
            <div v-if="getSubmissionMedia(sub).audios.length" class="space-y-2">
              <div
                v-for="(item, ai) in getSubmissionMedia(sub).audios"
                :key="`${item.id ?? ai}-${item.url}`"
                class="rounded-xl border border-line-weak bg-paper/65 p-2.5"
              >
                <div class="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <span class="inline-flex min-w-0 items-center gap-1.5 font-semibold text-ink">
                    <Volume2 class="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span class="truncate" :title="item.fileName">{{ item.fileName }}</span>
                  </span>
                  <div class="flex shrink-0 items-center gap-2 text-ink-3">
                    <span v-if="item.sizeText">{{ item.sizeText }}</span>
                    <a
                      :href="item.url"
                      target="_blank"
                      rel="noopener"
                      class="inline-flex items-center gap-0.5 text-accent hover:underline"
                      title="在新窗口打开"
                    >
                      <ExternalLink class="h-3 w-3" />
                    </a>
                  </div>
                </div>
                <audio
                  controls
                  preload="metadata"
                  :src="item.url"
                  class="h-8 w-full"
                  @play="handleAudioPlay"
                />
              </div>
            </div>

            <!-- PDF 与文档附件 -->
            <div v-if="getSubmissionMedia(sub).docs.length" class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <template v-for="(item, di) in getSubmissionMedia(sub).docs" :key="`${item.id ?? di}-${item.url}`">
                <div
                  v-if="item.kind === 'pdf'"
                  class="group flex items-center gap-2.5 rounded-xl border border-line-weak bg-paper/60 p-2.5 transition hover:border-accent/45 hover:bg-card-warm/70"
                >
                  <button
                    type="button"
                    class="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                    @click="openPdfLightbox(sub, item)"
                  >
                    <div
                      :class="docBadgeStyle(item).cls"
                      class="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg border text-[9px] font-black"
                    >
                      <FileText class="h-3.5 w-3.5" />
                      <span class="mt-0.5 leading-none">{{ docBadgeStyle(item).label }}</span>
                    </div>
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-xs font-semibold text-ink group-hover:text-accent" :title="item.fileName">
                        {{ item.fileName }}
                      </div>
                      <div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-3">
                        <span v-if="item.sizeText">{{ item.sizeText }}</span>
                        <span class="inline-flex items-center gap-0.5 text-accent">
                          <Maximize2 class="h-2.5 w-2.5" /> 全屏预览
                        </span>
                      </div>
                    </div>
                  </button>
                  <a
                    :href="item.url"
                    target="_blank"
                    rel="noopener"
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-3 transition hover:bg-paper hover:text-accent"
                    title="新窗口打开"
                  >
                    <ExternalLink class="h-3.5 w-3.5" />
                  </a>
                </div>

                <a
                  v-else
                  :href="item.url"
                  target="_blank"
                  rel="noopener"
                  class="group flex items-center gap-2.5 rounded-xl border border-line-weak bg-paper/60 p-2.5 transition hover:border-accent/45 hover:bg-card-warm/70"
                >
                  <div
                    :class="docBadgeStyle(item).cls"
                    class="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg border text-[9px] font-black"
                  >
                    <FileText class="h-3.5 w-3.5" />
                    <span class="mt-0.5 leading-none">{{ docBadgeStyle(item).label }}</span>
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-xs font-semibold text-ink group-hover:text-accent" :title="item.fileName">
                      {{ item.fileName }}
                    </div>
                    <div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-3">
                      <span v-if="item.sizeText">{{ item.sizeText }}</span>
                      <span class="inline-flex items-center gap-0.5 text-accent">
                        打开 <ExternalLink class="h-2.5 w-2.5" />
                      </span>
                    </div>
                  </div>
                </a>
              </template>
            </div>
          </div>

          <template v-if="isSubSubmitted(sub) || ensureInput(sub, subIdx).offlineSubmitted">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-paper/55 px-3.5 py-2.5">
            <div class="flex flex-wrap items-center gap-3">
              <JStarRating
                :model-value="ensureInput(sub, subIdx).stars"
                :size="28"
                @change="(s) => onStarChange(sub, s, subIdx)"
              />
              <div class="flex items-center gap-1.5 rounded-lg border border-line-weak bg-card px-2.5 py-1">
                <input
                  v-model="ensureInput(sub, subIdx).score"
                  type="number"
                  :min="0"
                  :max="reviewMaxScore"
                  class="w-14 bg-transparent text-right text-sm font-bold text-ink outline-none"
                />
                <span class="text-xs text-ink-3">/ {{ reviewMaxScore }} 分</span>
              </div>
            </div>

            <button
              type="button"
              class="inline-flex cursor-pointer items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-xs font-extrabold transition-all active:scale-95"
              :class="ensureInput(sub, subIdx).liked
                ? 'border-rose-500 bg-gradient-to-r from-rose-500 to-red-500 text-white shadow-md shadow-rose-500/30'
                : 'border-rose-300 bg-rose-50/90 text-rose-600 hover:border-rose-400 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/35 dark:text-rose-300'"
              @click="ensureInput(sub, subIdx).liked = !ensureInput(sub, subIdx).liked"
            >
              <svg class="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="6.2" r="3.4" :fill="ensureInput(sub, subIdx).liked ? '#fff1f2' : '#f43f5e'" />
                <circle cx="17.5" cy="10.2" r="3.4" :fill="ensureInput(sub, subIdx).liked ? '#fff1f2' : '#f43f5e'" />
                <circle cx="15.4" cy="16.6" r="3.4" :fill="ensureInput(sub, subIdx).liked ? '#fff1f2' : '#f43f5e'" />
                <circle cx="8.6" cy="16.6" r="3.4" :fill="ensureInput(sub, subIdx).liked ? '#fff1f2' : '#f43f5e'" />
                <circle cx="6.5" cy="10.2" r="3.4" :fill="ensureInput(sub, subIdx).liked ? '#fff1f2' : '#f43f5e'" />
                <circle cx="12" cy="12" r="2.7" fill="#facc15" />
              </svg>
              <span>{{ ensureInput(sub, subIdx).liked ? '已送小红花' : '送一朵小红花' }}</span>
            </button>
          </div>

          <div class="space-y-2">
            <JRichEditor
              v-model="ensureInput(sub, subIdx).comment"
              placeholder="写下老师批改评语，支持加粗、荧光高亮、红笔批注与快捷评语…"
              :min-height="92"
            />
            <div class="flex justify-end">
              <JButton size="sm" @click="submitReview(sub, subIdx)">
                {{ !isSubSubmitted(sub) ? '按线下提交保存批改' : (isSubReviewed(sub) ? '更新批改' : '保存批改') }}
              </JButton>
            </div>
          </div>
          </template>
          <div v-if="sub.signatureData" class="flex items-center gap-2 pt-1 text-xs text-ink-3">
            <span>已存签阅：</span>
            <button
              type="button"
              class="cursor-zoom-in rounded border border-line-weak bg-white/75 px-1 transition hover:border-accent/55 hover:shadow-xs"
              title="点击放大查看签阅"
              @click="openSignatureLightbox(sub)"
            >
              <img :src="sub.signatureData" alt="老师签名" class="h-9 max-w-[140px] object-contain" />
            </button>
          </div>
        </div>

        <section class="space-y-2.5 pt-2">
          <div class="flex items-center justify-between">
            <span class="sheet-section-head flex-1">批改手写签阅</span>
            <JBadge :tone="teacherSigned ? 'green' : 'neutral'" class="ml-3">
              {{ teacherSigned ? '已手写签阅' : '快细慢粗' }}
            </JBadge>
          </div>
          <JSignaturePad
            ref="sigPadRef"
            :height="136"
            hint="在此手写老师签名（笔快细、慢粗）"
            @change="(v) => { teacherSigned = v; if (!v) teacherSignatureData = '' }"
            @signed="(url) => (teacherSignatureData = url)"
          />
        </section>
      </div>
      <JEmpty v-else compact title="暂无学员提交" description="学生提交作业后会第一时间出现在这里" />
    </JDrawer>

    <!-- 全屏媒体预览灯箱 -->
    <JMediaLightbox
      v-model:open="lightboxOpen"
      :items="lightboxItems"
      :initial-index="lightboxIndex"
      :title="lightboxTitle"
    />
  </div>
</template>
