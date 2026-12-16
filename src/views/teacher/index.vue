<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Plus, Search, Pencil, Trash2, RotateCcw, RefreshCw, Sparkles, User, BookOpen } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JTextarea from '@/components/ui/JTextarea.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JSwitch from '@/components/ui/JSwitch.vue'
import JCopyButton from '@/components/ui/JCopyButton.vue'
import { getTeachers, createTeacher, updateTeacher, deleteTeacher } from '@/api/teacher'
import { formatDateTimeShort } from '@/utils/date'
import { TEACHER_STATUS_OPTIONS, genderAvatarTone, genderBadgeText, genderBadgeTone } from '@/utils/selectOptions'
import { confirmAction, toast } from '@/composables/useToast'
import type { TeacherItem } from '@/types/api'

const queryClient = useQueryClient()
const page = ref(1)
const pageSize = ref(10)
const keyword = ref('')
const statusFilter = ref<string | number | undefined>(undefined)

const hasFilters = computed(() => Boolean(keyword.value.trim() || statusFilter.value !== undefined))
function resetFilters() {
  keyword.value = ''
  statusFilter.value = undefined
  page.value = 1
}

const { data: listRes, isLoading, isFetching, refetch } = useQuery({
  queryKey: ['teachers', page, pageSize, keyword, statusFilter],
  queryFn: () =>
    getTeachers({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value.trim() || undefined,
      status: statusFilter.value !== undefined ? Number(statusFilter.value) : undefined
    })
})

async function handleRefresh() {
  await refetch()
  toast.success('已刷新')
}

const drawerOpen = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const form = reactive({
  realName: '',
  mobile: '',
  gender: 1,
  defaultDuration: 60,
  introduction: '',
  status: 1
})

const teacherStatusBool = computed({
  get: () => Number(form.status) === 1,
  set: (val: boolean) => {
    form.status = val ? 1 : 0
  }
})

function openCreate() {
  editingId.value = null
  form.realName = ''
  form.mobile = ''
  form.gender = 1
  form.defaultDuration = 60
  form.introduction = ''
  form.status = 1
  drawerOpen.value = true
}

function openEdit(row: TeacherItem) {
  editingId.value = row.id
  form.realName = row.realName
  form.mobile = row.mobile || ''
  form.gender = Number(row.gender) === 2 || String(row.gender) === '女' ? 2 : 1
  form.defaultDuration = row.defaultDuration ?? 60
  form.introduction = row.introduction || ''
  form.status = row.status ?? 1
  drawerOpen.value = true
}

async function submit() {
  if (!form.realName.trim()) {
    toast.warning('请填写老师姓名')
    return
  }
  const mobile = form.mobile.trim()
  if (mobile && !/^1\d{10}$/.test(mobile)) {
    toast.warning('请输入正确的 11 位手机号')
    return
  }
  saving.value = true
  try {
    const payload = {
      realName: form.realName.trim(),
      mobile: mobile || undefined,
      gender: Number(form.gender),
      defaultDuration: Number(form.defaultDuration) || 60,
      introduction: form.introduction.trim() || undefined,
      status: Number(form.status)
    }
    if (editingId.value) {
      await updateTeacher(editingId.value, payload)
      toast.success('老师信息已更新')
    } else {
      await createTeacher(payload)
      toast.success('已新增老师档案')
    }
    drawerOpen.value = false
    queryClient.invalidateQueries({ queryKey: ['teachers'] })
    queryClient.invalidateQueries({ queryKey: ['options', 'teachers'] })
    queryClient.invalidateQueries({ queryKey: ['courses'] })
    queryClient.invalidateQueries({ queryKey: ['schedules'] })
    queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['system', 'users'] })
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: TeacherItem) {
  const ok = await confirmAction({
    title: `删除老师「${row.realName}」`,
    message: '删除后该老师档案将被归档清除，不可恢复，确定继续吗？',
    confirmText: '确认删除',
    danger: true
  })
  if (!ok) return
  await deleteTeacher(row.id)
  toast.success('已删除老师档案')
  queryClient.invalidateQueries({ queryKey: ['teachers'] })
  queryClient.invalidateQueries({ queryKey: ['options', 'teachers'] })
  queryClient.invalidateQueries({ queryKey: ['courses'] })
  queryClient.invalidateQueries({ queryKey: ['schedules'] })
  queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  queryClient.invalidateQueries({ queryKey: ['system', 'users'] })
}

const columns: TableColumn<TeacherItem>[] = [
  { key: 'realName', label: '姓名' },
  { key: 'teacherNo', label: '工号', width: '120px' },
  { key: 'gender', label: '性别', align: 'center', width: '82px' },
  { key: 'mobile', label: '手机号' },
  { key: 'defaultDuration', label: '默认课时', align: 'center', format: (r) => `${r.defaultDuration} 分钟` },
  { key: 'stats', label: '在授课程 / 学员', align: 'center' },
  { key: 'status', label: '状态', align: 'center' },
  { key: 'createdTime', label: '加入时间', format: (r) => formatDateTimeShort(r.createdTime) },
  { key: 'actions', label: '操作', align: 'right', width: '130px' }
]
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="老师档案" subtitle="管理机构任课教师、默认授课时长与在授课程统计">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <JButton @click="openCreate">
          <Plus class="h-4 w-4" />
          新增老师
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
              <JInput v-model="keyword" placeholder="搜索姓名 / 手机号 / 工号" clearable @enter="page = 1">
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <div class="w-36">
              <JSelect
                v-model="statusFilter"
                placeholder="全部状态"
                clearable
                :options="TEACHER_STATUS_OPTIONS"
                @change="page = 1"
              />
            </div>
            <JButton v-if="hasFilters" variant="ghost" size="xs" @click="resetFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
        </template>
        <template #cell-teacherNo="{ row }">
          <JCopyButton :text="row.teacherNo" />
        </template>
        <template #cell-realName="{ row }">
          <div class="flex items-center gap-2.5">
            <JAvatarCard
              :name="row.realName"
              size="sm"
              :tone="genderAvatarTone(row.gender, 'male')"
              fallback="师"
              :subtitle="`工号：${row.teacherNo || '未编工号'}`"
              :badge="genderBadgeText(row.gender)"
              :badge-tone="genderBadgeTone(row.gender)"
              :meta="[
                { label: '手机号', value: row.mobile },
                { label: '默认时长', value: `${row.defaultDuration} 分钟` },
                { label: '在授课程', value: `${row.courseCount} 门` },
                { label: '关联学员', value: `${row.studentCount} 人` }
              ]"
              :footer-title="row.introduction || (row.status === 1 ? '在职授课教师' : '已停用')"
            />
            <span class="font-bold text-ink">{{ row.realName }}</span>
          </div>
        </template>
        <template #cell-gender="{ row }">
          <span
            class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
            :class="Number(row.gender) === 2
              ? 'border-rose-500/25 bg-rose-500/12 text-rose-600 dark:text-rose-300'
              : 'border-sky-500/25 bg-sky-500/12 text-sky-700 dark:text-sky-300'"
          >
            <span class="h-1.5 w-1.5 rounded-full" :class="Number(row.gender) === 2 ? 'bg-rose-500' : 'bg-sky-500'" />
            {{ Number(row.gender) === 2 ? '女' : '男' }}
          </span>
        </template>
        <template #cell-stats="{ row }">
          <span class="num-tabular text-xs text-ink-2">{{ row.courseCount }} 课 · {{ row.studentCount }} 生</span>
        </template>
        <template #cell-status="{ row }">
          <JBadge :tone="row.status === 1 ? 'green' : 'neutral'" dot>
            {{ row.status === 1 ? '在职' : '停用' }}
          </JBadge>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex justify-end gap-1">
            <JButton variant="ghost" size="xs" title="编辑老师" @click.stop="openEdit(row)">
              <Pencil class="h-3.5 w-3.5" />
            </JButton>
            <JButton variant="ghost" size="xs" title="删除老师" class="text-sk-red hover:bg-sk-red-face" @click.stop="handleDelete(row)">
              <Trash2 class="h-3.5 w-3.5" />
            </JButton>
          </div>
        </template>
      </JDataTable>
    </div>

    <JDrawer
      v-model:open="drawerOpen"
      :title="editingId ? '编辑老师档案' : '新增老师档案'"
      subtitle="配置教师个人身份、默认排课时长与教学履历"
      width="max-w-xl"
    >
      <div class="space-y-5">
        <!-- 顶部：深墨香槟金实时预览老师名片卡 -->
        <div
          class="relative overflow-hidden rounded-[22px] border border-[#c9a96e]/35 bg-gradient-to-br from-[#1f1c18] via-[#27221c] to-[#171512] p-5 text-[#f5efe4] shadow-[0_18px_38px_-18px_rgba(20,16,12,0.55)]"
        >
          <div
            class="pointer-events-none absolute -top-12 -right-8 h-36 w-36 rounded-full opacity-50 blur-2xl"
            style="background: radial-gradient(circle, rgba(223, 195, 141, 0.4), transparent 70%)"
          />
          <div class="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#dfc38d]/55 to-transparent" />

          <div class="relative z-10 flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <div
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#dfc38d]/45 bg-[#2a241d] font-serif text-lg font-extrabold text-[#e6cca0]"
              >
                {{ (form.realName.trim() || '师').charAt(0) }}
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-[#cbb794]/80 uppercase">
                  <Sparkles class="h-3 w-3 text-[#dfc38d]" />
                  <span>TEACHER PROFILE</span>
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-2">
                  <span class="truncate font-serif text-base font-bold text-[#fbf7f0]">
                    {{ form.realName.trim() || '未命名老师' }}
                  </span>
                  <span class="rounded bg-white/10 px-1.5 py-0.5 text-[10.5px] font-medium text-[#e6cca0]">
                    {{ Number(form.gender) === 2 ? '女教师' : '男教师' }}
                  </span>
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#b8ab96]">
                  <span class="num-tabular">默认 {{ form.defaultDuration || 60 }} 分钟 / 节</span>
                  <span v-if="form.mobile.trim()" class="font-mono">· {{ form.mobile.trim() }}</span>
                </div>
              </div>
            </div>

            <span
              class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              :class="
                teacherStatusBool
                  ? 'border-emerald-400/30 bg-emerald-400/12 text-emerald-300'
                  : 'border-white/15 bg-white/10 text-white/65'
              "
            >
              <span class="h-1.5 w-1.5 rounded-full" :class="teacherStatusBool ? 'bg-emerald-400' : 'bg-white/50'" />
              {{ teacherStatusBool ? '在职授课' : '已停用' }}
            </span>
          </div>
        </div>

        <!-- 分组卡片 1：基础信息 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center gap-2 border-b border-line-hair pb-3">
            <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <User class="h-3.5 w-3.5" />
            </span>
            <div>
              <h4 class="text-sm font-bold text-ink">教师基础信息</h4>
              <p class="text-[11px] text-ink-3">维护教师姓名、联系电话、性别与在职状态</p>
            </div>
          </div>

          <div class="space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <JFormField label="老师姓名" required>
                <JInput v-model="form.realName" placeholder="请输入真实姓名" />
              </JFormField>
              <JFormField label="手机号">
                <JInput v-model="form.mobile" placeholder="用于登录与消息提醒" />
              </JFormField>
            </div>

            <JFormField label="性别">
              <div class="seg-track grid-cols-2">
                <button
                  type="button"
                  class="seg-item"
                  :class="Number(form.gender) === 1 && 'is-active !text-sky-600 dark:!text-sky-300'"
                  @click="form.gender = 1"
                >
                  <span class="h-1.5 w-1.5 rounded-full transition-colors" :class="Number(form.gender) === 1 ? 'bg-sky-500' : 'bg-transparent'" />
                  男
                </button>
                <button
                  type="button"
                  class="seg-item"
                  :class="Number(form.gender) === 2 && 'is-active !text-rose-600 dark:!text-rose-300'"
                  @click="form.gender = 2"
                >
                  <span class="h-1.5 w-1.5 rounded-full transition-colors" :class="Number(form.gender) === 2 ? 'bg-rose-500' : 'bg-transparent'" />
                  女
                </button>
              </div>
            </JFormField>

            <JFormField label="在职状态">
              <div class="flex items-center justify-between gap-3 rounded-2xl border border-line-weak bg-card/85 px-4 py-2.5">
                <div class="min-w-0">
                  <div class="text-xs font-bold text-ink">
                    {{ teacherStatusBool ? '在职授课中' : '已停用档案' }}
                  </div>
                  <div class="mt-0.5 text-[11px] text-ink-3">
                    {{ teacherStatusBool ? '可正常参与排课、授课签到与课酬核算' : '停用后新排课将不再可选该老师' }}
                  </div>
                </div>
                <JSwitch v-model="teacherStatusBool" />
              </div>
            </JFormField>
          </div>
        </div>

        <!-- 分组卡片 2：授课标准与简介 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center gap-2 border-b border-line-hair pb-3">
            <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <BookOpen class="h-3.5 w-3.5" />
            </span>
            <div>
              <h4 class="text-sm font-bold text-ink">授课标准与简介</h4>
              <p class="text-[11px] text-ink-3">配置默认单节课时长度与对外教学履历</p>
            </div>
          </div>

          <div class="space-y-4">
            <JFormField label="默认单节课时" hint="分钟">
              <JInput v-model="form.defaultDuration" type="number" placeholder="60" />
            </JFormField>
            <JFormField label="教学简介" hint="展示于家长端与课程详情">
              <JTextarea v-model="form.introduction" :rows="4" placeholder="擅长科目、教龄背景、教学风格等…" />
            </JFormField>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex w-full items-center justify-between gap-3">
          <span class="hidden text-[11.5px] text-ink-3 sm:inline">
            {{ editingId ? '修改后同步更新排课与课程师资信息' : '建档后自动关联教师登录身份' }}
          </span>
          <div class="ml-auto flex items-center gap-2">
            <JButton variant="secondary" @click="drawerOpen = false">取消</JButton>
            <JButton :loading="saving" @click="submit">{{ editingId ? '保存修改' : '确认建档' }}</JButton>
          </div>
        </div>
      </template>
    </JDrawer>
  </div>
</template>
