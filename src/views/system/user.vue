<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Plus, Search, Pencil, Shield, Check, RotateCcw, RefreshCw, Sparkles, User, SlidersHorizontal } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JDialog from '@/components/ui/JDialog.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JSwitch from '@/components/ui/JSwitch.vue'
import { getUsers, createUser, updateUser, getRoles, assignRoles } from '@/api/system'
import { useUserStore } from '@/stores/user'
import { formatDateTimeShort } from '@/utils/date'
import { genderAvatarTone, parentRelationAvatarTone } from '@/utils/selectOptions'
import { toast } from '@/composables/useToast'
import type { UserItem, RoleItem } from '@/types/api'

const userStore = useUserStore()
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
  queryKey: ['system', 'users', page, pageSize, keyword],
  queryFn: () =>
    getUsers({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value.trim() || undefined
    })
})

async function handleRefresh() {
  await refetch()
  toast.success('账号列表已刷新')
}

function resolveUserAvatarTone(row: UserItem) {
  if (row.gender === 1 || row.gender === 2) {
    return genderAvatarTone(row.gender)
  }
  if (row.relationDefault) {
    return parentRelationAvatarTone(row.relationDefault)
  }
  return row.userTypeName?.includes('管理') ? 'accent' : 'male'
}

const { data: roles, isLoading: loadingRoles } = useQuery<RoleItem[]>({
  queryKey: ['system', 'roles'],
  queryFn: () => getRoles(),
  staleTime: 5 * 60_000
})

const drawerOpen = ref(false)
const saving = ref(false)
const editingId = ref<number | null>(null)
const form = reactive({
  nickname: '',
  mobile: '',
  userType: 3,
  relationDefault: '母亲',
  status: 1
})

const userTypeOptions = [
  { label: '机构管理员', value: 2, desc: '管理后台全局教务' },
  { label: '教师', value: 3, desc: '授课、排课与批改' },
  { label: '学生', value: 4, desc: '查看课表与交作业' },
  { label: '家长', value: 5, desc: '查收反馈与课时' }
]

const currentUserTypeLabel = computed(
  () => userTypeOptions.find((x) => x.value === Number(form.userType))?.label || '教师'
)

const userStatusBool = computed({
  get: () => Number(form.status) === 1,
  set: (val: boolean) => {
    form.status = val ? 1 : 0
  }
})

function openCreate() {
  editingId.value = null
  form.nickname = ''
  form.mobile = ''
  form.userType = 3
  form.relationDefault = '母亲'
  form.status = 1
  drawerOpen.value = true
}

function openEdit(row: UserItem) {
  editingId.value = row.id
  form.nickname = row.nickname
  form.mobile = row.mobile || ''
  form.userType = row.userType ?? 3
  form.relationDefault = row.relationDefault || '母亲'
  form.status = row.status ?? 1
  drawerOpen.value = true
}

async function submit() {
  if (!form.nickname.trim()) {
    toast.warning('请填写用户昵称')
    return
  }
  saving.value = true
  try {
    const payload = {
      nickname: form.nickname.trim(),
      mobile: form.mobile.trim() || undefined,
      userType: Number(form.userType),
      relationDefault: Number(form.userType) === 5 ? form.relationDefault : undefined,
      status: Number(form.status)
    }
    if (editingId.value) {
      await updateUser(editingId.value, payload)
      toast.success('用户信息已更新')
    } else {
      await createUser(payload)
      toast.success('用户已创建')
    }
    drawerOpen.value = false
    queryClient.invalidateQueries({ queryKey: ['system', 'users'] })
  } finally {
    saving.value = false
  }
}

// 角色分配弹窗
const roleDialogOpen = ref(false)
const roleTarget = ref<UserItem | null>(null)
const selectedRoleIds = ref<number[]>([])
const savingRoles = ref(false)
const rolesHydrated = ref(false)

function hydrateSelectedRoles(row: UserItem | null, roleList?: RoleItem[]) {
  if (!row || !roleList?.length) return
  selectedRoleIds.value = roleList
    .filter((r) => row.roles?.includes(r.roleCode) || row.roles?.includes(r.roleName))
    .map((r) => r.id)
  rolesHydrated.value = true
}

watch(
  () => [roleDialogOpen.value, roles.value] as const,
  ([open, list]) => {
    if (open && !rolesHydrated.value && list?.length && roleTarget.value) {
      hydrateSelectedRoles(roleTarget.value, list)
    }
  }
)

function openAssignRoles(row: UserItem) {
  roleTarget.value = row
  rolesHydrated.value = false
  selectedRoleIds.value = []
  if (roles.value?.length) {
    hydrateSelectedRoles(row, roles.value)
  }
  roleDialogOpen.value = true
}

function toggleRole(id: number) {
  const idx = selectedRoleIds.value.indexOf(id)
  if (idx === -1) selectedRoleIds.value.push(id)
  else selectedRoleIds.value.splice(idx, 1)
}

async function submitRoles() {
  if (!roleTarget.value || loadingRoles.value || !roles.value?.length) return
  const targetId = roleTarget.value.id
  savingRoles.value = true
  try {
    await assignRoles(targetId, selectedRoleIds.value)
    toast.success('角色分配已更新')
    roleDialogOpen.value = false
    queryClient.invalidateQueries({ queryKey: ['system', 'users'] })
    if (Number(targetId) === Number(userStore.profile?.id)) {
      await userStore.loadProfile({ silent: true }).catch(() => undefined)
    }
  } finally {
    savingRoles.value = false
  }
}

const columns: TableColumn<UserItem>[] = [
  { key: 'nickname', label: '昵称' },
  { key: 'mobile', label: '手机号' },
  { key: 'userTypeName', label: '身份类型', align: 'center' },
  { key: 'roles', label: '角色' },
  { key: 'status', label: '状态', align: 'center' },
  { key: 'lastLoginTime', label: '最近登录', format: (r) => (r.lastLoginTime ? formatDateTimeShort(r.lastLoginTime) : '从未') },
  { key: 'actions', label: '操作', align: 'right', width: '130px' }
]
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="账号与用户管理" subtitle="统一管理管理员、教师、学生与家长账号及其角色归属">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <JButton @click="openCreate">
          <Plus class="h-4 w-4" />
          新增账号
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
              <JInput v-model="keyword" placeholder="搜索昵称或手机号" clearable @enter="page = 1">
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <JButton v-if="hasFilters" variant="ghost" size="xs" @click="resetFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
        </template>

        <template #cell-nickname="{ row }">
          <div class="flex items-center gap-2.5">
            <JAvatarCard
              :name="row.nickname"
              size="sm"
              :tone="resolveUserAvatarTone(row)"
              fallback="账"
              :subtitle="row.mobile ? `手机：${row.mobile}` : '系统账号'"
              :badge="row.userTypeName || '系统账号'"
              :badge-tone="row.userTypeName?.includes('管理') ? 'red' : row.userTypeName?.includes('师') ? 'blue' : row.userTypeName?.includes('家长') ? 'yellow' : 'green'"
              :meta="[
                { label: '手机号', value: row.mobile },
                { label: '状态', value: row.status === 1 ? '正常启用' : '已停用' }
              ]"
              :footer-title="row.lastLoginTime ? `最近登录：${formatDateTimeShort(row.lastLoginTime)}` : '从未登录'"
            />
            <span class="font-bold text-ink">{{ row.nickname }}</span>
          </div>
        </template>
        <template #cell-userTypeName="{ row }">
          <JBadge :tone="row.userTypeName?.includes('管理') ? 'red' : row.userTypeName?.includes('师') ? 'blue' : row.userTypeName?.includes('家长') ? 'yellow' : 'green'" dot>
            {{ row.userTypeName }}
          </JBadge>
        </template>
        <template #cell-roles="{ row }">
          <div class="flex flex-wrap gap-1">
            <JBadge v-for="r in row.roles" :key="r" tone="accent">{{ r }}</JBadge>
            <span v-if="!row.roles?.length" class="text-xs text-ink-3">未分配</span>
          </div>
        </template>
        <template #cell-status="{ row }">
          <JBadge :tone="row.status === 1 ? 'green' : 'neutral'" dot>
            {{ row.status === 1 ? '启用' : '停用' }}
          </JBadge>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex justify-end gap-1">
            <JButton variant="ghost" size="xs" title="分配角色" @click.stop="openAssignRoles(row)">
              <Shield class="h-3.5 w-3.5 text-accent" />
            </JButton>
            <JButton variant="ghost" size="xs" title="编辑账号" @click.stop="openEdit(row)">
              <Pencil class="h-3.5 w-3.5" />
            </JButton>
          </div>
        </template>
      </JDataTable>
    </div>

    <JDrawer
      v-model:open="drawerOpen"
      :title="editingId ? '编辑账号信息' : '新增系统账号'"
      subtitle="配置登录凭证、身份类型与账号启停状态"
      width="max-w-xl"
    >
      <div class="space-y-5">
        <!-- 顶部：深墨香槟金实时预览账号名片卡 -->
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
                {{ (form.nickname.trim() || '账').charAt(0) }}
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-[#cbb794]/80 uppercase">
                  <Sparkles class="h-3 w-3 text-[#dfc38d]" />
                  <span>ACCOUNT PROFILE</span>
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-2">
                  <span class="truncate font-serif text-base font-bold text-[#fbf7f0]">
                    {{ form.nickname.trim() || '未命名账号' }}
                  </span>
                  <span class="rounded bg-white/10 px-1.5 py-0.5 text-[10.5px] font-medium text-[#e6cca0]">
                    {{ currentUserTypeLabel }}
                  </span>
                </div>
                <div class="mt-1 font-mono text-[11px] text-[#b8ab96]">
                  {{ form.mobile.trim() || '暂未绑定登录手机号' }}
                </div>
              </div>
            </div>

            <span
              class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              :class="
                userStatusBool
                  ? 'border-emerald-400/30 bg-emerald-400/12 text-emerald-300'
                  : 'border-white/15 bg-white/10 text-white/65'
              "
            >
              <span class="h-1.5 w-1.5 rounded-full" :class="userStatusBool ? 'bg-emerald-400' : 'bg-white/50'" />
              {{ userStatusBool ? '启用中' : '已停用' }}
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
              <h4 class="text-sm font-bold text-ink">基础信息</h4>
              <p class="text-[11px] text-ink-3">设置账号显示昵称与登录绑定手机号</p>
            </div>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <JFormField label="昵称 / 姓名" required>
              <JInput v-model="form.nickname" placeholder="请输入昵称或真实姓名" />
            </JFormField>
            <JFormField label="手机号">
              <JInput v-model="form.mobile" placeholder="用于登录与找回" />
            </JFormField>
          </div>
        </div>

        <!-- 分组卡片 2：身份与启停状态 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center gap-2 border-b border-line-hair pb-3">
            <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <SlidersHorizontal class="h-3.5 w-3.5" />
            </span>
            <div>
              <h4 class="text-sm font-bold text-ink">身份与启停状态</h4>
              <p class="text-[11px] text-ink-3">按身份类型匹配默认角色并控制账号登录权限</p>
            </div>
          </div>

          <div class="space-y-4">
            <JFormField label="身份类型">
              <div class="grid grid-cols-2 gap-2.5">
                <button
                  v-for="opt in userTypeOptions"
                  :key="opt.value"
                  type="button"
                  class="flex cursor-pointer items-start gap-2.5 rounded-2xl border p-3 text-left transition-all duration-200"
                  :class="Number(form.userType) === opt.value
                    ? 'border-accent/55 bg-accent-soft/55 shadow-[0_6px_16px_-8px_rgba(199,69,42,0.28)]'
                    : 'border-line-weak/90 bg-card/80 hover:border-line hover:bg-card'"
                  @click="form.userType = opt.value"
                >
                  <span
                    class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors"
                    :class="Number(form.userType) === opt.value ? 'border-accent bg-accent' : 'border-line'"
                  >
                    <span v-if="Number(form.userType) === opt.value" class="h-1.5 w-1.5 rounded-full bg-white" />
                  </span>
                  <div>
                    <div class="text-xs font-bold text-ink">{{ opt.label }}</div>
                    <div class="mt-0.5 text-[11px] text-ink-3">{{ opt.desc }}</div>
                  </div>
                </button>
              </div>
            </JFormField>

            <JFormField v-if="Number(form.userType) === 5" label="默认家庭称谓">
              <div class="seg-track grid-cols-3">
                <button type="button" class="seg-item" :class="{ 'is-active': form.relationDefault === '母亲' }" @click="form.relationDefault = '母亲'">母亲</button>
                <button type="button" class="seg-item" :class="{ 'is-active': form.relationDefault === '父亲' }" @click="form.relationDefault = '父亲'">父亲</button>
                <button type="button" class="seg-item" :class="{ 'is-active': form.relationDefault === '监护人' }" @click="form.relationDefault = '监护人'">监护人</button>
              </div>
            </JFormField>

            <JFormField label="账号启停状态">
              <div class="flex items-center justify-between gap-3 rounded-2xl border border-line-weak bg-card/85 px-4 py-2.5">
                <div class="min-w-0">
                  <div class="text-xs font-bold text-ink">
                    {{ userStatusBool ? '账号正常启用' : '账号已停用' }}
                  </div>
                  <div class="mt-0.5 text-[11px] text-ink-3">
                    {{ userStatusBool ? '允许正常登录 Web 后台及关联小程序端' : '停用后将禁止该账号继续登录系统' }}
                  </div>
                </div>
                <JSwitch v-model="userStatusBool" />
              </div>
            </JFormField>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="flex w-full items-center justify-between gap-3">
          <span class="hidden text-[11.5px] text-ink-3 sm:inline">
            {{ editingId ? '修改后立即生效于登录鉴权' : '新建账号默认使用系统初始密码' }}
          </span>
          <div class="ml-auto flex items-center gap-2">
            <JButton variant="secondary" @click="drawerOpen = false">取消</JButton>
            <JButton :loading="saving" @click="submit">{{ editingId ? '保存修改' : '确认创建' }}</JButton>
          </div>
        </div>
      </template>
    </JDrawer>

    <JDialog
      v-model:open="roleDialogOpen"
      :title="`为「${roleTarget?.nickname}」分配角色`"
      subtitle="可多选组合角色，保存后将即时刷新该用户的菜单访问权限"
      width="max-w-md"
    >
      <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          v-for="r in roles ?? []"
          :key="r.id"
          type="button"
          class="flex cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3.5 py-3 text-left transition-all duration-200 active:scale-95"
          :class="
            selectedRoleIds.includes(r.id)
              ? 'border-accent/60 bg-accent-soft/60 shadow-[0_6px_16px_-8px_rgba(199,69,42,0.28)]'
              : 'border-line-weak/90 bg-paper/45 hover:border-line hover:bg-card'
          "
          @click="toggleRole(r.id)"
        >
          <div class="min-w-0">
            <div class="truncate text-xs font-bold text-ink">{{ r.roleName }}</div>
            <div class="mt-0.5 truncate font-mono text-[10px] text-ink-3">{{ r.roleCode }}</div>
          </div>
          <span
            class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors"
            :class="selectedRoleIds.includes(r.id) ? 'bg-accent text-white' : 'border border-line bg-card text-transparent'"
          >
            <Check class="h-3 w-3" />
          </span>
        </button>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="roleDialogOpen = false">取消</JButton>
        <JButton :loading="savingRoles" :disabled="loadingRoles || !roles?.length" @click="submitRoles">
          保存分配（{{ selectedRoleIds.length }}）
        </JButton>
      </template>
    </JDialog>
  </div>
</template>
