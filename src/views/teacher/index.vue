<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Plus, Search, Pencil, Trash2, RotateCcw } from 'lucide-vue-next'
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

const { data: listRes, isLoading } = useQuery({
  queryKey: ['teachers', page, pageSize, keyword, statusFilter],
  queryFn: () =>
    getTeachers({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value.trim() || undefined,
      status: statusFilter.value !== undefined ? Number(statusFilter.value) : undefined
    })
})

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
  saving.value = true
  try {
    const payload = {
      realName: form.realName.trim(),
      mobile: form.mobile.trim() || undefined,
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
      width="max-w-lg"
    >
      <div class="space-y-6">
        <!-- 柔光教师名片卡（随性别切换蓝/粉质感，与学员档案完全统一） -->
        <div
          class="relative overflow-hidden rounded-[22px] p-5 transition-colors duration-300"
          :class="Number(form.gender) === 2
            ? 'border border-line-hair bg-gradient-to-br from-[#fdf2f4] via-[#faf4ee] to-[#f4ece4] dark:from-[#2c1f24] dark:via-[#221e1c] dark:to-[#1d1b19]'
            : 'border border-line-hair bg-gradient-to-br from-[#eef6fb] via-[#f4f6f4] to-[#efeae2] dark:from-[#1a2530] dark:via-[#1e2124] dark:to-[#1b1a18]'"
        >
          <div class="flex items-center gap-4">
            <div
              class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-extrabold text-white shadow-sm transition-colors duration-300"
              :class="Number(form.gender) === 2
                ? 'bg-gradient-to-br from-rose-500 to-rose-400'
                : 'bg-gradient-to-br from-sky-600 to-sky-500'"
            >
              {{ (form.realName.trim() || '师').charAt(0) }}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="truncate font-serif text-lg font-extrabold text-ink">
                  {{ form.realName.trim() || '未命名老师' }}
                </span>
                <JBadge :tone="Number(form.status) === 1 ? 'green' : 'neutral'" dot>
                  {{ Number(form.status) === 1 ? '在职' : '停用' }}
                </JBadge>
              </div>
              <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-2">
                <span>{{ Number(form.gender) === 2 ? '女教师' : '男教师' }}</span>
                <span class="text-ink-3">·</span>
                <span class="num-tabular">默认 {{ form.defaultDuration || 60 }} 分钟 / 节</span>
                <span v-if="form.mobile.trim()" class="text-ink-3">· {{ form.mobile.trim() }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 基础信息 -->
        <section class="space-y-4">
          <div class="sheet-section-head">基础信息</div>
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <JFormField label="老师姓名" required>
              <JInput v-model="form.realName" placeholder="请输入真实姓名" />
            </JFormField>
            <JFormField label="手机号">
              <JInput v-model="form.mobile" placeholder="用于登录与消息提醒" />
            </JFormField>
          </div>
          <div class="grid grid-cols-2 gap-4">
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
              <div class="seg-track grid-cols-2">
                <button type="button" class="seg-item" :class="{ 'is-active': Number(form.status) === 1 }" @click="form.status = 1">在职</button>
                <button type="button" class="seg-item" :class="{ 'is-active': Number(form.status) === 0 }" @click="form.status = 0">停用</button>
              </div>
            </JFormField>
          </div>
        </section>

        <!-- 授课与简介 -->
        <section class="space-y-4">
          <div class="sheet-section-head">授课标准与简介</div>
          <JFormField label="默认单节课时" hint="分钟">
            <JInput v-model="form.defaultDuration" type="number" placeholder="60" />
          </JFormField>
          <JFormField label="教学简介" hint="展示于家长端与课程详情">
            <JTextarea v-model="form.introduction" :rows="4" placeholder="擅长科目、教龄背景、教学风格等…" />
          </JFormField>
        </section>
      </div>

      <template #footer>
        <JButton variant="secondary" @click="drawerOpen = false">取消</JButton>
        <JButton :loading="saving" @click="submit">{{ editingId ? '保存修改' : '确认建档' }}</JButton>
      </template>
    </JDrawer>
  </div>
</template>
