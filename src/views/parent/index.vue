<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Plus, Search, Pencil, Trash2, Link2, Unlink, ArrowLeftRight, RotateCcw, RefreshCw, Sparkles, User, Phone } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JAvatarStackPicker from '@/components/ui/JAvatarStackPicker.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatar from '@/components/ui/JAvatar.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JDialog from '@/components/ui/JDialog.vue'
import JFormField from '@/components/ui/JFormField.vue'
import {
  getParents,
  createParent,
  updateParent,
  deleteParent,
  bindStudent,
  unbindStudent,
  getParentStudents,
  type ParentBoundStudent
} from '@/api/parent'
import { getStudentOptions } from '@/api/student'
import { formatDateTimeShort } from '@/utils/date'
import { parentRelationAvatarTone, genderAvatarTone, genderBadgeText, genderBadgeTone } from '@/utils/selectOptions'
import { confirmAction, toast } from '@/composables/useToast'
import type { ParentItem } from '@/types/api'

const queryClient = useQueryClient()
const page = ref(1)
const pageSize = ref(10)
const keyword = ref('')

const hasFilters = computed(() => Boolean(keyword.value.trim()))
function resetFilters() {
  keyword.value = ''
  page.value = 1
}

const { data: listRes, isLoading, isFetching, refetch } = useQuery({
  queryKey: ['parents', page, pageSize, keyword],
  queryFn: () =>
    getParents({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value.trim() || undefined
    }),
  staleTime: 0
})

async function handleRefresh() {
  await refetch()
  toast.success('已刷新')
}

const { data: studentOpts } = useQuery({
  queryKey: ['options', 'students'],
  queryFn: () => getStudentOptions(),
  staleTime: 5 * 60_000
})

const studentPickerOptions = computed(() =>
  (studentOpts.value ?? []).map((s) => ({
    id: Number(s.id),
    label: s.realName,
    hint: s.studentNo || undefined,
    gender: s.gender
  }))
)
const studentOptsMap = computed(() => {
  const map = new Map<number, { gender?: number; studentNo?: string }>()
  for (const s of studentOpts.value ?? []) {
    map.set(Number(s.id), { gender: s.gender, studentNo: s.studentNo })
  }
  return map
})

const drawerOpen = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const form = reactive({
  realName: '',
  mobile: '',
  relationDefault: '母亲'
})

const relationPresets = ['母亲', '父亲', '监护人']

function relationBadgeClass(rel?: string) {
  if (rel === '母亲') return 'border-rose-500/25 bg-rose-500/12 text-rose-600 dark:text-rose-300'
  if (rel === '父亲') return 'border-sky-500/25 bg-sky-500/12 text-sky-700 dark:text-sky-300'
  return 'border-amber-500/25 bg-amber-500/12 text-amber-700 dark:text-amber-300'
}
function relationDotClass(rel?: string) {
  if (rel === '母亲') return 'bg-rose-500'
  if (rel === '父亲') return 'bg-sky-500'
  return 'bg-amber-500'
}
function relationSegActiveClass(rel: string) {
  if (rel === '母亲') return 'is-active !text-rose-600 dark:!text-rose-300'
  if (rel === '父亲') return 'is-active !text-sky-600 dark:!text-sky-300'
  return 'is-active !text-amber-700 dark:!text-amber-300'
}

function openCreate() {
  editingId.value = null
  form.realName = ''
  form.mobile = ''
  form.relationDefault = '母亲'
  drawerOpen.value = true
}

function openEdit(row: ParentItem) {
  editingId.value = row.id
  form.realName = row.realName
  form.mobile = row.mobile || ''
  form.relationDefault = row.relationDefault || '母亲'
  drawerOpen.value = true
}

async function submit() {
  if (!form.realName.trim()) {
    toast.warning('请填写家长姓名')
    return
  }
  const mobile = form.mobile.trim()
  if (!editingId.value && !mobile) {
    toast.warning('请填写 11 位手机号')
    return
  }
  if (mobile && !/^1\d{10}$/.test(mobile)) {
    toast.warning('请填写正确的 11 位大陆手机号')
    return
  }
  saving.value = true
  try {
    const payload = {
      realName: form.realName.trim(),
      mobile: mobile || undefined,
      relationDefault: form.relationDefault
    }
    if (editingId.value) {
      await updateParent(editingId.value, payload)
      toast.success('家长信息已更新')
    } else {
      await createParent(payload)
      toast.success('已新增家长档案')
    }
    drawerOpen.value = false
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['parents'] }),
      queryClient.refetchQueries({ queryKey: ['parents'] }),
      queryClient.invalidateQueries({ queryKey: ['students'] }),
      queryClient.refetchQueries({ queryKey: ['students'] }),
      queryClient.invalidateQueries({ queryKey: ['system', 'users'] })
    ])
  } finally {
    saving.value = false
  }
}

async function handleDelete(row: ParentItem) {
  const ok = await confirmAction({
    title: `删除家长「${row.realName}」`,
    message: '删除后将解除该家长账号关联并清除档案，确定继续吗？',
    confirmText: '确认删除',
    danger: true
  })
  if (!ok) return
  await deleteParent(row.id)
  toast.success('已删除家长档案')
  queryClient.invalidateQueries({ queryKey: ['parents'] })
  queryClient.invalidateQueries({ queryKey: ['students'] })
  queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  queryClient.invalidateQueries({ queryKey: ['system', 'users'] })
}

type ParentRowWithStudents = ParentItem & { students?: ParentBoundStudent[] }

// 绑定/解绑学生弹窗
const bindOpen = ref(false)
const bindTarget = ref<ParentRowWithStudents | null>(null)
const boundStudents = ref<ParentBoundStudent[]>([])
const loadingBound = ref(false)
const bindForm = reactive({ studentIds: [] as number[], relation: '母亲' })
const binding = ref(false)

function resolveStudentGender(stu: { studentId?: number; id?: number; gender?: number | null }): number | undefined {
  if (stu.gender === 1 || stu.gender === 2) return stu.gender
  const sid = Number(stu.studentId ?? stu.id)
  const hit = (studentOpts.value ?? []).find((s) => Number(s.id) === sid)
  return hit?.gender
}

const selectedBindStudentGender = computed<number | undefined>(() => {
  const firstId = bindForm.studentIds[0] ?? boundStudents.value[0]?.studentId
  if (!firstId) return undefined
  const boundHit = boundStudents.value.find((s) => Number(s.studentId) === Number(firstId))
  return resolveStudentGender({ studentId: Number(firstId), gender: boundHit?.gender })
})

const selectedBindStudentName = computed(() => {
  if (bindForm.studentIds.length) {
    const names = bindForm.studentIds.map(
      (id) =>
        (studentOpts.value ?? []).find((s) => Number(s.id) === Number(id))?.realName ||
        boundStudents.value.find((s) => Number(s.studentId) === Number(id))?.realName ||
        `学员 #${id}`
    )
    return names.length === 1 ? names[0] : `${names[0]} 等 ${names.length} 人`
  }
  if (boundStudents.value.length) return boundStudents.value[0].realName
  return '待选择学生'
})

async function refreshBoundStudents(parentId: number) {
  loadingBound.value = true
  try {
    const list = await getParentStudents(parentId)
    boundStudents.value = list ?? []
    if (bindTarget.value && bindTarget.value.id === parentId) {
      bindTarget.value = { ...bindTarget.value, studentCount: boundStudents.value.length, students: boundStudents.value }
    }
  } catch {
    // 保留已有列表展示，不阻断弹窗
  } finally {
    loadingBound.value = false
  }
}

function openBind(row: ParentRowWithStudents) {
  bindTarget.value = row
  boundStudents.value = Array.isArray(row.students) ? [...row.students] : []
  bindForm.studentIds = boundStudents.value.map((s) => Number(s.studentId))
  bindForm.relation = boundStudents.value[0]?.relation || row.relationDefault || '母亲'
  bindOpen.value = true
  void refreshBoundStudents(row.id)
}

function selectBoundStudent(item: ParentBoundStudent) {
  const sid = Number(item.studentId)
  if (!bindForm.studentIds.includes(sid)) {
    bindForm.studentIds = [...bindForm.studentIds, sid]
  }
  bindForm.relation = item.relation || bindTarget.value?.relationDefault || '母亲'
}

async function submitBind() {
  if (!bindTarget.value || !bindForm.studentIds.length) {
    toast.warning('请至少选择一位要绑定的学生')
    return
  }
  binding.value = true
  try {
    const boundMap = new Map(boundStudents.value.map((s) => [Number(s.studentId), s]))
    const selectedIds = Array.from(new Set(bindForm.studentIds.map(Number).filter((n) => Number.isFinite(n) && n > 0)))
    const toSync = selectedIds.filter((sid) => {
      const existing = boundMap.get(sid)
      return !existing || (existing.relation || '').trim() !== bindForm.relation.trim()
    })

    if (!toSync.length) {
      toast.info('所选学生已绑定且关系称谓未变更')
      return
    }

    for (const sid of toSync) {
      await bindStudent(bindTarget.value.id, {
        studentId: sid,
        relation: bindForm.relation
      })
    }
    toast.success(toSync.length > 1 ? `已同步绑定 ${toSync.length} 位学生` : '绑定成功')
    await refreshBoundStudents(bindTarget.value.id)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['parents'] }),
      queryClient.refetchQueries({ queryKey: ['parents'] }),
      queryClient.invalidateQueries({ queryKey: ['students'] }),
      queryClient.refetchQueries({ queryKey: ['students'] })
    ])
  } finally {
    binding.value = false
  }
}

async function handleUnbindStudent(studentId?: number, studentName?: string) {
  const targetStudentId = studentId ?? bindForm.studentIds[0]
  if (!bindTarget.value || !targetStudentId) {
    toast.warning('请先选择要解绑的学生')
    return
  }
  const label = studentName || selectedBindStudentName.value
  const ok = await confirmAction({
    title: '解除亲子绑定',
    message: `确定解除「${bindTarget.value.realName}」与「${label}」的绑定关系吗？`,
    confirmText: '确认解绑',
    danger: true
  })
  if (!ok) return
  binding.value = true
  try {
    const parentId = bindTarget.value.id
    await unbindStudent(parentId, targetStudentId)
    toast.success('已解除绑定')
    // 立即同步本地弹窗与选中态，避免接口重拉前或异常时界面残留旧数据
    boundStudents.value = boundStudents.value.filter((s) => Number(s.studentId) !== Number(targetStudentId))
    bindForm.studentIds = bindForm.studentIds.filter((id) => Number(id) !== Number(targetStudentId))
    if (bindTarget.value && bindTarget.value.id === parentId) {
      bindTarget.value = {
        ...bindTarget.value,
        studentCount: boundStudents.value.length,
        students: [...boundStudents.value]
      }
    }
    await refreshBoundStudents(parentId)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['parents'] }),
      queryClient.refetchQueries({ queryKey: ['parents'] }),
      queryClient.invalidateQueries({ queryKey: ['students'] }),
      queryClient.refetchQueries({ queryKey: ['students'] })
    ])
  } finally {
    binding.value = false
  }
}

const columns: TableColumn<ParentItem>[] = [
  { key: 'realName', label: '家长姓名' },
  { key: 'mobile', label: '手机号' },
  { key: 'relationDefault', label: '默认称谓', align: 'center' },
  { key: 'studentCount', label: '已绑学生', width: '210px' },
  { key: 'createdTime', label: '建档时间', format: (r) => formatDateTimeShort(r.createdTime) },
  { key: 'actions', label: '操作', align: 'right', width: '160px' }
]
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="家长联系簿" subtitle="维护家长档案与亲子关系绑定/解绑，便于课后通知与报告推送">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <JButton @click="openCreate">
          <Plus class="h-4 w-4" />
          新增家长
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
              <JInput v-model="keyword" placeholder="搜索家长姓名或手机号" clearable @enter="page = 1">
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <JButton v-if="hasFilters" variant="ghost" size="xs" @click="resetFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
        </template>

        <template #cell-realName="{ row }">
          <div class="flex items-center gap-2.5">
            <JAvatarCard
              :name="row.realName"
              size="sm"
              :tone="parentRelationAvatarTone(row.relationDefault)"
              fallback="家"
              :subtitle="row.mobile ? `手机：${row.mobile}` : '家长档案'"
              :badge="row.relationDefault || '监护人'"
              :badge-tone="parentRelationAvatarTone(row.relationDefault) === 'female' ? 'red' : parentRelationAvatarTone(row.relationDefault) === 'male' ? 'blue' : 'yellow'"
              :stats="[
                { label: '默认关系', value: row.relationDefault || '监护人' },
                { label: '已绑学员', value: `${row.studentCount} 位` }
              ]"
              :meta="[
                { label: '联系电话', value: row.mobile }
              ]"
              :tags="((row as ParentRowWithStudents).students ?? []).map((s) => `${s.realName}${s.grade ? '·' + s.grade : ''}`)"
              footer-title="点击右侧链接按钮可维护亲子绑定"
            />
            <span class="font-bold text-ink">{{ row.realName }}</span>
          </div>
        </template>
        <template #cell-relationDefault="{ row }">
          <span
            class="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
            :class="relationBadgeClass(row.relationDefault)"
          >
            <span class="h-1.5 w-1.5 rounded-full" :class="relationDotClass(row.relationDefault)" />
            {{ row.relationDefault || '家长' }}
          </span>
        </template>
        <template #cell-studentCount="{ row }">
          <div v-if="(row as ParentRowWithStudents).students?.length" class="flex items-center">
            <div class="flex items-center -space-x-2">
              <JAvatarCard
                v-for="stu in ((row as ParentRowWithStudents).students ?? []).slice(0, 5)"
                :key="stu.studentId"
                ring
                :name="stu.realName"
                :avatar-url="(stu as any).avatarUrl"
                size="sm"
                :tone="genderAvatarTone((stu as any).gender ?? studentOptsMap.get(Number(stu.studentId))?.gender, 'male')"
                fallback="学"
                :subtitle="`学号：${(stu as any).studentNo || studentOptsMap.get(Number(stu.studentId))?.studentNo || '未编学号'}`"
                :badge="genderBadgeText((stu as any).gender ?? studentOptsMap.get(Number(stu.studentId))?.gender) || stu.relation || '学员'"
                :badge-tone="genderBadgeTone((stu as any).gender ?? studentOptsMap.get(Number(stu.studentId))?.gender)"
                :stats="[
                  { label: '亲子关系', value: stu.relation || row.relationDefault || '监护人' },
                  { label: '在读年级', value: stu.grade || '未填写' }
                ]"
                :meta="[
                  { label: '就读学校', value: (stu as any).schoolName },
                  { label: '联系电话', value: (stu as any).mobile }
                ]"
                :footer-title="`家长：${row.realName}（${stu.relation || row.relationDefault || '监护人'}）`"
              />
              <span
                v-if="((row as ParentRowWithStudents).students?.length ?? 0) > 5"
                class="num-tabular relative z-0 inline-flex h-7 w-7 items-center justify-center rounded-full border border-line-weak bg-paper-elevated text-[10px] font-bold text-ink-2 ring-2 ring-card"
              >
                +{{ ((row as ParentRowWithStudents).students?.length ?? 0) - 5 }}
              </span>
            </div>
            <span
              v-if="(row as ParentRowWithStudents).students?.length === 1"
              class="ml-2.5 max-w-[92px] truncate text-xs font-medium text-ink-2"
            >
              {{ (row as ParentRowWithStudents).students![0].realName }}
            </span>
          </div>
          <span v-else class="text-xs text-ink-3">未绑定学生</span>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex justify-end gap-1">
            <JButton variant="ghost" size="xs" title="绑定/解绑学生" @click.stop="openBind(row)">
              <Link2 class="h-3.5 w-3.5 text-sk-blue" />
            </JButton>
            <JButton variant="ghost" size="xs" title="编辑家长" @click.stop="openEdit(row)">
              <Pencil class="h-3.5 w-3.5" />
            </JButton>
            <JButton variant="ghost" size="xs" title="删除家长" class="text-sk-red hover:bg-sk-red-face" @click.stop="handleDelete(row)">
              <Trash2 class="h-3.5 w-3.5" />
            </JButton>
          </div>
        </template>
      </JDataTable>
    </div>

    <JDrawer
      v-model:open="drawerOpen"
      :title="editingId ? '编辑家长档案' : '新增家长档案'"
      subtitle="维护家长联系信息与默认家庭称谓"
      width="max-w-xl"
    >
      <div class="space-y-5">
        <!-- 顶部：深墨香槟金实时预览家长名片卡 -->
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
                {{ (form.realName.trim() || '家').charAt(0) }}
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-[#cbb794]/80 uppercase">
                  <Sparkles class="h-3 w-3 text-[#dfc38d]" />
                  <span>PARENT PROFILE</span>
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-2">
                  <span class="truncate font-serif text-base font-bold text-[#fbf7f0]">
                    {{ form.realName.trim() || '未命名家长' }}
                  </span>
                  <span class="rounded bg-white/10 px-1.5 py-0.5 text-[10.5px] font-medium text-[#e6cca0]">
                    {{ form.relationDefault || '家长' }}
                  </span>
                </div>
                <div class="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-[#b8ab96]">
                  <Phone class="h-3 w-3 text-[#dfc38d]/80" />
                  <span>{{ form.mobile.trim() || '请填写 11 位手机号（用于小程序登录）' }}</span>
                </div>
              </div>
            </div>

            <span class="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#dfc38d]/30 bg-[#dfc38d]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#f3dfb8]">
              家校联络人
            </span>
          </div>
        </div>

        <!-- 分组卡片：联系与家庭称谓 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center gap-2 border-b border-line-hair pb-3">
            <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <User class="h-3.5 w-3.5" />
            </span>
            <div>
              <h4 class="text-sm font-bold text-ink">联系与家庭称谓</h4>
              <p class="text-[11px] text-ink-3">建档后支持绑定多位学员并同步课后报告推送</p>
            </div>
          </div>

          <div class="space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <JFormField label="家长姓名" required>
                <JInput v-model="form.realName" placeholder="请输入家长真实姓名" />
              </JFormField>
              <JFormField label="手机号" :required="!editingId">
                <JInput v-model="form.mobile" placeholder="请输入 11 位手机号" />
              </JFormField>
            </div>

            <JFormField label="默认称谓" hint="绑定学员时自动带出该家庭称谓">
              <div class="seg-track grid-cols-3">
                <button
                  v-for="rel in relationPresets"
                  :key="rel"
                  type="button"
                  class="seg-item"
                  :class="form.relationDefault === rel && relationSegActiveClass(rel)"
                  @click="form.relationDefault = rel"
                >
                  <span class="h-1.5 w-1.5 rounded-full transition-colors" :class="form.relationDefault === rel ? relationDotClass(rel) : 'bg-transparent'" />
                  {{ rel }}
                </button>
              </div>
            </JFormField>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="flex w-full items-center justify-between gap-3">
          <span class="hidden text-[11.5px] text-ink-3 sm:inline">
            {{ editingId ? '修改后同步更新家校联系记录' : '保存后可在列表中点击链接图标绑定孩子' }}
          </span>
          <div class="ml-auto flex items-center gap-2">
            <JButton variant="secondary" @click="drawerOpen = false">取消</JButton>
            <JButton :loading="saving" @click="submit">{{ editingId ? '保存修改' : '确认保存' }}</JButton>
          </div>
        </div>
      </template>
    </JDrawer>

    <JDialog
      v-model:open="bindOpen"
      title="亲子关系管理"
      subtitle="绑定后家长可在小程序端同步查收孩子的课表、作业、反馈与课时明细"
      width="max-w-md"
    >
      <div class="space-y-5">
        <!-- 实时亲子关联关系图 -->
        <div class="flex items-center justify-between gap-2 rounded-2xl border border-line-hair bg-gradient-to-r from-[#faf3e8] via-paper/70 to-[#eef6fb] px-4 py-4 dark:from-[#2b231c] dark:via-paper/70 dark:to-[#1a2530]">
          <div class="min-w-0 flex-1 text-center">
            <div class="mx-auto flex justify-center">
              <JAvatar
                :name="bindTarget?.realName"
                size="md"
                :tone="parentRelationAvatarTone(bindForm.relation || bindTarget?.relationDefault)"
                fallback="家"
                class="!h-10 !w-10 !rounded-xl !text-sm shadow-xs"
              />
            </div>
            <div class="mt-1.5 truncate text-xs font-bold text-ink">{{ bindTarget?.realName }}</div>
            <div class="text-[10px] text-ink-3">已绑 {{ boundStudents.length }} 位</div>
          </div>

          <div class="flex flex-col items-center gap-1 px-2">
            <span class="rounded-full bg-card px-2.5 py-0.5 text-[10px] font-bold text-accent shadow-2xs">
              {{ bindForm.relation }}
            </span>
            <ArrowLeftRight class="h-4 w-4 text-ink-3" />
          </div>

          <div class="min-w-0 flex-1 text-center">
            <div class="mx-auto flex justify-center">
              <JAvatar
                v-if="bindForm.studentIds.length || boundStudents.length"
                :name="selectedBindStudentName"
                size="md"
                :tone="genderAvatarTone(selectedBindStudentGender, 'male')"
                fallback="学"
                class="!h-10 !w-10 !rounded-xl !text-sm shadow-xs"
              />
              <div
                v-else
                class="flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-line bg-card/70 text-sm font-extrabold text-ink-3"
              >
                ?
              </div>
            </div>
            <div class="mt-1.5 truncate text-xs font-bold" :class="bindForm.studentIds.length || boundStudents.length ? 'text-ink' : 'text-ink-3'">
              {{ selectedBindStudentName }}
            </div>
            <div class="text-[10px] text-ink-3">{{ bindForm.studentIds.length ? `已选 ${bindForm.studentIds.length} 人` : '已绑学员' }}</div>
          </div>
        </div>

        <!-- 已绑定孩子清单 -->
        <section class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-ink-2">已绑定孩子</span>
            <span class="text-[11px] text-ink-3">{{ loadingBound ? '同步中…' : `共 ${boundStudents.length} 位` }}</span>
          </div>
          <div v-if="boundStudents.length" class="space-y-1.5">
            <div
              v-for="stu in boundStudents"
              :key="stu.studentId"
              class="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors"
              :class="bindForm.studentIds.includes(Number(stu.studentId))
                ? 'border-accent/40 bg-accent-soft/45'
                : 'border-line-hair bg-paper/55 hover:bg-paper'"
              @click="selectBoundStudent(stu)"
            >
              <div class="flex min-w-0 cursor-pointer items-center gap-2.5">
                <JAvatarCard
                  :name="stu.realName"
                  :avatar-url="stu.avatarUrl"
                  size="sm"
                  :tone="genderAvatarTone(resolveStudentGender(stu), 'male')"
                  fallback="学"
                  :subtitle="stu.studentNo ? `学号：${stu.studentNo}` : '已绑定学员'"
                  :badge="genderBadgeText(resolveStudentGender(stu)) || '学员'"
                  :badge-tone="genderBadgeTone(resolveStudentGender(stu))"
                  :meta="[
                    { label: '亲子关系', value: stu.relation || bindTarget?.relationDefault || '监护人' },
                    { label: '所在年级', value: stu.grade },
                    { label: '就读学校', value: stu.schoolName },
                    { label: '联系电话', value: stu.mobile }
                  ]"
                  :footer-title="`家长：${bindTarget?.realName || ''}（${stu.relation || bindTarget?.relationDefault || '监护人'}）`"
                />
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="truncate text-xs font-bold text-ink">{{ stu.realName }}</span>
                    <JBadge tone="accent">{{ stu.relation }}</JBadge>
                  </div>
                  <div v-if="stu.grade" class="text-[10px] text-ink-3">{{ stu.grade }}</div>
                </div>
              </div>
              <JButton
                variant="ghost"
                size="xs"
                class="shrink-0 text-sk-red hover:bg-sk-red-face"
                :loading="binding"
                @click.stop="handleUnbindStudent(stu.studentId, stu.realName)"
              >
                <Unlink class="h-3 w-3" /> 解绑
              </JButton>
            </div>
          </div>
          <div v-else-if="!loadingBound" class="rounded-xl border border-dashed border-line-weak bg-paper/40 px-3 py-2.5 text-center text-xs text-ink-3">
            暂未绑定任何孩子，可在下方选择学员建立亲子关联
          </div>
        </section>

        <JFormField label="新增 / 调整绑定学生" required>
          <JAvatarStackPicker
            v-model="bindForm.studentIds"
            :options="studentPickerOptions"
            empty-text="未选择学员"
            search-placeholder="搜索学员姓名或学号…"
          />
        </JFormField>

        <JFormField label="关系称谓">
          <div class="seg-track grid-cols-3">
            <button
              v-for="rel in relationPresets"
              :key="rel"
              type="button"
              class="seg-item"
              :class="bindForm.relation === rel && relationSegActiveClass(rel)"
              @click="bindForm.relation = rel"
            >
              <span class="h-1.5 w-1.5 rounded-full transition-colors" :class="bindForm.relation === rel ? relationDotClass(rel) : 'bg-transparent'" />
              {{ rel }}
            </button>
          </div>
        </JFormField>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="bindOpen = false">取消</JButton>
        <JButton :loading="binding" @click="submitBind">确认绑定</JButton>
      </template>
    </JDialog>
  </div>
</template>
