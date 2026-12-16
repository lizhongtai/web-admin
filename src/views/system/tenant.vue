<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import {
  ArrowRightLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Info,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  User,
  UserCheck
} from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JSwitch from '@/components/ui/JSwitch.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import {
  getCurrentTenant,
  getTenants,
  createTenant,
  updateTenant
} from '@/api/system'
import { useUserStore } from '@/stores/user'
import { useRealtimeStore } from '@/stores/realtime'
import { formatDateTimeShort } from '@/utils/date'
import { toast } from '@/composables/useToast'
import type { TenantInput, TenantItem } from '@/types/api'

const userStore = useUserStore()
const realtimeStore = useRealtimeStore()
const queryClient = useQueryClient()

const isSuperAdmin = computed(() =>
  Boolean(userStore.profile?.roles?.some((r) => r.toUpperCase() === 'SUPER_ADMIN'))
)

const keyword = ref('')
const hasFilters = computed(() => Boolean(keyword.value.trim()))

function resetFilters() {
  keyword.value = ''
}

const {
  data: currentTenant,
  isFetching: fetchingCurrent,
  refetch: refetchCurrent
} = useQuery({
  queryKey: ['system', 'tenant', 'current'],
  queryFn: () => getCurrentTenant()
})

const {
  data: tenantList,
  isLoading: loadingList,
  isFetching: fetchingList,
  refetch: refetchList
} = useQuery({
  queryKey: ['system', 'tenants', keyword],
  queryFn: () => getTenants({ keyword: keyword.value.trim() || undefined })
})

const isRefreshing = computed(() => fetchingCurrent.value || fetchingList.value)

const listItems = computed<TenantItem[]>(() => tenantList.value ?? [])
const totalTenantCount = computed(() => listItems.value.length)
const enabledTenantCount = computed(() => listItems.value.filter((t) => t.status === 1).length)
const disabledTenantCount = computed(() => Math.max(0, totalTenantCount.value - enabledTenantCount.value))
const enabledRatio = computed(() => {
  if (!totalTenantCount.value) return 0
  return Math.round((enabledTenantCount.value / totalTenantCount.value) * 100)
})

const currentPreviewInitial = computed(() => {
  const name = currentTenant.value?.tenantName || userStore.profile?.tenantName || '机'
  return name.charAt(0)
})

const switchableTenantIds = computed(() => {
  const set = new Set<number>()
  for (const item of userStore.myTenants) {
    if (item.status === 1) {
      set.add(item.tenantId)
    }
  }
  return set
})

function canQuickSwitch(row: TenantItem): boolean {
  if (row.id === currentTenant.value?.id) return false
  if (row.status !== 1) return false
  return switchableTenantIds.value.has(row.id)
}

async function handleRefresh() {
  await Promise.all([
    refetchCurrent(),
    refetchList(),
    userStore.loadMyTenants({ silent: true }).catch(() => undefined)
  ])
  toast.success('机构数据已刷新')
}

// 快捷切换进入机构
const switchingId = ref<number | null>(null)

async function handleSwitchInto(row: TenantItem) {
  if (switchingId.value !== null || !canQuickSwitch(row)) return
  switchingId.value = row.id
  try {
    await userStore.switchTenant(row.id)
    toast.success(`已切换至「${row.tenantName}」`)
    try {
      await Promise.resolve(realtimeStore.stop()).catch(() => undefined)
      realtimeStore.start()
    } catch {
      // ignore realtime restart error
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['system', 'tenant'] }),
      queryClient.invalidateQueries({ queryKey: ['system', 'tenants'] })
    ])
  } finally {
    switchingId.value = null
  }
}

// 多机构新增 / 编辑抽屉
const drawerOpen = ref(false)
const savingDrawer = ref(false)
const editingId = ref<number | null>(null)
const form = reactive({
  tenantCode: '',
  tenantName: '',
  contactName: '',
  contactPhone: '',
  status: 1,
  adminName: '',
  adminMobile: ''
})

const isDefaultMainTenant = computed(() => editingId.value === 1)

const formStatusBool = computed({
  get: () => Number(form.status) === 1,
  set: (val: boolean) => {
    if (isDefaultMainTenant.value && !val) return
    form.status = val ? 1 : 0
  }
})

const drawerPreviewInitial = computed(() => {
  const name = form.tenantName.trim()
  return name ? name.charAt(0) : '新'
})

function openCreate() {
  editingId.value = null
  form.tenantCode = ''
  form.tenantName = ''
  form.contactName = ''
  form.contactPhone = ''
  form.status = 1
  form.adminName = ''
  form.adminMobile = ''
  drawerOpen.value = true
}

function openEdit(row: TenantItem) {
  editingId.value = row.id
  form.tenantCode = row.tenantCode
  form.tenantName = row.tenantName
  form.contactName = row.contactName || ''
  form.contactPhone = row.contactPhone || ''
  form.status = row.status ?? 1
  form.adminName = ''
  form.adminMobile = ''
  drawerOpen.value = true
}

function openEditCurrent() {
  if (!currentTenant.value) return
  openEdit(currentTenant.value)
}

async function submitDrawer() {
  const name = form.tenantName.trim()
  if (!name) {
    toast.warning('请填写机构名称')
    return
  }
  const phone = form.contactPhone.trim()
  if (phone && !/^1\d{10}$/.test(phone) && !/^0\d{2,3}-?\d{7,8}$/.test(phone)) {
    toast.warning('请输入正确的联系电话')
    return
  }

  const adminMobile = form.adminMobile.trim()
  const adminName = form.adminName.trim()
  if (!editingId.value) {
    if (!adminMobile) {
      toast.warning('请填写初始工作室管理员手机号')
      return
    }
    if (!/^1\d{10}$/.test(adminMobile)) {
      toast.warning('请输入正确的 11 位管理员手机号')
      return
    }
  }

  if (isDefaultMainTenant.value && Number(form.status) === 0) {
    toast.warning('默认主机构不允许停用')
    form.status = 1
    return
  }

  savingDrawer.value = true
  try {
    const payload: TenantInput = {
      tenantCode: form.tenantCode.trim() || undefined,
      tenantName: name,
      contactName: form.contactName.trim() || undefined,
      contactPhone: phone || undefined,
      status: isDefaultMainTenant.value ? 1 : Number(form.status)
    }

    if (!editingId.value) {
      payload.adminName = adminName || undefined
      payload.adminMobile = adminMobile
    }

    if (editingId.value) {
      await updateTenant(editingId.value, payload)
      toast.success('机构信息已更新')
    } else {
      await createTenant(payload)
      toast.success('新机构及初始管理员账号已创建')
    }
    drawerOpen.value = false
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['system', 'tenant'] }),
      queryClient.invalidateQueries({ queryKey: ['system', 'tenants'] }),
      userStore.loadProfile({ silent: true }).catch(() => undefined),
      userStore.loadMyTenants({ silent: true }).catch(() => undefined)
    ])
  } finally {
    savingDrawer.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <JPageHeader
      title="所属机构管理"
      subtitle="维护品牌机构名片、多工作室目录与切换入口，保存后即时同步至顶部栏与个人资料"
    >
      <template #actions>
        <JButton variant="secondary" :disabled="isRefreshing" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isRefreshing }" />
          刷新
        </JButton>
        <JButton v-if="isSuperAdmin" @click="openCreate">
          <Plus class="h-4 w-4" />
          新增机构
        </JButton>
      </template>
    </JPageHeader>

    <!-- 一、顶部视觉融合区：左 5 列深墨香槟金实时名片 + 右 7 列 3 张精致指标卡 -->
    <section class="stagger-1 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
      <!-- 左 5 列：当前所属机构深墨香槟金实时名片预览 -->
      <div class="lg:col-span-5">
        <div
          class="relative flex h-full min-h-[248px] flex-col justify-between overflow-hidden rounded-[26px] border border-[#c9a96e]/35 bg-gradient-to-br from-[#1f1c18] via-[#28231d] to-[#161411] p-6 text-[#f5efe4] shadow-[0_24px_50px_-20px_rgba(20,16,12,0.65)]"
        >
          <!-- 柔光环境光晕 -->
          <div
            class="pointer-events-none absolute -top-16 -right-12 h-48 w-48 rounded-full opacity-55 blur-3xl"
            style="background: radial-gradient(circle, rgba(223, 195, 141, 0.36) 0%, rgba(199, 69, 42, 0.14) 55%, transparent 100%)"
          />
          <div
            class="pointer-events-none absolute -bottom-16 -left-12 h-40 w-40 rounded-full opacity-30 blur-3xl"
            style="background: radial-gradient(circle, rgba(201, 169, 110, 0.32), transparent 72%)"
          />
          <div class="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#dfc38d]/60 to-transparent" />

          <!-- 名片头部 -->
          <div class="relative z-10 flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3.5">
              <div
                class="flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl border border-[#dfc38d]/45 bg-gradient-to-br from-[#2d2720] to-[#181512] font-serif text-xl font-extrabold text-[#e6cca0] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
              >
                {{ currentPreviewInitial }}
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.18em] text-[#cbb794]/80 uppercase">
                  <Sparkles class="h-3 w-3 text-[#dfc38d]" />
                  <span>CURRENT STUDIO</span>
                </div>
                <h2 class="mt-0.5 truncate font-serif text-[19px] font-bold tracking-tight text-[#fbf7f0]">
                  {{ currentTenant?.tenantName || userStore.profile?.tenantName || '加载中…' }}
                </h2>
              </div>
            </div>

            <span
              class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium"
              :class="
                currentTenant?.status === 0
                  ? 'border-white/15 bg-white/10 text-white/65'
                  : 'border-emerald-400/30 bg-emerald-400/12 text-emerald-300'
              "
            >
              <span
                class="h-1.5 w-1.5 rounded-full"
                :class="currentTenant?.status === 0 ? 'bg-white/50' : 'bg-emerald-400'"
              />
              {{ currentTenant?.status === 0 ? '已停用' : '启用中' }}
            </span>
          </div>

          <!-- 名片中部：编码与联系信息 -->
          <div class="relative z-10 my-4 space-y-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 backdrop-blur-xs">
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="text-[#b8ab96]">机构编码</span>
              <span class="rounded-md border border-[#dfc38d]/25 bg-[#dfc38d]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#e6cca0]">
                {{ currentTenant?.tenantCode || '—' }}
              </span>
            </div>
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="text-[#b8ab96]">负责人</span>
              <span class="truncate font-medium text-[#f5efe4]">
                {{ currentTenant?.contactName || '暂未填写' }}
              </span>
            </div>
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="text-[#b8ab96]">联系电话</span>
              <span class="num-tabular truncate font-mono text-[12px] text-[#f5efe4]">
                {{ currentTenant?.contactPhone || '暂未填写' }}
              </span>
            </div>
          </div>

          <!-- 名片底部：快捷编辑本机构按钮 -->
          <div class="relative z-10 flex items-center justify-between gap-2">
            <span class="text-[11px] text-[#a79a86]">
              {{ currentTenant?.expireTime ? `有效期至 ${formatDateTimeShort(currentTenant.expireTime)}` : '长期授权' }}
            </span>
            <button
              type="button"
              :disabled="!currentTenant"
              class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#dfc38d]/40 bg-[#dfc38d]/15 px-3 py-1.5 text-[11.5px] font-semibold text-[#f3dfb8] transition-all hover:border-[#dfc38d]/70 hover:bg-[#dfc38d]/25 disabled:cursor-not-allowed disabled:opacity-50"
              @click="openEditCurrent"
            >
              <Pencil class="h-3.5 w-3.5" />
              编辑本机构
            </button>
          </div>
        </div>
      </div>

      <!-- 右 7 列：3 张精致统计指标卡 -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
        <!-- 指标卡 1：总机构数 -->
        <div
          class="relative flex flex-col justify-between overflow-hidden rounded-[24px] border border-line-weak bg-card/92 p-5 shadow-[0_10px_30px_-18px_rgba(25,24,22,0.16)] backdrop-blur-sm transition-all duration-200 hover:border-[#c9a96e]/45"
        >
          <div
            class="pointer-events-none absolute -top-10 -right-10 h-24 w-24 rounded-full opacity-35 blur-2xl"
            style="background: radial-gradient(circle, rgba(201, 169, 110, 0.42), transparent 70%)"
          />
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="text-[11.5px] font-medium tracking-wide text-ink-3">总机构数</span>
              <div class="num-tabular mt-2 flex items-baseline gap-1.5 font-serif text-[28px] font-extrabold leading-none text-ink">
                <span>{{ totalTenantCount }}</span>
                <span class="text-xs font-medium text-ink-3">家</span>
              </div>
            </div>
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#c9a96e]/30 bg-accent-soft text-accent">
              <Building2 class="h-4.5 w-4.5" />
            </span>
          </div>
          <div class="mt-4 flex items-center justify-between text-[11.5px] text-ink-3">
            <span>已关联可切换机构</span>
            <span class="num-tabular font-mono font-semibold text-ink-2">{{ userStore.myTenants.length }} 家</span>
          </div>
        </div>

        <!-- 指标卡 2：运行中机构 -->
        <div
          class="relative flex flex-col justify-between overflow-hidden rounded-[24px] border border-line-weak bg-card/92 p-5 shadow-[0_10px_30px_-18px_rgba(25,24,22,0.16)] backdrop-blur-sm transition-all duration-200 hover:border-[#c9a96e]/45"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <span class="text-[11.5px] font-medium tracking-wide text-ink-3">运行中机构</span>
              <div class="num-tabular mt-2 flex items-baseline gap-1.5 font-serif text-[28px] font-extrabold leading-none text-ink">
                <span>{{ enabledTenantCount }}</span>
                <span class="text-xs font-medium text-ink-3">/ {{ totalTenantCount }} 家</span>
              </div>
            </div>
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-sk-green/20 bg-sk-green-face text-sk-green">
              <Layers class="h-4.5 w-4.5" />
            </span>
          </div>
          <div class="mt-4">
            <div class="h-1.5 w-full overflow-hidden rounded-full bg-paper-elevated">
              <div
                class="h-full rounded-full bg-gradient-to-r from-[#c9a96e] to-sk-green transition-all duration-500"
                :style="{ width: `${enabledRatio}%` }"
              />
            </div>
            <div class="mt-1.5 flex items-center justify-between text-[11px] text-ink-3">
              <span>启用率 {{ enabledRatio }}%</span>
              <span v-if="disabledTenantCount > 0">已停用 {{ disabledTenantCount }} 家</span>
              <span v-else>全部正常服务中</span>
            </div>
          </div>
        </div>

        <!-- 指标卡 3：服务有效期与运行状态（横跨两列，与左侧名片底边齐平） -->
        <div
          class="relative flex flex-col justify-between overflow-hidden rounded-[24px] border border-line-weak bg-card/92 p-5 shadow-[0_10px_30px_-18px_rgba(25,24,22,0.16)] backdrop-blur-sm transition-all duration-200 hover:border-[#c9a96e]/45 sm:col-span-2"
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-3.5">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-line-weak bg-paper-elevated text-ink-2">
                <ShieldCheck class="h-4.5 w-4.5" />
              </span>
              <div>
                <span class="text-[11.5px] font-medium tracking-wide text-ink-3">当前机构服务有效期与状态</span>
                <div class="mt-0.5 flex flex-wrap items-center gap-2.5">
                  <span class="font-serif text-[19px] font-extrabold tracking-tight text-ink">
                    {{ currentTenant?.expireTime ? formatDateTimeShort(currentTenant.expireTime) : '长期有效' }}
                  </span>
                  <JBadge :tone="currentTenant?.status === 0 ? 'neutral' : 'green'" dot :pulse="currentTenant?.status !== 0">
                    {{ currentTenant?.status === 0 ? '已停用' : '正常运营中' }}
                  </JBadge>
                </div>
              </div>
            </div>
            <div class="flex items-center gap-2 text-[11.5px] text-ink-3">
              <CheckCircle2 class="h-3.5 w-3.5 text-sk-green" />
              <span>授权状态良好 · 资料修改实时同步顶部切换胶囊</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 二、机构目录区（完整列表卡片） -->
    <section
      class="stagger-2 overflow-hidden rounded-[28px] border border-line-weak bg-card/95 shadow-[0_18px_48px_-24px_rgba(25,24,22,0.16)] backdrop-blur-sm"
    >
      <!-- 目录顶栏：标题 + 搜索 -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-line-hair px-5 py-4 sm:px-6">
        <div class="flex items-center gap-2.5">
          <h3 class="font-serif text-[17px] font-bold text-ink">机构目录</h3>
          <span class="num-tabular rounded-full border border-line-weak bg-paper px-2.5 py-0.5 font-mono text-[11px] font-semibold text-ink-2">
            {{ totalTenantCount }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <div class="w-64 sm:w-72">
            <JInput v-model="keyword" placeholder="搜索机构名称 / 编码 / 联系人" clearable>
              <template #prefix><Search class="h-3.5 w-3.5" /></template>
            </JInput>
          </div>
          <JButton v-if="hasFilters" variant="ghost" size="xs" @click="resetFilters">
            <RotateCcw class="h-3.5 w-3.5" />
            重置
          </JButton>
        </div>
      </div>

      <!-- 列表内容 -->
      <div class="p-4 sm:p-5">
        <!-- 骨架屏 -->
        <div v-if="loadingList" class="space-y-3">
          <div
            v-for="i in 3"
            :key="i"
            class="h-20 animate-pulse rounded-2xl border border-line-hair bg-paper/70"
          />
        </div>

        <!-- 空状态 -->
        <JEmpty
          v-else-if="!listItems.length"
          title="暂无匹配的机构记录"
          :description="hasFilters ? '请尝试更换搜索关键词或重置筛选条件' : '当前暂无可展示的机构信息'"
        />

        <!-- 精致机构行卡片 -->
        <div v-else class="space-y-3">
          <article
            v-for="row in listItems"
            :key="row.id"
            class="group relative flex flex-col gap-4 rounded-[22px] border p-4 transition-all duration-200 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            :class="
              row.id === currentTenant?.id
                ? 'border-[#c9a96e]/45 bg-gradient-to-r from-accent-soft/45 via-card to-card shadow-[0_10px_28px_-18px_rgba(199,69,42,0.22)]'
                : 'border-line-hair bg-paper/45 hover:border-[#c9a96e]/35 hover:bg-card hover:shadow-[0_12px_30px_-20px_rgba(25,24,22,0.18)]'
            "
          >
            <!-- 左：首字徽标 + 机构名 + 编码 -->
            <div class="flex min-w-0 items-center gap-3.5 sm:min-w-[260px] sm:flex-1">
              <div
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-serif text-base font-extrabold transition-transform duration-200 group-hover:scale-[1.03]"
                :class="
                  row.id === currentTenant?.id
                    ? 'border border-[#c9a96e]/50 bg-[#181715] text-[#dfc38d] shadow-xs'
                    : 'border border-line-weak bg-card text-ink-2 group-hover:border-[#c9a96e]/40 group-hover:text-accent'
                "
              >
                {{ (row.tenantName || '机').charAt(0) }}
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="truncate text-[15px] font-bold text-ink">
                    {{ row.tenantName }}
                  </span>
                  <JBadge v-if="row.id === currentTenant?.id" tone="accent">当前</JBadge>
                  <JBadge v-if="row.id === 1" tone="neutral">主机构</JBadge>
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                  <span class="rounded-md border border-line-hair bg-paper px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink-2">
                    {{ row.tenantCode }}
                  </span>
                  <span class="inline-flex items-center gap-1">
                    <CalendarClock class="h-3 w-3 opacity-70" />
                    {{ row.expireTime ? formatDateTimeShort(row.expireTime) : '长期有效' }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 中：联系人与电话 -->
            <div class="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-2 sm:w-[250px] sm:shrink-0">
              <span class="inline-flex items-center gap-1.5">
                <User class="h-3.5 w-3.5 text-ink-3" />
                <span>{{ row.contactName || '未填联系人' }}</span>
              </span>
              <span class="num-tabular inline-flex items-center gap-1.5 font-mono text-[11.5px] text-ink-2">
                <Phone class="h-3.5 w-3.5 text-ink-3" />
                <span>{{ row.contactPhone || '—' }}</span>
              </span>
            </div>

            <!-- 右：状态 + 操作按钮 -->
            <div class="flex items-center justify-between gap-2.5 border-t border-line-hair pt-3 sm:shrink-0 sm:justify-end sm:border-t-0 sm:pt-0">
              <JBadge :tone="row.status === 1 ? 'green' : 'neutral'" dot>
                {{ row.status === 1 ? '启用' : '停用' }}
              </JBadge>

              <div class="flex items-center gap-1.5">
                <JButton
                  v-if="canQuickSwitch(row)"
                  variant="secondary"
                  size="xs"
                  :disabled="switchingId !== null"
                  @click="handleSwitchInto(row)"
                >
                  <Loader2 v-if="switchingId === row.id" class="h-3.5 w-3.5 animate-spin" />
                  <ArrowRightLeft v-else class="h-3.5 w-3.5" />
                  切换进入
                </JButton>

                <JButton variant="ghost" size="xs" @click="openEdit(row)">
                  <Pencil class="h-3.5 w-3.5" />
                  编辑
                </JButton>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>

    <!-- 三、高级静奢画室风新增 / 编辑机构抽屉（全站标杆样式） -->
    <JDrawer
      v-model:open="drawerOpen"
      :title="editingId ? '编辑机构档案' : '新建合作机构'"
      :subtitle="
        editingId
          ? '调整机构基础资料、编码与启停状态，保存后立即生效'
          : '配置机构基础档案并自动初始化专属工作室管理员账号'
      "
      width="max-w-xl"
    >
      <div class="space-y-5">
        <!-- 顶部：实时预览柔光机构名片卡 -->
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
                {{ drawerPreviewInitial }}
              </div>
              <div class="min-w-0">
                <div class="truncate font-serif text-base font-bold text-[#fbf7f0]">
                  {{ form.tenantName.trim() || '新机构名称预览' }}
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#b8ab96]">
                  <span class="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10.5px] text-[#e6cca0]">
                    {{ form.tenantCode.trim() || 'AUTO' }}
                  </span>
                  <span v-if="form.contactName.trim()">{{ form.contactName.trim() }}</span>
                  <span v-if="form.contactPhone.trim()" class="font-mono">{{ form.contactPhone.trim() }}</span>
                </div>
              </div>
            </div>

            <span
              class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              :class="
                form.status === 1
                  ? 'border-emerald-400/30 bg-emerald-400/12 text-emerald-300'
                  : 'border-white/15 bg-white/10 text-white/65'
              "
            >
              <span class="h-1.5 w-1.5 rounded-full" :class="form.status === 1 ? 'bg-emerald-400' : 'bg-white/50'" />
              {{ form.status === 1 ? '正常启用' : '已停用' }}
            </span>
          </div>

          <div
            v-if="!editingId"
            class="relative z-10 mt-3.5 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-[#cbbca6]"
          >
            <span class="inline-flex items-center gap-1.5">
              <KeyRound class="h-3.5 w-3.5 text-[#dfc38d]" />
              初始管理员
            </span>
            <span class="font-mono text-[#f5efe4]">
              {{ form.adminName.trim() || form.contactName.trim() || '默认同联系人' }}
              ·
              {{ form.adminMobile.trim() || '待填写手机号' }}
            </span>
          </div>
        </div>

        <!-- 分组卡片 1：机构基础资料 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center justify-between gap-2 border-b border-line-hair pb-3">
            <div class="flex items-center gap-2">
              <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Building2 class="h-3.5 w-3.5" />
              </span>
              <div>
                <h4 class="text-sm font-bold text-ink">机构基础资料</h4>
                <p class="text-[11px] text-ink-3">用于系统展示、品牌抬头与联络信息</p>
              </div>
            </div>
            <JBadge v-if="isDefaultMainTenant" tone="neutral">默认主机构</JBadge>
          </div>

          <div class="space-y-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <JFormField label="机构名称" required>
                <JInput v-model="form.tenantName" placeholder="例如：清墨美学工作室" />
              </JFormField>

              <JFormField
                label="机构编码"
                :hint="editingId ? '保持全站唯一' : '留空自动生成唯一编码'"
              >
                <JInput
                  v-model="form.tenantCode"
                  placeholder="例如：QMXS"
                />
              </JFormField>
            </div>

            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <JFormField label="机构联系人">
                <JInput v-model="form.contactName" placeholder="负责人姓名" />
              </JFormField>
              <JFormField label="联系电话">
                <JInput v-model="form.contactPhone" placeholder="手机号或座机号" />
              </JFormField>
            </div>

            <JFormField v-if="isSuperAdmin" label="机构启停状态">
              <div class="flex items-center justify-between gap-3 rounded-2xl border border-line-weak bg-card/85 px-4 py-2.5">
                <div class="min-w-0">
                  <div class="text-xs font-bold text-ink">
                    {{ formStatusBool ? '正常启用中' : '已停用服务' }}
                  </div>
                  <div class="mt-0.5 text-[11px] text-ink-3">
                    {{
                      isDefaultMainTenant
                        ? '默认主机构（ID: 1）为核心运营机构，系统已锁定禁止停用'
                        : formStatusBool
                          ? '该机构成员可正常登录并使用全部授权功能'
                          : '停用后该机构成员将无法登录或切换进入'
                    }}
                  </div>
                </div>
                <div class="flex shrink-0 items-center gap-2">
                  <Lock v-if="isDefaultMainTenant" class="h-3.5 w-3.5 text-[#c9a96e]" />
                  <JSwitch v-model="formStatusBool" :disabled="isDefaultMainTenant" />
                </div>
              </div>
            </JFormField>
          </div>
        </div>

        <!-- 分组卡片 2：新增态专属「初始工作室管理员账号」 -->
        <div
          v-if="!editingId"
          class="rounded-[22px] border border-[#c9a96e]/35 bg-gradient-to-br from-[#c9a96e]/[0.08] via-paper/75 to-card p-5"
        >
          <div class="mb-4 flex items-center justify-between gap-2 border-b border-[#c9a96e]/20 pb-3">
            <div class="flex items-center gap-2">
              <span class="flex h-7 w-7 items-center justify-center rounded-xl border border-[#c9a96e]/30 bg-[#c9a96e]/15 text-[#9c7838] dark:text-[#dfc38d]">
                <UserCheck class="h-3.5 w-3.5" />
              </span>
              <div>
                <h4 class="text-sm font-bold text-ink">初始工作室管理员账号</h4>
                <p class="text-[11px] text-ink-3">创建机构时同步开通首位管理员登录身份</p>
              </div>
            </div>
            <JBadge tone="accent">新增专属</JBadge>
          </div>

          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <JFormField label="管理员姓名" hint="留空默认同机构联系人">
              <JInput v-model="form.adminName" placeholder="例如：林老师" />
            </JFormField>

            <JFormField label="管理员手机号" required hint="登录后台与多机构切换">
              <JInput v-model="form.adminMobile" placeholder="请输入 11 位手机号" maxlength="11" />
            </JFormField>
          </div>

          <div class="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#c9a96e]/25 bg-card/85 px-3.5 py-3 text-[11.5px] leading-relaxed text-ink-2">
            <Info class="mt-0.5 h-4 w-4 shrink-0 text-[#b08840] dark:text-[#dfc38d]" />
            <p>
              允许跨机构复用手机号；创建后自动初始化该机构的角色与菜单，默认密码
              <code class="mx-0.5 rounded-md border border-line-weak bg-paper px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent">glt@2026</code>
              ，登录即可自动进入并支持多机构切换。
            </p>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex w-full items-center justify-between gap-3">
          <span class="hidden text-[11.5px] text-ink-3 sm:inline">
            {{ editingId ? '修改保存后立即同步全站' : '创建后将自动初始化默认角色与菜单' }}
          </span>
          <div class="ml-auto flex items-center gap-2">
            <JButton variant="secondary" @click="drawerOpen = false">取消</JButton>
            <JButton :loading="savingDrawer" @click="submitDrawer">
              {{ editingId ? '保存修改' : '立即创建机构' }}
            </JButton>
          </div>
        </div>
      </template>
    </JDrawer>
  </div>
</template>
