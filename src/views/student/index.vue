<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Plus, Search, Pencil, Trash2, RotateCcw } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JCopyButton from '@/components/ui/JCopyButton.vue'
import { getStudents, createStudent, updateStudent, deleteStudent } from '@/api/student'
import { getParents, type ParentBoundStudent } from '@/api/parent'
import { useUserStore } from '@/stores/user'
import { formatDateTimeShort } from '@/utils/date'
import { STUDENT_STATUS_OPTIONS, genderAvatarTone, genderBadgeText, genderBadgeTone, parentRelationAvatarTone } from '@/utils/selectOptions'
import { confirmAction, toast } from '@/composables/useToast'
import type { StudentItem } from '@/types/api'

const userStore = useUserStore()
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
  queryKey: ['students', page, pageSize, keyword, statusFilter],
  queryFn: () =>
    getStudents({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value.trim() || undefined,
      status: statusFilter.value !== undefined ? Number(statusFilter.value) : undefined
    }),
  staleTime: 0
})

// 仅在拥有家长管理权限时才拉取家长绑定关系作为双保险，避免无权限账号触发 403
const canQueryParents = computed(() => userStore.isAdmin || userStore.menuCodes.includes('parents'))
const { data: parentsRes } = useQuery({
  queryKey: ['parents', 'student-roster-lookup'],
  queryFn: () => getParents({ page: 1, pageSize: 200 }),
  enabled: canQueryParents,
  staleTime: 60_000
})

type LookupParentInfo = {
  parentId: number
  realName: string
  mobile?: string
  relation: string
}

const studentParentsLookup = computed(() => {
  const map = new Map<number, LookupParentInfo[]>()
  const items = (parentsRes.value?.items ?? []) as Array<{
    id: number
    realName: string
    mobile?: string
    relationDefault?: string
    students?: ParentBoundStudent[]
  }>
  for (const parent of items) {
    const defRel = (parent.relationDefault || '').trim()
    for (const stu of parent.students ?? []) {
      const sid = Number(stu.studentId)
      if (!Number.isFinite(sid) || sid <= 0) continue
      const rawRel = (stu.relation || '').trim()
      const effectiveRel =
        rawRel && rawRel !== '家长'
          ? rawRel
          : defRel || rawRel || '监护人'
      const arr = map.get(sid) ?? []
      if (!arr.some((x) => x.parentId === parent.id)) {
        arr.push({
          parentId: parent.id,
          realName: parent.realName,
          mobile: parent.mobile,
          relation: effectiveRel
        })
      }
      map.set(sid, arr)
    }
  }
  return map
})

const drawerOpen = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const form = reactive({
  realName: '',
  mobile: '',
  gender: 1,
  schoolName: '',
  grade: '',
  status: 1
})

function openCreate() {
  editingId.value = null
  form.realName = ''
  form.mobile = ''
  form.gender = 1
  form.schoolName = ''
  form.grade = ''
  form.status = 1
  drawerOpen.value = true
}

function openEdit(row: StudentItem) {
  editingId.value = row.id
  form.realName = row.realName
  form.mobile = row.mobile || ''
  form.gender = Number(row.gender) === 2 || String(row.gender) === '女' ? 2 : 1
  form.schoolName = row.schoolName || ''
  form.grade = row.grade || ''
  form.status = row.status ?? 1
  drawerOpen.value = true
}

async function submit() {
  if (!form.realName.trim()) {
    toast.warning('请填写学生姓名')
    return
  }
  saving.value = true
  try {
    const payload = {
      realName: form.realName.trim(),
      mobile: form.mobile.trim() || undefined,
      gender: Number(form.gender),
      schoolName: form.schoolName.trim() || undefined,
      grade: form.grade.trim() || undefined,
      status: Number(form.status)
    }
    if (editingId.value) {
      await updateStudent(editingId.value, payload)
      toast.success('学生档案已更新')
    } else {
      await createStudent(payload)
      toast.success('已新增学生档案')
    }
    drawerOpen.value = false
    queryClient.invalidateQueries({ queryKey: ['students'] })
    queryClient.invalidateQueries({ queryKey: ['options', 'students'] })
    queryClient.invalidateQueries({ queryKey: ['courses'] })
    queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    queryClient.invalidateQueries({ queryKey: ['parents'] })
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: StudentItem) {
  const ok = await confirmAction({
    title: `删除学生「${row.realName}」`,
    message: '删除后该学生档案与课时记录将被归档清除，确定继续吗？',
    confirmText: '确认删除',
    danger: true
  })
  if (!ok) return
  await deleteStudent(row.id)
  toast.success('已删除学生档案')
  queryClient.invalidateQueries({ queryKey: ['students'] })
  queryClient.invalidateQueries({ queryKey: ['options', 'students'] })
  queryClient.invalidateQueries({ queryKey: ['courses'] })
  queryClient.invalidateQueries({ queryKey: ['course-statistics'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  queryClient.invalidateQueries({ queryKey: ['parents'] })
}

function getRowParentChips(row: StudentItem) {
  const lookupList = studentParentsLookup.value.get(Number(row.id)) ?? []
  const lookupById = new Map(lookupList.map((x) => [x.parentId, x]))
  const lookupByName = new Map(lookupList.map((x) => [x.realName.trim(), x]))

  if (row.parentList && row.parentList.length) {
    return row.parentList.map((p) => {
      const rawRel = (p.relation || '').trim()
      const fallbackInfo = lookupById.get(Number(p.parentId)) || lookupByName.get((p.realName || '').trim())
      const relation =
        rawRel && rawRel !== '家长'
          ? rawRel
          : (fallbackInfo?.relation || rawRel || '监护人')
      const tone = parentRelationAvatarTone(relation)
      return {
        key: `p-${p.parentId}`,
        name: p.realName,
        avatarUrl: p.avatarUrl,
        mobile: p.mobile || fallbackInfo?.mobile,
        relation,
        tone,
        badgeTone: (tone === 'female' ? 'red' : tone === 'male' ? 'blue' : 'yellow') as 'red' | 'blue' | 'yellow'
      }
    })
  }

  if (lookupList.length) {
    return lookupList.map((p) => {
      const relation = (p.relation || '').trim() || '监护人'
      const tone = parentRelationAvatarTone(relation)
      return {
        key: `lp-${p.parentId}`,
        name: p.realName,
        avatarUrl: undefined as string | undefined,
        mobile: p.mobile,
        relation,
        tone,
        badgeTone: (tone === 'female' ? 'red' : tone === 'male' ? 'blue' : 'yellow') as 'red' | 'blue' | 'yellow'
      }
    })
  }

  const s = String(row.parents ?? '').trim()
  if (!s) return []
  return s
    .split(/\s*[\/、,，]\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part, idx) => {
      const m = part.match(/^(.+?)[(（](.+?)[)）]$/)
      const name = m ? m[1].trim() : part
      const relation = m ? m[2].trim() : (/(母|妈|奶|婆|姑|姨|父|爸|爷|公|叔|舅|监护人)/.test(part) ? part : '监护人')
      const tone = parentRelationAvatarTone(relation)
      return {
        key: `${idx}-${part}`,
        name,
        avatarUrl: undefined as string | undefined,
        mobile: undefined as string | undefined,
        relation,
        tone,
        badgeTone: (tone === 'female' ? 'red' : tone === 'male' ? 'blue' : 'yellow') as 'red' | 'blue' | 'yellow'
      }
    })
}

const columns: TableColumn<StudentItem>[] = [
  { key: 'realName', label: '学员' },
  { key: 'gender', label: '性别', align: 'center', width: '82px' },
  { key: 'studentNo', label: '学号', width: '132px' },
  { key: 'grade', label: '年级 / 学校' },
  { key: 'parents', label: '关联家长' },
  { key: 'remainingHours', label: '剩余课时', align: 'center', format: (r) => `${r.remainingHours ?? 0}` },
  { key: 'status', label: '状态', align: 'center' },
  { key: 'createdTime', label: '建档时间', format: (r) => formatDateTimeShort(r.createdTime) },
  { key: 'actions', label: '操作', align: 'right', width: '108px' }
]
</script>

<template>
  <div class="space-y-5">
    <JPageHeader
      title="学生名册"
      subtitle="管理学员档案、年级学校、关联家长与剩余课时"
      :tag="listRes?.total !== undefined ? `${listRes.total} 位学员` : undefined"
    >
      <template #actions>
        <JButton @click="openCreate">
          <Plus class="h-4 w-4" />
          新增学生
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
              <JInput v-model="keyword" placeholder="搜索姓名 / 学号 / 手机号" clearable @enter="page = 1">
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <div class="w-36">
              <JSelect
                v-model="statusFilter"
                placeholder="全部状态"
                clearable
                :options="STUDENT_STATUS_OPTIONS"
                @change="page = 1"
              />
            </div>
            <JButton v-if="hasFilters" variant="ghost" size="xs" @click="resetFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
          <div class="hidden text-xs text-ink-3 sm:block">
            支持按学号一键复制
          </div>
        </template>

        <template #cell-realName="{ row }">
          <div class="flex items-center gap-2.5">
            <JAvatarCard
              :name="row.realName"
              size="sm"
              :tone="genderAvatarTone(row.gender, 'male')"
              fallback="学"
              :subtitle="`学号：${row.studentNo || '未编学号'}`"
              :badge="genderBadgeText(row.gender)"
              :badge-tone="genderBadgeTone(row.gender)"
              :meta="[
                { label: '年级', value: row.grade },
                { label: '学校', value: row.schoolName },
                { label: '手机号', value: row.mobile },
                { label: '关联家长', value: row.parents },
                { label: '剩余课时', value: row.remainingHours !== undefined ? `${row.remainingHours} 课时` : '未开户' }
              ]"
              :footer-title="row.bound ? '已绑定微信' : '未绑定微信'"
            />
            <span class="font-semibold text-ink">{{ row.realName }}</span>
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

        <template #cell-studentNo="{ row }">
          <JCopyButton :text="row.studentNo" />
        </template>

        <template #cell-grade="{ row }">
          <span class="text-[13px] text-ink-2">{{ [row.grade, row.schoolName].filter(Boolean).join(' · ') || '—' }}</span>
        </template>

        <template #cell-parents="{ row }">
          <div v-if="getRowParentChips(row).length" class="flex items-center">
            <div class="flex items-center -space-x-2">
              <JAvatarCard
                v-for="p in getRowParentChips(row).slice(0, 4)"
                :key="p.key"
                ring
                :name="p.name"
                :avatar-url="p.avatarUrl"
                size="sm"
                :tone="p.tone"
                fallback="家"
                :subtitle="`关联学员：${row.realName}`"
                :badge="p.relation"
                :badge-tone="p.badgeTone"
                :meta="[
                  { label: '亲子关系', value: p.relation },
                  { label: '联系电话', value: p.mobile },
                  { label: '学生学号', value: row.studentNo },
                  { label: '学生年级', value: row.grade }
                ]"
                :footer-title="`学员 ${row.realName} 的${p.relation}`"
              />
              <span
                v-if="getRowParentChips(row).length > 4"
                class="relative z-10 inline-flex h-7 w-7 items-center justify-center rounded-full bg-paper-elevated text-[10px] font-bold text-ink-2 ring-2 ring-card"
              >
                +{{ getRowParentChips(row).length - 4 }}
              </span>
            </div>
            <span
              v-if="getRowParentChips(row).length === 1"
              class="ml-2 max-w-[92px] truncate text-xs font-medium text-ink-2"
            >
              {{ getRowParentChips(row)[0].name }}
            </span>
          </div>
          <span v-else class="text-xs text-ink-3">未绑定</span>
        </template>

        <template #cell-remainingHours="{ row }">
          <span class="num-tabular inline-flex items-center rounded-lg bg-paper-elevated/80 px-2 py-0.5 text-xs font-semibold text-ink">
            {{ row.remainingHours ?? 0 }} 课时
          </span>
        </template>

        <template #cell-status="{ row }">
          <JBadge :tone="row.status === 1 ? 'green' : 'neutral'" dot>
            {{ row.status === 1 ? '在读' : '停读' }}
          </JBadge>
        </template>

        <template #cell-actions="{ row }">
          <div class="flex justify-end gap-1">
            <JButton variant="ghost" size="xs" title="编辑学生" @click.stop="openEdit(row)">
              <Pencil class="h-3.5 w-3.5" />
            </JButton>
            <JButton variant="ghost" size="xs" title="删除学生" class="text-sk-red hover:bg-sk-red-face" @click.stop="handleDelete(row)">
              <Trash2 class="h-3.5 w-3.5" />
            </JButton>
          </div>
        </template>
      </JDataTable>
    </div>

    <JDrawer
      v-model:open="drawerOpen"
      :title="editingId ? '编辑学生档案' : '新增学生档案'"
      subtitle="维护学员基础身份、就读背景与在读状态"
      width="max-w-lg"
    >
      <div class="space-y-6">
        <!-- 柔光学员名片预览（无厚重边框） -->
        <div
          class="relative overflow-hidden rounded-[22px] p-5 transition-colors duration-300"
          :class="Number(form.gender) === 2
            ? 'border border-line-hair bg-gradient-to-br from-[#fdf2f4] via-[#faf4ee] to-[#f4ece4] dark:from-[#2c1f24] dark:via-[#221e1c] dark:to-[#1d1b19]'
            : 'border border-line-hair bg-gradient-to-br from-[#eef6fb] via-[#f4f6f4] to-[#efeae2] dark:from-[#1a2530] dark:via-[#1e2124] dark:to-[#1b1a18]'"
        >
          <div class="flex items-center gap-4">
            <div
              class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xl font-extrabold shadow-sm transition-colors duration-300"
              :class="Number(form.gender) === 2
                ? 'bg-gradient-to-br from-rose-500 to-rose-400 text-white'
                : 'bg-gradient-to-br from-sky-600 to-sky-500 text-white'"
            >
              {{ (form.realName.trim() || '学').charAt(0) }}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="truncate font-serif text-lg font-extrabold text-ink">
                  {{ form.realName.trim() || '未命名学员' }}
                </span>
                <JBadge :tone="Number(form.status) === 1 ? 'green' : 'neutral'" dot>
                  {{ Number(form.status) === 1 ? '在读' : '停读' }}
                </JBadge>
              </div>
              <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-2">
                <span>{{ Number(form.gender) === 2 ? '女生' : '男生' }}</span>
                <span class="text-ink-3">·</span>
                <span>{{ [form.grade.trim(), form.schoolName.trim()].filter(Boolean).join(' · ') || '暂未填写学校与年级' }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 基础身份 -->
        <section class="space-y-4">
          <div class="sheet-section-head">基础身份</div>
          <JFormField label="学生姓名" required>
            <JInput v-model="form.realName" placeholder="请输入学生真实姓名" />
          </JFormField>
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
                  男生
                </button>
                <button
                  type="button"
                  class="seg-item"
                  :class="Number(form.gender) === 2 && 'is-active !text-rose-600 dark:!text-rose-300'"
                  @click="form.gender = 2"
                >
                  <span class="h-1.5 w-1.5 rounded-full transition-colors" :class="Number(form.gender) === 2 ? 'bg-rose-500' : 'bg-transparent'" />
                  女生
                </button>
              </div>
            </JFormField>
            <JFormField label="在读状态">
              <div class="seg-track grid-cols-2">
                <button type="button" class="seg-item" :class="{ 'is-active': Number(form.status) === 1 }" @click="form.status = 1">在读</button>
                <button type="button" class="seg-item" :class="{ 'is-active': Number(form.status) === 0 }" @click="form.status = 0">停读</button>
              </div>
            </JFormField>
          </div>
        </section>

        <!-- 就读背景 -->
        <section class="space-y-4">
          <div class="sheet-section-head">就读背景与联系</div>
          <div class="grid grid-cols-2 gap-4">
            <JFormField label="年级">
              <JInput v-model="form.grade" placeholder="如：五年级" />
            </JFormField>
            <JFormField label="就读学校">
              <JInput v-model="form.schoolName" placeholder="如：实验小学" />
            </JFormField>
          </div>
          <JFormField label="联系电话" hint="选填">
            <JInput v-model="form.mobile" placeholder="可用于学员账号登录或课前提醒" />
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
