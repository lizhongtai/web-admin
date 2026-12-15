<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Users,
  UserPlus,
  UserMinus,
  Sparkles,
  Clock,
  MapPin,
  ChevronDown,
  RotateCcw
} from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JAvatarStackPicker from '@/components/ui/JAvatarStackPicker.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JCopyButton from '@/components/ui/JCopyButton.vue'
import JSwitch from '@/components/ui/JSwitch.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JTabs, { type TabItem } from '@/components/ui/JTabs.vue'
import CourseStatisticsPanel from './CourseStatisticsPanel.vue'
import {
  getCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourse,
  addCourseStudent,
  removeCourseStudent
} from '@/api/course'
import { getStudentOptions } from '@/api/student'
import { getTeacherOptions } from '@/api/teacher'
import { useUserStore } from '@/stores/user'
import { formatDateTimeShort } from '@/utils/date'
import { COURSE_STATUS_OPTIONS, toTeacherSelectOptions, genderAvatarTone, genderBadgeText, genderBadgeTone } from '@/utils/selectOptions'
import { confirmAction, toast } from '@/composables/useToast'
import type { CourseItem } from '@/types/api'

const userStore = useUserStore()
const activeView = ref('list')
const viewTabs: TabItem[] = [
  { value: 'list', label: '课程列表' },
  { value: 'stats', label: '课程统计' }
]
const queryClient = useQueryClient()
const page = ref(1)
const pageSize = ref(10)
const keyword = ref('')
const statusFilter = ref<string | number | undefined>(undefined)
const teacherFilter = ref<number[]>([])

const hasFilters = computed(() =>
  Boolean(keyword.value.trim() || statusFilter.value !== undefined || teacherFilter.value.length > 0)
)
function resetFilters() {
  keyword.value = ''
  statusFilter.value = undefined
  teacherFilter.value = []
  page.value = 1
}

const normalizedTeacherIds = computed(() =>
  teacherFilter.value.map(Number).filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b)
)
const teacherIdsParam = computed(() =>
  normalizedTeacherIds.value.length ? normalizedTeacherIds.value.join(',') : undefined
)

const { data: listRes, isLoading } = useQuery({
  queryKey: computed(() => [
    'courses',
    page.value,
    pageSize.value,
    keyword.value.trim(),
    statusFilter.value ?? 'all',
    teacherIdsParam.value ?? 'all'
  ]),
  queryFn: () =>
    getCourses({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value.trim() || undefined,
      status: statusFilter.value !== undefined ? Number(statusFilter.value) : undefined,
      teacherId: normalizedTeacherIds.value.length === 1 ? normalizedTeacherIds.value[0] : undefined,
      teacherIds: teacherIdsParam.value
    })
})

const { data: studentOpts } = useQuery({
  queryKey: ['options', 'students'],
  queryFn: () => getStudentOptions(),
  staleTime: 5 * 60_000
})

const { data: teacherOpts } = useQuery({
  queryKey: ['options', 'teachers'],
  queryFn: () => getTeacherOptions(),
  staleTime: 5 * 60_000
})

const studentPickerOptions = computed(() => {
  const enrolledIds = new Set((rosterDetail.value?.students ?? []).map((s) => Number(s.studentId)))
  return (studentOpts.value ?? [])
    .filter((s) => !enrolledIds.has(Number(s.id)))
    .map((s) => ({
      id: Number(s.id),
      label: s.realName,
      hint: s.studentNo || undefined,
      gender: s.gender
    }))
})

const teacherSelectOptions = computed(() => toTeacherSelectOptions(teacherOpts.value))
const teacherOptsMap = computed(() => {
  const map = new Map<number, { gender?: number; teacherNo?: string; mobile?: string; realName?: string }>()
  for (const t of teacherOpts.value ?? []) {
    map.set(Number(t.id), {
      gender: t.gender,
      teacherNo: t.teacherNo,
      mobile: (t as { mobile?: string }).mobile,
      realName: t.realName
    })
  }
  return map
})

const teacherPickerOptions = computed(() =>
  (teacherOpts.value ?? []).map((t) => ({
    id: Number(t.id),
    label: t.realName,
    hint: t.teacherNo || undefined,
    gender: t.gender
  }))
)

function getRowTeachers(row: CourseItem) {
  if (Array.isArray(row.teachers) && row.teachers.length > 0) {
    return row.teachers.map((t) => {
      const opt = teacherOptsMap.value.get(Number(t.teacherId))
      return {
        teacherId: Number(t.teacherId),
        realName: t.realName,
        teacherNo: t.teacherNo || opt?.teacherNo || '',
        gender: t.gender ?? opt?.gender ?? 0,
        mobile: t.mobile ?? opt?.mobile ?? null,
        isPrimary: Boolean(t.isPrimary)
      }
    })
  }
  if (row.teacherId && row.teacherName) {
    const opt = teacherOptsMap.value.get(Number(row.teacherId))
    return [{
      teacherId: Number(row.teacherId),
      realName: row.teacherName,
      teacherNo: opt?.teacherNo || '',
      gender: opt?.gender ?? 0,
      mobile: opt?.mobile ?? null,
      isPrimary: true
    }]
  }
  return []
}

const drawerOpen = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const form = reactive({
  teacherId: undefined as number | undefined,
  teacherIds: [] as number[],
  courseName: '',
  subject: '',
  courseType: 1,
  durationMinutes: 60,
  price: 200,
  location: '',
  status: 1
})

const selectedTeacherName = computed(() => {
  if (!form.teacherIds.length) return userStore.isAdmin ? '待指定授课老师' : (userStore.displayName || '当前老师')
  const names = form.teacherIds
    .map((id) => (teacherOpts.value ?? []).find((t) => Number(t.id) === Number(id))?.realName)
    .filter(Boolean)
  return names.length ? names.join('、') : '待指定授课老师'
})

const hourlyRate = computed(() => {
  const mins = Number(form.durationMinutes) || 0
  const price = Number(form.price) || 0
  if (mins <= 0 || price <= 0) return 0
  return Math.round((price / mins) * 60)
})

function openCreate() {
  editingId.value = null
  const initTids = teacherFilter.value.length ? [...teacherFilter.value] : []
  form.teacherId = initTids[0]
  form.teacherIds = initTids
  form.courseName = ''
  form.subject = ''
  form.courseType = 1
  form.durationMinutes = 60
  form.price = 200
  form.location = ''
  form.status = 1
  drawerOpen.value = true
}

function openEdit(row: CourseItem) {
  editingId.value = row.id
  const existingIds = getRowTeachers(row).map((t) => t.teacherId)
  form.teacherIds = existingIds.length ? existingIds : (row.teacherId ? [Number(row.teacherId)] : [])
  form.teacherId = form.teacherIds[0]
  form.courseName = row.courseName
  form.subject = row.subject || ''
  form.courseType = row.courseType ?? 1
  form.durationMinutes = row.durationMinutes ?? 60
  form.price = row.price ?? 0
  form.location = row.location || ''
  form.status = row.status ?? 1
  drawerOpen.value = true
}

async function submit() {
  if (!form.courseName.trim()) {
    toast.warning('请填写课程名称')
    return
  }
  if (userStore.isAdmin && !form.teacherIds.length) {
    toast.warning('请至少选择一位授课老师')
    return
  }
  saving.value = true
  try {
    const payload: Record<string, unknown> = {
      courseName: form.courseName.trim(),
      subject: form.subject.trim() || undefined,
      courseType: Number(form.courseType),
      durationMinutes: Number(form.durationMinutes) || 60,
      price: Number(form.price) || 0,
      location: form.location.trim() || undefined,
      status: Number(form.status)
    }
    if (userStore.isAdmin) {
      const normalizedIds = form.teacherIds.map(Number).filter((n) => Number.isFinite(n) && n > 0)
      payload.teacherId = normalizedIds[0]
      payload.teacherIds = normalizedIds
    }
    if (editingId.value) {
      await updateCourse(editingId.value, payload)
      toast.success('课程已更新')
    } else {
      await createCourse(payload)
      toast.success('课程已创建')
    }
    drawerOpen.value = false
    queryClient.invalidateQueries({ queryKey: ['courses'] })
    queryClient.invalidateQueries({ queryKey: ['options', 'courses'] })
    queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
    queryClient.invalidateQueries({ queryKey: ['schedules'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: CourseItem) {
  const ok = await confirmAction({
    title: `删除课程「${row.courseName}」`,
    message: '删除后该课程配置将被移出目录，确定继续吗？',
    confirmText: '确认删除',
    danger: true
  })
  if (!ok) return
  await deleteCourse(row.id)
  toast.success('课程已删除')
  queryClient.invalidateQueries({ queryKey: ['courses'] })
  queryClient.invalidateQueries({ queryKey: ['options', 'courses'] })
  queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
  queryClient.invalidateQueries({ queryKey: ['schedules'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
}

// 课程学员管理与课时开户抽屉
const rosterOpen = ref(false)
const rosterCourse = ref<CourseItem | null>(null)
const rosterDetail = ref<CourseItem | null>(null)
const rosterLoading = ref(false)
const addingStudent = ref(false)
const enrollExpanded = ref(true)
const enrollForm = reactive({
  studentIds: [] as number[],
  openAccount: true,
  totalHours: 20,
  remark: ''
})

async function openRoster(row: CourseItem) {
  rosterCourse.value = row
  rosterOpen.value = true
  enrollExpanded.value = (row.studentCount ?? 0) === 0
  enrollForm.studentIds = []
  enrollForm.openAccount = true
  enrollForm.totalHours = 20
  enrollForm.remark = ''
  await loadCourseDetail(row.id)
}

async function loadCourseDetail(id: number) {
  rosterLoading.value = true
  try {
    rosterDetail.value = await getCourse(id)
    if (!rosterDetail.value?.students?.length) {
      enrollExpanded.value = true
    }
  } finally {
    rosterLoading.value = false
  }
}

async function handleAddStudent() {
  if (!rosterCourse.value || !enrollForm.studentIds.length || addingStudent.value) {
    if (!addingStudent.value) toast.warning('请先选择至少一位要加入课程的学员')
    return
  }
  addingStudent.value = true
  const courseId = rosterCourse.value.id
  const ids = [...enrollForm.studentIds].map(Number)
  const succeededIds: number[] = []
  let failed = false
  try {
    for (const sid of ids) {
      await addCourseStudent(courseId, {
        studentId: sid,
        openAccount: enrollForm.openAccount,
        totalHours: enrollForm.openAccount ? Number(enrollForm.totalHours) || 0 : undefined,
        remark: enrollForm.remark.trim() || undefined
      })
      succeededIds.push(sid)
    }
    toast.success(ids.length > 1 ? `已批量添加 ${ids.length} 位学员到课程` : '学员已加入课程')
  } catch {
    failed = true
    if (succeededIds.length > 0) {
      toast.warning(`已成功添加 ${succeededIds.length}/${ids.length} 位学员，其余添加失败，请重试`)
    }
  } finally {
    if (succeededIds.length > 0) {
      const doneSet = new Set(succeededIds)
      enrollForm.studentIds = enrollForm.studentIds.filter((sid) => !doneSet.has(Number(sid)))
      await loadCourseDetail(courseId).catch(() => undefined)
      queryClient.invalidateQueries({ queryKey: ['courses'] })
      queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
      queryClient.invalidateQueries({ queryKey: ['students'] })
      queryClient.invalidateQueries({ queryKey: ['options', 'students'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    } else if (!failed) {
      enrollForm.studentIds = []
    }
    addingStudent.value = false
  }
}

async function handleRemoveStudent(studentId: number, name: string) {
  if (!rosterCourse.value) return
  const ok = await confirmAction({
    title: `移出学员「${name}」`,
    message: '仅移出本课程班籍，不会删除该学员已有课时账户余额。确认继续吗？',
    confirmText: '确认移出',
    danger: true
  })
  if (!ok) return
  await removeCourseStudent(rosterCourse.value.id, studentId)
  toast.success('已移出该学员')
  await loadCourseDetail(rosterCourse.value.id)
  queryClient.invalidateQueries({ queryKey: ['courses'] })
  queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
  queryClient.invalidateQueries({ queryKey: ['students'] })
  queryClient.invalidateQueries({ queryKey: ['options', 'students'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
}

const columns: TableColumn<CourseItem>[] = [
  { key: 'courseNo', label: '课程编号', width: '120px' },
  { key: 'courseName', label: '课程名称' },
  { key: 'teacherName', label: '授课老师', width: '188px' },
  { key: 'subject', label: '科目' },
  { key: 'courseType', label: '班型', align: 'center' },
  { key: 'durationMinutes', label: '时长 / 单价', align: 'center' },
  { key: 'studentCount', label: '在读人数', align: 'center' },
  { key: 'status', label: '状态', align: 'center' },
  { key: 'createdTime', label: '创建时间', format: (r) => formatDateTimeShort(r.createdTime) },
  { key: 'actions', label: '操作', align: 'right', width: '160px' }
]
</script>

<template>
  <div class="space-y-5">
    <JPageHeader
      :title="activeView === 'stats' ? '课程统计' : '课程目录'"
      :subtitle="activeView === 'stats'
        ? (userStore.isAdmin ? '按任意日期区间核对全部老师或指定老师的授课天数、课时与课酬账本' : '按任意日期区间核对本人授课天数、学员课时消耗与课酬账本')
        : '配置一对一或小班课的科目、授课老师、课时费与在读学员班籍'"
    >
      <template #actions>
        <div class="flex flex-wrap items-center gap-2.5">
          <JTabs v-model="activeView" :items="viewTabs" />
          <JButton v-if="activeView === 'list'" @click="openCreate">
            <Plus class="h-4 w-4" />
            新建课程
          </JButton>
        </div>
      </template>
    </JPageHeader>

    <CourseStatisticsPanel v-if="activeView === 'stats'" class="stagger-2" />

    <div v-else class="stagger-2">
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
              <JInput v-model="keyword" placeholder="搜索课程名或科目" clearable @enter="page = 1">
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <div v-if="userStore.isAdmin" class="w-44">
              <JSelect
                v-model="teacherFilter"
                placeholder="全部授课老师"
                multiple
                clearable
                searchable
                :options="teacherSelectOptions"
                @change="page = 1"
              />
            </div>
            <div class="w-36">
              <JSelect
                v-model="statusFilter"
                placeholder="全部状态"
                clearable
                :options="COURSE_STATUS_OPTIONS"
                @change="page = 1"
              />
            </div>
            <JButton v-if="hasFilters" variant="ghost" size="xs" @click="resetFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
        </template>
        <template #cell-courseNo="{ row }">
          <JCopyButton :text="row.courseNo" />
        </template>
        <template #cell-courseName="{ row }">
          <span class="max-w-[220px] truncate font-bold text-ink" :title="row.courseName">{{ row.courseName }}</span>
        </template>
        <template #cell-teacherName="{ row }">
          <div v-if="getRowTeachers(row).length" class="flex items-center">
            <div class="flex items-center -space-x-2">
              <JAvatarCard
                v-for="t in getRowTeachers(row).slice(0, 5)"
                :key="t.teacherId"
                ring
                :name="t.realName"
                size="sm"
                :tone="genderAvatarTone(t.gender, 'male')"
                fallback="师"
                :subtitle="t.teacherNo ? `工号：${t.teacherNo}` : '授课老师'"
                :badge="t.isPrimary ? (genderBadgeText(t.gender) ? `${genderBadgeText(t.gender)} · 主讲` : '主讲') : genderBadgeText(t.gender)"
                :badge-tone="genderBadgeTone(t.gender)"
                :stats="[
                  { label: '课时费', value: `¥${row.price}` },
                  { label: '单节时长', value: `${row.durationMinutes}分` },
                  { label: '在读学员', value: `${row.studentCount ?? 0}人` }
                ]"
                :meta="[
                  { label: '授课课程', value: row.courseName },
                  { label: '所属学科', value: row.subject },
                  { label: '联系电话', value: t.mobile }
                ]"
                :footer-title="row.location ? `教室：${row.location}` : '课程授课团队'"
              />
              <span
                v-if="getRowTeachers(row).length > 5"
                class="num-tabular relative z-0 inline-flex h-7 w-7 items-center justify-center rounded-full border border-line-weak bg-paper-elevated text-[10px] font-bold text-ink-2 ring-2 ring-card"
              >
                +{{ getRowTeachers(row).length - 5 }}
              </span>
            </div>
            <span
              v-if="getRowTeachers(row).length === 1"
              class="ml-2.5 max-w-[92px] truncate text-[13px] font-medium text-ink-2"
            >
              {{ getRowTeachers(row)[0].realName }}
            </span>
          </div>
          <span v-else class="text-[13px] text-ink-3">未指定</span>
        </template>
        <template #cell-courseType="{ row }">
          <span
            class="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
            :class="row.courseType === 1
              ? 'border-amber-500/25 bg-amber-500/12 text-amber-700 dark:text-amber-300'
              : 'border-sky-500/25 bg-sky-500/12 text-sky-700 dark:text-sky-300'"
          >
            <span class="h-1.5 w-1.5 rounded-full" :class="row.courseType === 1 ? 'bg-amber-500' : 'bg-sky-500'" />
            {{ row.courseType === 1 ? '一对一' : '小班课' }}
          </span>
        </template>
        <template #cell-durationMinutes="{ row }">
          <span class="num-tabular text-xs">{{ row.durationMinutes }}分钟 · ¥{{ row.price }}</span>
        </template>
        <template #cell-status="{ row }">
          <JBadge :tone="row.status === 1 ? 'green' : 'neutral'" dot>
            {{ row.status === 1 ? '正常' : '停课' }}
          </JBadge>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex justify-end gap-1">
            <JButton variant="soft" size="xs" title="管理学员与课时开户" @click.stop="openRoster(row)">
              <Users class="h-3.5 w-3.5" /> 学员
            </JButton>
            <JButton variant="ghost" size="xs" title="编辑课程" @click.stop="openEdit(row)">
              <Pencil class="h-3.5 w-3.5" />
            </JButton>
            <JButton variant="ghost" size="xs" title="删除课程" class="text-sk-red hover:bg-sk-red-face" @click.stop="handleDelete(row)">
              <Trash2 class="h-3.5 w-3.5" />
            </JButton>
          </div>
        </template>
      </JDataTable>
    </div>

    <!-- 新建 / 编辑课程抽屉 -->
    <JDrawer
      v-model:open="drawerOpen"
      :title="editingId ? '编辑课程方案' : '新建课程方案'"
      subtitle="实时预览课程铭牌，配置班型、主讲师资与课酬标准"
      width="max-w-lg"
    >
      <div class="space-y-6">
        <!-- 动态课程铭牌预览卡（统一暖纸柔光质感，随班型柔和切换暖琥珀 / 晴空蓝） -->
        <div
          class="relative overflow-hidden rounded-[22px] border border-line-hair p-5 transition-colors duration-300"
          :class="Number(form.courseType) === 1
            ? 'bg-gradient-to-br from-[#faf3e8] via-[#f6efe6] to-[#efe7dc] dark:from-[#2b231c] dark:via-[#221f1b] dark:to-[#1c1a17]'
            : 'bg-gradient-to-br from-[#eef6fb] via-[#f4f6f4] to-[#efeae2] dark:from-[#1a2530] dark:via-[#1e2124] dark:to-[#1b1a18]'"
        >
          <div class="relative flex items-start justify-between gap-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  :class="Number(form.courseType) === 1
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'"
                >
                  <Sparkles class="h-3 w-3" />
                  {{ Number(form.courseType) === 1 ? '一对一精讲' : '小班互动课' }}
                </span>
                <span v-if="form.subject.trim()" class="rounded-full bg-card/80 px-2.5 py-0.5 text-[11px] text-ink-2">
                  {{ form.subject.trim() }}
                </span>
              </div>
              <h4 class="mt-3 truncate font-serif text-xl font-extrabold tracking-tight text-ink">
                {{ form.courseName.trim() || '未命名课程' }}
              </h4>
              <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                <span>主讲 · {{ selectedTeacherName }}</span>
                <span v-if="form.location.trim()" class="inline-flex items-center gap-1">
                  <MapPin class="h-3 w-3 text-ink-3" /> {{ form.location.trim() }}
                </span>
              </div>
            </div>
            <JBadge :tone="Number(form.status) === 1 ? 'green' : 'neutral'" dot>
              {{ Number(form.status) === 1 ? '正常' : '停课' }}
            </JBadge>
          </div>

          <div class="relative mt-5 grid grid-cols-3 gap-2 border-t border-line-hair pt-3.5">
            <div>
              <div class="text-[10px] tracking-wider text-ink-3">单节时长</div>
              <div class="num-tabular mt-0.5 text-sm font-bold text-ink">
                {{ form.durationMinutes || 0 }} <span class="text-[11px] font-normal text-ink-3">分钟</span>
              </div>
            </div>
            <div>
              <div class="text-[10px] tracking-wider text-ink-3">课时单价</div>
              <div class="num-tabular mt-0.5 text-sm font-bold text-accent">
                ¥{{ form.price || 0 }} <span class="text-[11px] font-normal text-ink-3">/ 节</span>
              </div>
            </div>
            <div>
              <div class="text-[10px] tracking-wider text-ink-3">折合时薪</div>
              <div class="num-tabular mt-0.5 text-sm font-bold text-ink">
                {{ hourlyRate ? `¥${hourlyRate}` : '—' }} <span v-if="hourlyRate" class="text-[11px] font-normal text-ink-3">/ h</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 课程定位 -->
        <section class="space-y-4">
          <div class="sheet-section-head">课程定位</div>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div class="sm:col-span-2">
              <JFormField label="课程名称" required>
                <JInput v-model="form.courseName" placeholder="如：少儿钢琴启蒙 · 进阶班" />
              </JFormField>
            </div>
            <JFormField label="所属科目">
              <JInput v-model="form.subject" placeholder="如：音乐 / 数学" />
            </JFormField>
          </div>

          <JFormField label="授课班型">
            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                class="group relative flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200"
                :class="Number(form.courseType) === 1
                  ? 'border-amber-500/55 bg-amber-500/10 shadow-[0_6px_18px_-8px_rgba(217,119,6,0.28)] dark:bg-amber-500/15'
                  : 'border-line-weak/90 bg-paper/45 hover:border-line hover:bg-paper/75'"
                @click="form.courseType = 1"
              >
                <div class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors"
                  :class="Number(form.courseType) === 1 ? 'border-amber-500 bg-amber-500' : 'border-line'">
                  <span v-if="Number(form.courseType) === 1" class="h-1.5 w-1.5 rounded-full bg-white" />
                </div>
                <div>
                  <div class="text-xs font-bold" :class="Number(form.courseType) === 1 ? 'text-amber-700 dark:text-amber-300' : 'text-ink'">一对一课程</div>
                  <div class="mt-0.5 text-[11px] text-ink-3">专属进度，定制化辅导</div>
                </div>
              </button>
              <button
                type="button"
                class="group relative flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200"
                :class="Number(form.courseType) === 2
                  ? 'border-sky-500/55 bg-sky-500/10 shadow-[0_6px_18px_-8px_rgba(14,165,233,0.28)] dark:bg-sky-500/15'
                  : 'border-line-weak/90 bg-paper/45 hover:border-line hover:bg-paper/75'"
                @click="form.courseType = 2"
              >
                <div class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors"
                  :class="Number(form.courseType) === 2 ? 'border-sky-500 bg-sky-500' : 'border-line'">
                  <span v-if="Number(form.courseType) === 2" class="h-1.5 w-1.5 rounded-full bg-white" />
                </div>
                <div>
                  <div class="text-xs font-bold" :class="Number(form.courseType) === 2 ? 'text-sky-700 dark:text-sky-300' : 'text-ink'">小班互动课</div>
                  <div class="mt-0.5 text-[11px] text-ink-3">多人同行，课堂氛围活跃</div>
                </div>
              </button>
            </div>
          </JFormField>
        </section>

        <!-- 师资与课酬 -->
        <section class="space-y-4">
          <div class="sheet-section-head">师资与课酬</div>
          <JFormField
            v-if="userStore.isAdmin"
            label="授课老师（支持绑定多位，首位为主讲）"
            :required="!editingId"
          >
            <JAvatarStackPicker v-model="form.teacherIds" :options="teacherPickerOptions" empty-text="未选择授课老师" search-placeholder="搜索老师姓名或工号…" />
          </JFormField>
          <div class="grid grid-cols-2 gap-4">
            <JFormField label="单节时长" hint="分钟">
              <JInput v-model="form.durationMinutes" type="number" placeholder="60" />
            </JFormField>
            <JFormField label="课时单价" hint="元 / 节">
              <JInput v-model="form.price" type="number" placeholder="200" />
            </JFormField>
          </div>
        </section>

        <!-- 场所与状态 -->
        <section class="space-y-4">
          <div class="sheet-section-head">场所与状态</div>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <JFormField label="默认教室 / 地点">
              <JInput v-model="form.location" placeholder="如：302 琴房 / 线上会议室" />
            </JFormField>
            <JFormField label="课程状态">
              <div class="seg-track grid-cols-2">
                <button
                  type="button"
                  class="seg-item"
                  :class="{ 'is-active': Number(form.status) === 1 }"
                  @click="form.status = 1"
                >
                  正常招生
                </button>
                <button
                  type="button"
                  class="seg-item"
                  :class="{ 'is-active': Number(form.status) === 0 }"
                  @click="form.status = 0"
                >
                  暂停开课
                </button>
              </div>
            </JFormField>
          </div>
        </section>
      </div>

      <template #footer>
        <JButton variant="secondary" @click="drawerOpen = false">取消</JButton>
        <JButton :loading="saving" @click="submit">{{ editingId ? '保存课程修改' : '确认创建课程' }}</JButton>
      </template>
    </JDrawer>

    <!-- 课程学员与课时开户抽屉 -->
    <JDrawer
      v-model:open="rosterOpen"
      :title="rosterCourse?.courseName || '课程学员'"
      subtitle="维护本课程在读班籍，支持入班同时一键开通课时账户"
      width="max-w-lg"
    >
      <div class="space-y-6">
        <!-- 顶部班级概览与可折叠入班区 -->
        <div class="overflow-hidden rounded-[20px] border border-line-weak/90 bg-gradient-to-b from-card-warm/90 to-card shadow-[0_6px_24px_-12px_rgba(25,24,22,0.12)]">
          <button
            type="button"
            class="flex w-full cursor-pointer items-center justify-between px-5 py-3.5 text-left transition-colors hover:bg-paper/45"
            @click="enrollExpanded = !enrollExpanded"
          >
            <div class="flex items-center gap-3">
              <span class="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <UserPlus class="h-4 w-4" />
              </span>
              <div>
                <div class="text-xs font-bold text-ink">加入新学员到本课程</div>
                <div class="mt-0.5 text-[11px] text-ink-3">
                  当前共 {{ rosterDetail?.students?.length ?? rosterCourse?.studentCount ?? 0 }} 位在读学员
                </div>
              </div>
            </div>
            <ChevronDown
              class="h-4 w-4 text-ink-3 transition-transform duration-300"
              :class="enrollExpanded && 'rotate-180 text-accent'"
            />
          </button>

          <div
            v-if="enrollExpanded"
            class="space-y-4 border-t border-line-hair/80 bg-card px-5 py-4"
          >
            <JFormField label="选择学员（可多选）" required>
              <JAvatarStackPicker
                v-model="enrollForm.studentIds"
                :options="studentPickerOptions"
                empty-text="未选择学员"
                search-placeholder="搜索学员姓名或学号…"
              />
            </JFormField>

            <div class="flex items-center justify-between rounded-xl bg-paper/55 px-3.5 py-2.5">
              <div>
                <div class="text-xs font-semibold text-ink">同步开通课时账户</div>
                <div class="text-[11px] text-ink-3">入班后自动创建对应课时的扣减账户</div>
              </div>
              <JSwitch v-model="enrollForm.openAccount" />
            </div>

            <div v-if="enrollForm.openAccount" class="grid grid-cols-2 gap-3">
              <JFormField label="初始总课时" hint="节">
                <JInput v-model="enrollForm.totalHours" type="number" />
              </JFormField>
              <JFormField label="开户备注">
                <JInput v-model="enrollForm.remark" placeholder="选填，如春季续费" />
              </JFormField>
            </div>

            <div class="flex justify-end pt-1">
              <JButton size="sm" :loading="addingStudent" @click="handleAddStudent">
                <UserPlus class="h-3.5 w-3.5" /> 确认加入本课
              </JButton>
            </div>
          </div>
        </div>

        <!-- 在读班籍花名册 -->
        <section class="space-y-3">
          <div class="sheet-section-head">
            在读班籍 · {{ rosterDetail?.students?.length ?? rosterCourse?.studentCount ?? 0 }} 人
          </div>

          <div v-if="rosterLoading" class="space-y-2.5">
            <div v-for="n in 3" :key="n" class="h-16 animate-pulse rounded-2xl bg-paper-elevated/70" />
          </div>

          <div v-else-if="rosterDetail?.students?.length" class="space-y-2.5">
            <div
              v-for="stu in rosterDetail.students"
              :key="stu.studentId"
              class="group flex items-center justify-between gap-3 rounded-2xl border border-line-hair/90 bg-card px-4 py-3 transition-all duration-200 hover:border-line hover:shadow-[0_6px_18px_-10px_rgba(25,24,22,0.14)]"
            >
              <div class="flex min-w-0 items-center gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-card-warm to-paper text-sm font-extrabold text-ink">
                  {{ (stu.realName || '学').charAt(0) }}
                </span>
                <div class="min-w-0">
                  <div class="truncate text-sm font-bold text-ink">
                    {{ stu.realName || `学员 #${stu.studentId}` }}
                  </div>
                  <div v-if="stu.remainingHours != null" class="mt-0.5 flex items-center gap-1.5 text-[11px]">
                    <Clock class="h-3 w-3 text-ink-3" />
                    <span
                      class="num-tabular font-semibold"
                      :class="Number(stu.remainingHours) <= 3 ? 'text-amber-600 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'"
                    >
                      剩余 {{ stu.remainingHours }} 课时
                    </span>
                    <span v-if="Number(stu.remainingHours) <= 3" class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-200">
                      待续费
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                class="flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-ink-3 opacity-75 transition-all hover:bg-sk-red-face hover:text-sk-red group-hover:opacity-100"
                @click="handleRemoveStudent(stu.studentId, stu.realName || `#${stu.studentId}`)"
              >
                <UserMinus class="h-3.5 w-3.5" /> 移出
              </button>
            </div>
          </div>

          <JEmpty v-else compact title="暂未添加班籍学员" description="可在上方直接选择学员并同步开通课时账户" />
        </section>
      </div>
    </JDrawer>
  </div>
</template>
