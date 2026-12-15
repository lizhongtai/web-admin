<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Plus, KeyRound, ShieldCheck } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JTextarea from '@/components/ui/JTextarea.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JDialog from '@/components/ui/JDialog.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JTreeMenu from '@/components/ui/JTreeMenu.vue'
import { getRoles, createRole, getMenus, getRoleMenus, assignRoleMenus } from '@/api/system'
import { useUserStore } from '@/stores/user'
import { toast } from '@/composables/useToast'
import type { RoleItem, MenuNode, RoleMenuAssignment } from '@/types/api'

const userStore = useUserStore()
const queryClient = useQueryClient()

const { data: roles, isLoading: loadingRoles } = useQuery<RoleItem[]>({
  queryKey: ['system', 'roles'],
  queryFn: () => getRoles()
})
const { data: menus, isLoading: loadingMenus } = useQuery<MenuNode[]>({
  queryKey: ['system', 'menus'],
  queryFn: () => getMenus()
})
const { data: roleMenus, isLoading: loadingRoleMenus } = useQuery<RoleMenuAssignment[]>({
  queryKey: ['system', 'role-menus'],
  queryFn: () => getRoleMenus()
})

const groupedMenus = computed(() => {
  const map = new Map<string, { groupName: string; items: MenuNode[] }>()
  for (const m of menus.value ?? []) {
    if (!map.has(m.group)) map.set(m.group, { groupName: m.groupName || m.group, items: [] })
    map.get(m.group)!.items.push(m)
  }
  return Array.from(map.values())
})

const createOpen = ref(false)
const creating = ref(false)
const form = reactive({ roleCode: '', roleName: '', description: '' })

async function submitCreate() {
  if (!form.roleCode.trim() || !form.roleName.trim()) {
    toast.warning('请填写角色编码与名称')
    return
  }
  creating.value = true
  try {
    await createRole({
      roleCode: form.roleCode.trim().toUpperCase(),
      roleName: form.roleName.trim(),
      status: 1,
      description: form.description.trim() || undefined
    })
    toast.success('角色已创建')
    createOpen.value = false
    form.roleCode = ''
    form.roleName = ''
    form.description = ''
    queryClient.invalidateQueries({ queryKey: ['system', 'roles'] })
    queryClient.invalidateQueries({ queryKey: ['system', 'role-menus'] })
  } finally {
    creating.value = false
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
        <JButton @click="createOpen = true">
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
            <h3 class="font-serif text-lg font-bold text-ink">{{ role.roleName }}</h3>
            <JBadge tone="accent">{{ role.roleCode }}</JBadge>
          </div>
          <p class="mt-1.5 text-xs text-ink-2">{{ role.description || '暂无角色说明' }}</p>
        </div>

        <div class="mt-4 flex items-center justify-between border-t border-dashed border-line-hair pt-3">
          <span class="num-tabular text-xs text-ink-3">
            已授权 {{ roleMenus?.find((x) => x.roleId === role.id)?.menuCodes.length ?? 0 }} 项菜单
          </span>
          <JButton size="xs" variant="soft" @click="openAuth(role)">
            <KeyRound class="h-3.5 w-3.5" />
            配置菜单
          </JButton>
        </div>
      </JCard>
    </div>

    <JCard v-else class="stagger-2">
      <JEmpty title="暂无角色配置" description="点击右上角「新建角色」创建自定义角色并分配菜单权限" />
    </JCard>

    <JDialog
      v-model:open="createOpen"
      title="新建自定义角色"
      subtitle="创建后可在角色卡片中配置该角色的后台菜单权限"
      width="max-w-md"
    >
      <div class="space-y-5">
        <!-- 实时角色徽章预览 -->
        <div class="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-card-warm to-paper/75 p-4">
          <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <ShieldCheck class="h-5 w-5" />
          </div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <span class="truncate font-serif text-base font-extrabold text-ink">
                {{ form.roleName.trim() || '新角色名称' }}
              </span>
              <span class="rounded-md bg-card px-2 py-0.5 font-mono text-[10px] font-bold text-accent shadow-2xs">
                {{ form.roleCode.trim().toUpperCase() || 'ROLE_CODE' }}
              </span>
            </div>
            <div class="mt-0.5 truncate text-xs text-ink-3">
              {{ form.description.trim() || '填写角色职责说明，便于团队协作识别' }}
            </div>
          </div>
        </div>

        <div class="space-y-4">
          <JFormField label="角色编码" required hint="自动转大写英文">
            <JInput v-model="form.roleCode" placeholder="如：ACADEMIC_STAFF" />
          </JFormField>
          <JFormField label="角色名称" required>
            <JInput v-model="form.roleName" placeholder="如：教务专员" />
          </JFormField>
          <JFormField label="职责说明" hint="选填">
            <JTextarea v-model="form.description" :rows="2" placeholder="简述该角色可访问与负责的教务范围" />
          </JFormField>
        </div>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="createOpen = false">取消</JButton>
        <JButton :loading="creating" @click="submitCreate">确认创建</JButton>
      </template>
    </JDialog>

    <JDrawer
      v-model:open="authOpen"
      :title="`配置「${authRole?.roleName}」菜单权限`"
      :subtitle="`已勾选 ${checkedCodes.length} 项菜单 · 保存后实时生效`"
    >
      <JTreeMenu v-model="checkedCodes" :groups="groupedMenus" />
      <template #footer>
        <JButton variant="secondary" @click="closeAuth">取消</JButton>
        <JButton :loading="savingAuth" :disabled="!authReady" @click="submitAuth">保存授权</JButton>
      </template>
    </JDrawer>
  </div>
</template>
