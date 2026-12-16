<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Plus, KeyRound, ShieldCheck, RefreshCw, Pencil, Lock, Sparkles, SlidersHorizontal } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JTextarea from '@/components/ui/JTextarea.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JSwitch from '@/components/ui/JSwitch.vue'
import JTreeMenu from '@/components/ui/JTreeMenu.vue'
import { getRoles, createRole, updateRole, getMenus, getRoleMenus, assignRoleMenus } from '@/api/system'
import { useUserStore } from '@/stores/user'
import { toast } from '@/composables/useToast'
import type { RoleItem, MenuNode, RoleMenuAssignment } from '@/types/api'

const BUILT_IN_ROLE_CODES = new Set([
  'SUPER_ADMIN',
  'TENANT_ADMIN',
  'ADMIN',
  'TEACHER',
  'STUDENT',
  'PARENT'
])

const userStore = useUserStore()
const queryClient = useQueryClient()

const { data: roles, isLoading: loadingRoles, isFetching: fetchingRoles, refetch: refetchRoles } = useQuery<RoleItem[]>({
  queryKey: ['system', 'roles'],
  queryFn: () => getRoles()
})
const { data: menus, isLoading: loadingMenus, isFetching: fetchingMenus, refetch: refetchMenus } = useQuery<MenuNode[]>({
  queryKey: ['system', 'menus'],
  queryFn: () => getMenus()
})
const { data: roleMenus, isLoading: loadingRoleMenus, isFetching: fetchingRoleMenus, refetch: refetchRoleMenus } = useQuery<RoleMenuAssignment[]>({
  queryKey: ['system', 'role-menus'],
  queryFn: () => getRoleMenus()
})

const isFetching = computed(() => fetchingRoles.value || fetchingMenus.value || fetchingRoleMenus.value)

async function handleRefresh() {
  await Promise.all([refetchRoles(), refetchMenus(), refetchRoleMenus()])
  toast.success('已刷新')
}

const groupedMenus = computed(() => {
  const map = new Map<string, { groupName: string; items: MenuNode[] }>()
  for (const m of menus.value ?? []) {
    if (!map.has(m.group)) map.set(m.group, { groupName: m.groupName || m.group, items: [] })
    map.get(m.group)!.items.push(m)
  }
  return Array.from(map.values())
})

// 新建 / 编辑角色抽屉
const roleDrawerOpen = ref(false)
const savingRole = ref(false)
const editingRoleId = ref<number | null>(null)
const editingOriginCode = ref('')
const form = reactive({
  roleCode: '',
  roleName: '',
  status: 1,
  description: ''
})

const isBuiltInRole = computed(
  () => Boolean(editingRoleId.value) && BUILT_IN_ROLE_CODES.has(editingOriginCode.value.toUpperCase())
)

const roleStatusBool = computed({
  get: () => Number(form.status) === 1,
  set: (val: boolean) => {
    form.status = val ? 1 : 0
  }
})

function openCreateRole() {
  editingRoleId.value = null
  editingOriginCode.value = ''
  form.roleCode = ''
  form.roleName = ''
  form.status = 1
  form.description = ''
  roleDrawerOpen.value = true
}

function openEditRole(role: RoleItem) {
  editingRoleId.value = role.id
  editingOriginCode.value = role.roleCode || ''
  form.roleCode = role.roleCode || ''
  form.roleName = role.roleName || ''
  form.status = role.status ?? 1
  form.description = role.description || ''
  roleDrawerOpen.value = true
}

async function submitRole() {
  const code = form.roleCode.trim().toUpperCase()
  const name = form.roleName.trim()
  if (!code || !name) {
    toast.warning('请填写角色编码与名称')
    return
  }
  savingRole.value = true
  try {
    const payload = {
      roleCode: isBuiltInRole.value ? editingOriginCode.value : code,
      roleName: name,
      status: Number(form.status),
      description: form.description.trim() || undefined
    }
    if (editingRoleId.value) {
      await updateRole(editingRoleId.value, payload)
      toast.success('角色信息已更新')
    } else {
      await createRole(payload)
      toast.success('角色已创建')
    }
    roleDrawerOpen.value = false
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['system', 'roles'] }),
      queryClient.invalidateQueries({ queryKey: ['system', 'role-menus'] }),
      userStore.loadProfile({ silent: true }).catch(() => undefined)
    ])
  } finally {
    savingRole.value = false
  }
}

// 菜单授权抽屉
const authOpen = ref(false)
const authRole = ref<RoleItem | null>(null)
const checkedCodes = ref<string[]>([])
const savingAuth = ref(false)
const authHydrated = ref(false)
const authReady = computed(() => !loadingMenus.value && !loadingRoleMenus.value && Boolean(roleMenus.value))

watch(
  () => [authOpen.value, roleMenus.value] as const,
  ([open, list]) => {
    if (open && !authHydrated.value && list && authRole.value) {
      const hit = list.find((x) => x.roleId === authRole.value!.id)
      checkedCodes.value = [...(hit?.menuCodes ?? [])]
      authHydrated.value = true
    }
  }
)

function openAuth(role: RoleItem) {
  authRole.value = role
  authHydrated.value = false
  if (roleMenus.value) {
    const hit = roleMenus.value.find((x) => x.roleId === role.id)
    checkedCodes.value = [...(hit?.menuCodes ?? [])]
    authHydrated.value = true
  } else {
    checkedCodes.value = []
  }
  authOpen.value = true
}

function closeAuth() {
  authOpen.value = false
  authRole.value = null
  checkedCodes.value = []
  authHydrated.value = false
}

async function submitAuth() {
  if (!authRole.value || !authReady.value) return
  savingAuth.value = true
  try {
    await assignRoleMenus(authRole.value.id, checkedCodes.value)
    toast.success('菜单权限已保存')
    closeAuth()
    queryClient.invalidateQueries({ queryKey: ['system', 'role-menus'] })
    await userStore.loadProfile({ silent: true }).catch(() => undefined)
  } finally {
    savingAuth.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="角色与菜单授权" subtitle="按角色精确配置后台菜单可见范围，实时生效于侧边栏与路由守卫">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <JButton @click="openCreateRole">
          <Plus class="h-4 w-4" />
          新建角色
        </JButton>
      </template>
    </JPageHeader>

    <div v-if="loadingRoles" class="stagger-2 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <JCard v-for="n in 3" :key="n" class="space-y-3">
        <div class="flex items-center justify-between">
          <div class="h-5 w-28 animate-pulse rounded-md bg-paper-elevated" />
          <div class="h-5 w-20 animate-pulse rounded-full bg-paper-elevated" />
        </div>
        <div class="h-3.5 w-3/4 animate-pulse rounded-md bg-paper-elevated/80" />
        <div class="flex items-center justify-between border-t border-dashed border-line-hair pt-3">
          <div class="h-3.5 w-24 animate-pulse rounded-md bg-paper-elevated/80" />
          <div class="h-7 w-20 animate-pulse rounded-lg bg-paper-elevated" />
        </div>
      </JCard>
    </div>

    <div v-else-if="roles?.length" class="stagger-2 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <JCard v-for="role in roles" :key="role.id" interactive class="flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <h3 class="truncate font-serif text-lg font-bold text-ink">{{ role.roleName }}</h3>
              <JBadge :tone="role.status === 0 ? 'neutral' : 'green'" dot>
                {{ role.status === 0 ? '停用' : '启用' }}
              </JBadge>
            </div>
            <JBadge tone="accent">{{ role.roleCode }}</JBadge>
          </div>
          <p class="mt-1.5 text-xs text-ink-2">{{ role.description || '暂无角色说明' }}</p>
        </div>

        <div class="mt-4 flex items-center justify-between border-t border-dashed border-line-hair pt-3">
          <span class="num-tabular text-xs text-ink-3">
            已授权 {{ roleMenus?.find((x) => x.roleId === role.id)?.menuCodes.length ?? 0 }} 项菜单
          </span>
          <div class="flex items-center gap-1.5">
            <JButton size="xs" variant="ghost" @click="openEditRole(role)">
              <Pencil class="h-3.5 w-3.5" />
              编辑
            </JButton>
            <JButton size="xs" variant="soft" @click="openAuth(role)">
              <KeyRound class="h-3.5 w-3.5" />
              配置菜单
            </JButton>
          </div>
        </div>
      </JCard>
    </div>

    <JCard v-else class="stagger-2">
      <JEmpty title="暂无角色配置" description="点击右上角「新建角色」创建自定义角色并分配菜单权限" />
    </JCard>

    <!-- 新建 / 编辑角色抽屉（高级静奢画室风） -->
    <JDrawer
      v-model:open="roleDrawerOpen"
      :title="editingRoleId ? '编辑角色信息' : '新建自定义角色'"
      :subtitle="
        editingRoleId
          ? '调整角色名称、职责描述与启停状态，保存后实时生效'
          : '创建后可在角色卡片中配置该角色的后台菜单权限'
      "
      width="max-w-xl"
    >
      <div class="space-y-5">
        <!-- 顶部：深墨香槟金实时预览角色名片卡 -->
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
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#dfc38d]/45 bg-[#2a241d] text-[#e6cca0]"
              >
                <ShieldCheck class="h-5 w-5" />
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-[#cbb794]/80 uppercase">
                  <Sparkles class="h-3 w-3 text-[#dfc38d]" />
                  <span>ROLE PROFILE</span>
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-2">
                  <span class="truncate font-serif text-base font-bold text-[#fbf7f0]">
                    {{ form.roleName.trim() || '新角色名称预览' }}
                  </span>
                  <span class="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10.5px] text-[#e6cca0]">
                    {{ form.roleCode.trim().toUpperCase() || 'ROLE_CODE' }}
                  </span>
                </div>
              </div>
            </div>

            <span
              class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              :class="
                roleStatusBool
                  ? 'border-emerald-400/30 bg-emerald-400/12 text-emerald-300'
                  : 'border-white/15 bg-white/10 text-white/65'
              "
            >
              <span class="h-1.5 w-1.5 rounded-full" :class="roleStatusBool ? 'bg-emerald-400' : 'bg-white/50'" />
              {{ roleStatusBool ? '正常启用' : '已停用' }}
            </span>
          </div>

          <p class="relative z-10 mt-3 truncate rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11.5px] text-[#cbbca6]">
            {{ form.description.trim() || '填写角色职责说明，便于团队协作识别权限边界' }}
          </p>
        </div>

        <!-- 分组卡片 1：角色基础信息 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center justify-between gap-2 border-b border-line-hair pb-3">
            <div class="flex items-center gap-2">
              <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <ShieldCheck class="h-3.5 w-3.5" />
              </span>
              <div>
                <h4 class="text-sm font-bold text-ink">角色基础信息</h4>
                <p class="text-[11px] text-ink-3">定义角色唯一标识、展示名称与职责描述</p>
              </div>
            </div>
            <JBadge v-if="isBuiltInRole" tone="neutral">系统内置</JBadge>
          </div>

          <div class="space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <JFormField
                label="角色编码"
                required
                :hint="isBuiltInRole ? '内置角色编码，不可修改' : '自动转大写英文，如 ACADEMIC_STAFF'"
              >
                <JInput
                  v-model="form.roleCode"
                  :disabled="isBuiltInRole"
                  placeholder="如：ACADEMIC_STAFF"
                />
              </JFormField>

              <JFormField label="角色名称" required>
                <JInput v-model="form.roleName" placeholder="如：教务专员" />
              </JFormField>
            </div>

            <JFormField label="职责说明" hint="选填">
              <JTextarea v-model="form.description" :rows="3" placeholder="简述该角色可访问与负责的教务范围" />
            </JFormField>
          </div>
        </div>

        <!-- 分组卡片 2：状态控制 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center gap-2 border-b border-line-hair pb-3">
            <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <SlidersHorizontal class="h-3.5 w-3.5" />
            </span>
            <div>
              <h4 class="text-sm font-bold text-ink">启停状态</h4>
              <p class="text-[11px] text-ink-3">控制该角色是否参与后台菜单与权限校验</p>
            </div>
          </div>

          <div class="flex items-center justify-between gap-3 rounded-2xl border border-line-weak bg-card/85 px-4 py-2.5">
            <div class="min-w-0">
              <div class="text-xs font-bold text-ink">
                {{ roleStatusBool ? '角色正常启用' : '角色已停用' }}
              </div>
              <div class="mt-0.5 text-[11px] text-ink-3">
                {{ roleStatusBool ? '已绑定此角色的账号可正常享有其菜单权限' : '停用后该角色授予的菜单权限将暂停生效' }}
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <Lock v-if="isBuiltInRole" class="h-3.5 w-3.5 text-[#c9a96e]" />
              <JSwitch v-model="roleStatusBool" />
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex w-full items-center justify-between gap-3">
          <span class="hidden text-[11.5px] text-ink-3 sm:inline">
            {{ editingRoleId ? '保存后将即时同步角色资料' : '创建后可立即为该角色配置菜单权限' }}
          </span>
          <div class="ml-auto flex items-center gap-2">
            <JButton variant="secondary" @click="roleDrawerOpen = false">取消</JButton>
            <JButton :loading="savingRole" @click="submitRole">
              {{ editingRoleId ? '保存修改' : '确认创建' }}
            </JButton>
          </div>
        </div>
      </template>
    </JDrawer>

    <!-- 菜单授权抽屉 -->
    <JDrawer
      v-model:open="authOpen"
      :title="`配置「${authRole?.roleName}」菜单权限`"
      :subtitle="`已勾选 ${checkedCodes.length} 项菜单 · 保存后实时生效`"
      width="max-w-xl"
    >
      <div class="space-y-5">
        <div
          class="relative overflow-hidden rounded-[22px] border border-[#c9a96e]/35 bg-gradient-to-br from-[#1f1c18] via-[#27221c] to-[#171512] p-4 text-[#f5efe4] shadow-[0_14px_30px_-16px_rgba(20,16,12,0.5)]"
        >
          <div class="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#dfc38d]/55 to-transparent" />
          <div class="flex items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#dfc38d]/45 bg-[#2a241d] text-[#e6cca0]">
                <KeyRound class="h-4.5 w-4.5" />
              </div>
              <div class="min-w-0">
                <div class="truncate font-serif text-base font-bold text-[#fbf7f0]">
                  {{ authRole?.roleName }}
                </div>
                <div class="mt-0.5 font-mono text-[11px] text-[#e6cca0]">
                  {{ authRole?.roleCode }}
                </div>
              </div>
            </div>
            <span class="rounded-full border border-[#dfc38d]/35 bg-[#dfc38d]/12 px-3 py-1 font-mono text-xs font-semibold text-[#f3dfb8]">
              已选 {{ checkedCodes.length }} 项
            </span>
          </div>
        </div>

        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-4">
          <JTreeMenu v-model="checkedCodes" :groups="groupedMenus" />
        </div>
      </div>

      <template #footer>
        <JButton variant="secondary" @click="closeAuth">取消</JButton>
        <JButton :loading="savingAuth" :disabled="!authReady" @click="submitAuth">保存授权</JButton>
      </template>
    </JDrawer>
  </div>
</template>
