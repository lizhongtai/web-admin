<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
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
  Paperclip,
  BookOpen,
  CalendarDays,
  RotateCcw,
  RefreshCw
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
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JDialog from '@/components/ui/JDialog.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JStarRating from '@/components/ui/JStarRating.vue'
import JSignaturePad from '@/components/ui/JSignaturePad.vue'
import JRichEditor from '@/components/ui/JRichEditor.vue'
import JFileUploader, { type UploadedAttachment } from '@/components/ui/JFileUploader.vue'
import {
  getHomeworks,
  getHomework,
  createHomework,
  updateHomework,
  assignHomework,
  getSubmissions,
  reviewSubmission,
  deleteHomework
} from '@/api/homework'
import { requestHomeworkExport } from '@/api/export'
import { getCourseOptions } from '@/api/course'
import { getStudentOptions } from '@/api/student'
import { formatDate, formatDateTimeShort, toUtcIso } from '@/utils/date'
import { toCourseSelectOptions } from '@/utils/selectOptions'
import { confirmAction, toast } from '@/composables/useToast'
import type { HomeworkItem } from '@/types/api'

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

const studentPickerOptions = computed(() =>
  (studentOpts.value ?? []).map((s) => ({
    id: Number(s.id),
    label: s.realName,
    hint: s.studentNo || undefined,
    gender: s.gender
  }))
)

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
const form = reactive({
  title: '',
  courseId: undefined as number | undefined,
  content: '',
  deadline: '',
  maxScore: 100,
  files: [] as UploadedAttachment[]
})

const selectedCourseName = computed(() => {
  if (!form.courseId) return ''
  return (courseOpts.value ?? []).find((c) => Number(c.id) === Number(form.courseId))?.courseName || ''
})

function openCreate() {
  editingId.value = null
  form.title = ''
  form.courseId = undefined
  form.content = ''
  form.deadline = dayjs().add(3, 'day').format('YYYY-MM-DD')
  form.maxScore = 100
  form.files = []
  createOpen.value = true
}

async function openEdit(row: HomeworkItem) {
  editingId.value = row.id
  form.title = row.title
  form.courseId = row.courseId
  form.content = (row as HomeworkItem & { content?: string }).content || ''
  form.deadline = row.deadline ? formatDate(row.deadline, '') : ''
  form.maxScore = Number((row as HomeworkItem & { maxScore?: number }).maxScore ?? 100) || 100
  form.files = []
  createOpen.value = true
  loadingEditDetail.value = true
  try {
    const detail = await getHomework(row.id)
    if (editingId.value !== row.id) return
    if (detail) {
      form.content = detail.content ?? form.content
      if (detail.maxScore != null) form.maxScore = Number(detail.maxScore) || 100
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
  if (!form.title.trim() || !form.courseId) {
    toast.warning('请填写作业标题并选择所属课程')
    return
  }
  saving.value = true
  try {
    const payload = {
      title: form.title.trim(),
      courseId: form.courseId,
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
const assigning = ref(false)

function openAssign(row: HomeworkItem) {
  assignTarget.value = row
  assignStudentIds.value = []
  assignOpen.value = true
}

async function submitAssign() {
  if (!assignTarget.value || !assignStudentIds.value.length) {
    toast.warning('请至少选择一位要补发作业的学员')
    return
  }
  assigning.value = true
  try {
    const ids = assignStudentIds.value.map(Number)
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
const reviewTarget = ref<(HomeworkItem & { maxScore?: number }) | null>(null)
const { data: submissions, isLoading: loadingSubs, refetch: refetchSubs } = useQuery<Array<Record<string, any>>>({
  queryKey: ['homework', 'subs', computed(() => reviewTarget.value?.id)],
  enabled: computed(() => reviewOpen.value && Boolean(reviewTarget.value?.id)),
  queryFn: () => getSubmissions(reviewTarget.value!.id)
})

const reviewMaxScore = computed(() => {
  const m = Number(reviewTarget.value?.maxScore ?? 100)
  return m > 0 ? m : 100
})

const scoreInputs = reactive<Record<string, { score: string; stars: number; liked: boolean; comment: string }>>({})
const teacherSigned = ref(false)
const teacherSignatureData = ref('')
const sigPadRef = ref<InstanceType<typeof JSignaturePad> | null>(null)

function getSubKey(sub: Record<string, any>, fallbackIdx = 0): string {
  const hwId = reviewTarget.value?.id ?? 0
  if (sub.studentId != null && sub.studentId !== '') return `${hwId}-stu-${sub.studentId}`
  const sid = sub.submissionId ?? sub.id
  if (sid != null && sid !== '' && Number(sid) !== 0) return `${hwId}-sub-${sid}`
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

function onStarChange(sub: Record<string, any>, star: number, idx = 0) {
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

function ensureInput(sub: Record<string, any>, idx = 0) {
  const key = getSubKey(sub, idx)
  if (!scoreInputs[key]) {
    const max = reviewMaxScore.value
    const defaultScore = max <= 5 ? max : Math.min(95, max)
    const scoreNum = sub.score != null ? Number(sub.score) : defaultScore
    scoreInputs[key] = {
      score: String(scoreNum),
      stars: scoreToStars(scoreNum),
      liked: Boolean(sub.hasFlower),
      comment: sub.comment || ''
    }
  }
  return scoreInputs[key]
}

async function submitReview(sub: Record<string, any>, idx = 0) {
  const id = Number(sub.submissionId ?? sub.id)
  if (!id) {
    toast.warning('该学员尚未提交作业记录，暂不可保存批改')
    return
  }
  const inp = ensureInput(sub, idx)
  const numericScore = inp.score !== '' ? Number(inp.score) : undefined
  if (numericScore !== undefined && (numericScore < 0 || numericScore > reviewMaxScore.value)) {
    toast.warning(`分数需在 0 ~ ${reviewMaxScore.value} 之间`)
    return
  }
  const sigData = teacherSignatureData.value || sigPadRef.value?.getDataUrl() || undefined
  await reviewSubmission(id, {
    score: numericScore,
    comment: inp.comment.trim() || undefined,
    signatureData: sigData,
    hasFlower: Boolean(inp.liked)
  })
  toast.success(inp.liked ? '批改结果已保存，并送出一朵小红花' : '批改结果已保存')
  refetchSubs()
  queryClient.invalidateQueries({ queryKey: ['homework'] })
  queryClient.invalidateQueries({ queryKey: ['homeworks'] })
  queryClient.invalidateQueries({ queryKey: ['schedules'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
}

const columns: TableColumn<HomeworkItem>[] = [
  { key: 'title', label: '作业标题' },
  { key: 'courseName', label: '所属课程' },
  { key: 'progress', label: '提交进度', align: 'center' },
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
        <template #cell-progress="{ row }">
          <JBadge :tone="row.submittedCount >= row.studentCount && row.studentCount > 0 ? 'green' : 'yellow'">
            {{ row.submittedCount }} / {{ row.studentCount }} 已交
          </JBadge>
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
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <JFormField label="所属课程" required>
              <JSelect v-model="form.courseId" :options="courseSelectOptions" searchable placeholder="选择所属课程" />
            </JFormField>
            <JFormField label="作业标题" required>
              <JInput v-model="form.title" placeholder="如：第 3 课音阶巩固练习" />
            </JFormField>
          </div>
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
          <div class="text-[11px] font-semibold text-accent">{{ assignTarget.courseName || '课程作业' }}</div>
          <div class="mt-1 font-serif text-base font-extrabold text-ink">{{ assignTarget.title }}</div>
          <div class="mt-1.5 text-xs text-ink-3">
            当前提交进度 {{ assignTarget.submittedCount }} / {{ assignTarget.studentCount }} 人
          </div>
        </div>
        <JFormField label="选择目标学员（可多选）" required>
          <JAvatarStackPicker
            v-model="assignStudentIds"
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
    <JDrawer v-model:open="reviewOpen" :title="reviewTarget?.title || '作业批改'" :subtitle="reviewTarget?.courseName">
      <div v-if="loadingSubs" class="space-y-3">
        <div v-for="n in 3" :key="n" class="h-24 animate-pulse rounded-2xl bg-paper-elevated/70" />
      </div>
      <div v-else-if="submissions?.length" class="space-y-5">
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
            <JBadge :tone="sub.status >= 3 || sub.score != null ? 'green' : 'yellow'">
              {{ sub.status >= 3 || sub.score != null ? `已批改 · ${sub.score ?? '已阅'}${sub.score != null ? ' / ' + reviewMaxScore : ''}` : '待批改' }}
            </JBadge>
          </div>
          <p v-if="sub.content" class="text-xs leading-relaxed text-ink-2">{{ sub.content }}</p>

          <div v-if="Array.isArray(sub.files) && sub.files.length" class="flex flex-wrap gap-2">
            <a
              v-for="(f, fi) in sub.files"
              :key="f.id ?? fi"
              :href="f.viewUrl || f.fileUrl || f.url"
              target="_blank"
              rel="noreferrer"
              class="inline-flex items-center gap-1 rounded-lg border border-line-weak bg-paper/55 px-2.5 py-1 text-[11px] font-medium text-accent hover:underline"
            >
              <Paperclip class="h-3 w-3" />
              {{ f.fileName || `附件 ${fi + 1}` }}
            </a>
          </div>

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
                {{ sub.status >= 3 || sub.score != null ? '更新批改' : '保存批改' }}
              </JButton>
            </div>
          </div>
          <div v-if="sub.signatureData" class="flex items-center gap-2 pt-1 text-xs text-ink-3">
            <span>已存签阅：</span>
            <img :src="sub.signatureData" alt="老师签名" class="h-9 max-w-[140px] rounded border border-line-weak bg-white/70 object-contain px-1" />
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
  </div>
</template>
