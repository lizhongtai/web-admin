<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { MorphIcon } from 'morphicons/vue'
import { Bell as BellMorph, BellRing } from 'lucide'
import {
  LayoutDashboard,
  ArrowUp,
  Sparkles,
  BarChart3,
  GraduationCap,
  Users,
  HeartHandshake,
  BookMarked,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  TrendingUp,
  Award,
  Megaphone,
  MessageSquare,
  Building2,
  UserCog,
  ShieldCheck,
  Clock,
  FileText,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  User,
  Menu,
  Search,
  X,
  Check,
  Loader2
} from 'lucide-vue-next'
import RealtimeBadge from '@/components/RealtimeBadge.vue'
import ThemeSwitcher from '@/components/ThemeSwitcher.vue'
import ProfileDialog from '@/components/ProfileDialog.vue'
import CommandPalette from '@/components/CommandPalette.vue'
import DynamicIsland from '@/components/DynamicIsland.vue'
import BackToTopRing from '@/components/BackToTopRing.vue'
import LiquidCreateMenu from '@/components/LiquidCreateMenu.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import LiquidGlass from '@/components/ui/LiquidGlass.vue'
import GlassEffectContainer from '@/components/ui/GlassEffectContainer.vue'
import { useUserStore } from '@/stores/user'
import { useRealtimeStore } from '@/stores/realtime'
import { getMessages } from '@/api/message'
import { formatDateTimeShort } from '@/utils/date'
import { ROLE_NAME_MAP } from '@/constants/dicts'
import { confirmAction, toast } from '@/composables/useToast'
import type { SideNavGroup, SideNavItem } from '@/types/nav'
import type { MessageItem, MyTenantItem } from '@/types/api'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const realtimeStore = useRealtimeStore()

const mobileMenuOpen = ref(false)
const profileVisible = ref(false)
const commandOpen = ref(false)
const notifyOpen = ref(false)
const userMenuOpen = ref(false)
const tenantMenuOpen = ref(false)
const switchingTenantId = ref<number | null>(null)
const openGroupTitle = ref<string | null>(null)
const unreadMessages = ref<MessageItem[]>([])
const routeBarActive = ref(false)
let routeBarTimer: number | null = null
const dockOpen = ref(false)
let dockHideTimer: number | null = null

function showDock() {
  if (dockHideTimer) {
    window.clearTimeout(dockHideTimer)
    dockHideTimer = null
  }
  dockOpen.value = true
}

function scheduleHideDock() {
  if (dockHideTimer) window.clearTimeout(dockHideTimer)
  dockHideTimer = window.setTimeout(() => {
    dockOpen.value = false
  }, 320)
}

function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
  scheduleHideDock()
}

const navBarRef = ref<HTMLElement | null>(null)
const tenantMenuRef = ref<HTMLElement | null>(null)
const notifyRef = ref<HTMLElement | null>(null)
const userMenuRef = ref<HTMLElement | null>(null)

const menuIcons: Record<string, Component> = {
  DataLine: LayoutDashboard,
  MagicStick: Sparkles,
  DataAnalysis: BarChart3,
  Avatar: GraduationCap,
  User: Users,
  UserFilled: HeartHandshake,
  Collection: BookMarked,
  Calendar: CalendarDays,
  CircleCheck: CheckCircle2,
  Document: ClipboardList,
  TrendCharts: TrendingUp,
  Bell: Megaphone,
  ChatDotRound: MessageSquare,
  OfficeBuilding: Building2,
  Setting: UserCog,
  Key: ShieldCheck,
  Clock,
  Tickets: FileText,
  Award
}

const NAV_LAYOUT: { title: string; codes: string[] }[] = [
  { title: '概览', codes: ['dashboard'] },
  { title: '教学', codes: ['schedules', 'courses', 'homework', 'attendance', 'reports', 'points'] },
  { title: '人员', codes: ['students', 'teachers', 'parents'] },
  { title: '智能', codes: ['ai.chat', 'ai.usage'] },
  { title: '管理', codes: ['messages', 'notices', 'system.tenants', 'system.users', 'system.roles', 'system.jobs', 'system.logs'] }
]

const navGroups = computed<SideNavGroup[]>(() => {
  const allowed = new Set(userStore.menuCodes)
  const layoutRoute = router.options.routes.find((r) => r.children?.length)
  const byCode = new Map<string, SideNavItem>()

  for (const child of layoutRoute?.children ?? []) {
    const code = child.meta?.menuCode as string | undefined
    if (!code || (!userStore.isAdmin && !allowed.has(code))) continue
    const iconName = (child.meta?.icon as string) || 'DataLine'
    byCode.set(code, {
      path: `/${child.path}`,
      title: (child.meta?.title as string) || code,
      icon: menuIcons[iconName] || LayoutDashboard
    })
  }

  const placed = new Set<string>()
  const groups: SideNavGroup[] = []
  for (const g of NAV_LAYOUT) {
    const items: SideNavItem[] = []
    for (const c of g.codes) {
      const hit = byCode.get(c)
      if (hit) {
        items.push(hit)
        placed.add(c)
      }
    }
    if (items.length) groups.push({ title: g.title, items })
  }

  const orphans: SideNavItem[] = []
  byCode.forEach((item, code) => {
    if (!placed.has(code)) orphans.push(item)
  })
  if (orphans.length) {
    groups.push({ title: '其他', items: orphans })
  }
  return groups
})

const DOCK_PRIORITY = ['/dashboard', '/schedules', '/ai-chat', '/students', '/attendance']
const dockItems = computed<SideNavItem[]>(() => {
  const all = navGroups.value.flatMap((g) => g.items)
  const byPath = new Map(all.map((i) => [i.path, i]))
  const picked: SideNavItem[] = []
  for (const p of DOCK_PRIORITY) {
    const item = byPath.get(p)
    if (item) picked.push(item)
  }
  for (const item of all) {
    if (picked.length >= 5) break
    if (!picked.some((x) => x.path === item.path)) picked.push(item)
  }
  return picked
})

const activeMenu = computed(() => route.path)
const roleText = computed(() => userStore.roles.map((r) => ROLE_NAME_MAP[r] || r).join(' / '))
const currentTenantName = computed(() => {
  const fromProfile = userStore.profile?.tenantName?.trim()
  if (fromProfile) return fromProfile
  const current = userStore.myTenants.find((t) => t.isCurrent || t.tenantId === userStore.profile?.tenantId)
  return current?.tenantName || '未分配机构'
})
const canSwitchTenant = computed(() => userStore.myTenants.length > 1)

function toggleTenantMenu() {
  if (!canSwitchTenant.value) return
  tenantMenuOpen.value = !tenantMenuOpen.value
  notifyOpen.value = false
  userMenuOpen.value = false
  openGroupTitle.value = null
}

async function handleSwitchTenant(item: MyTenantItem) {
  const isCurrent = item.isCurrent || item.tenantId === userStore.profile?.tenantId
  if (isCurrent) {
    tenantMenuOpen.value = false
    return
  }
  if (item.status !== 1) {
    toast.warning('该机构已停用，暂不可切换进入')
    return
  }
  if (switchingTenantId.value !== null) return

  switchingTenantId.value = item.tenantId
  try {
    await userStore.switchTenant(item.tenantId)
    tenantMenuOpen.value = false
    toast.success(`已切换至「${item.tenantName}」`)

    // 重建实时连接以绑定新机构 Token
    try {
      await Promise.resolve(realtimeStore.stop()).catch(() => undefined)
      realtimeStore.start()
    } catch {
      // ignore realtime restart error
    }

    // 若当前页面在新机构无访问权限，则安全跳回工作台
    const currentMenuCode = route.meta?.menuCode as string | undefined
    const hasAccess = !currentMenuCode || userStore.isAdmin || userStore.menuCodes.includes(currentMenuCode)
    if (!hasAccess) {
      await router.replace('/dashboard')
    }
  } finally {
    switchingTenantId.value = null
  }
}

/* 历史打开页面标签导航栏（自动记录已访问页面，一键来回切换） */
interface VisitedTab {
  path: string
  title: string
  pinned?: boolean
}

const TABS_STORAGE_KEY = 'th_visited_tabs_v1'
const PINNED_HOME: VisitedTab = { path: '/dashboard', title: '工作台', pinned: true }

function loadInitialTabs(): VisitedTab[] {
  try {
    const raw = sessionStorage.getItem(TABS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as VisitedTab[]
      if (Array.isArray(parsed) && parsed.length) {
        const hasHome = parsed.some((t) => t.path === '/dashboard')
        return hasHome ? parsed : [PINNED_HOME, ...parsed]
      }
    }
  } catch {
    // ignore storage errors
  }
  return [PINNED_HOME]
}

const visitedTabs = ref<VisitedTab[]>(loadInitialTabs())

const allNavItemsMap = computed(() => {
  const m = new Map<string, SideNavItem>()
  for (const g of navGroups.value) {
    for (const item of g.items) m.set(item.path, item)
  }
  return m
})

function persistTabs() {
  try {
    sessionStorage.setItem(TABS_STORAGE_KEY, JSON.stringify(visitedTabs.value))
  } catch {
    // ignore storage errors
  }
}

function recordVisitedRoute(path: string, metaTitle?: string) {
  if (!path || path === '/login' || path === '/') return
  const navHit = allNavItemsMap.value.get(path)
  const title = navHit?.title || metaTitle || (path === '/dashboard' ? '工作台' : path.replace(/^\//, ''))
  const existing = visitedTabs.value.find((t) => t.path === path)
  if (existing) {
    if (title && existing.title !== title && !existing.pinned) existing.title = title
  } else {
    visitedTabs.value.push({ path, title, pinned: path === '/dashboard' })
    if (visitedTabs.value.length > 10) {
      const dropIdx = visitedTabs.value.findIndex((t) => !t.pinned && t.path !== path)
      if (dropIdx !== -1) visitedTabs.value.splice(dropIdx, 1)
    }
  }
  persistTabs()
  scrollActiveTabIntoView()
}

function closeTab(path: string) {
  const idx = visitedTabs.value.findIndex((t) => t.path === path)
  if (idx === -1 || visitedTabs.value[idx].pinned) return
  const wasActive = activeMenu.value === path
  visitedTabs.value.splice(idx, 1)
  persistTabs()
  nextTick(updateTabsScrollState)
  if (wasActive) {
    const next = visitedTabs.value[Math.max(0, idx - 1)] || PINNED_HOME
    router.push(next.path)
  }
}

const tabsScrollRef = ref<HTMLElement | null>(null)
const tabsMenuRef = ref<HTMLElement | null>(null)
const tabsMenuOpen = ref(false)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)

const tabsMaskClass = computed(() => {
  if (canScrollLeft.value && canScrollRight.value) return 'tabs-fade-both'
  if (canScrollRight.value) return 'tabs-fade-right'
  if (canScrollLeft.value) return 'tabs-fade-left'
  return ''
})

function updateTabsScrollState() {
  const el = tabsScrollRef.value
  if (!el) return
  canScrollLeft.value = el.scrollLeft > 4
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
}

function scrollTabsBy(delta: number) {
  tabsScrollRef.value?.scrollBy({ left: delta, behavior: 'smooth' })
}

function onTabsWheel(e: WheelEvent) {
  const el = tabsScrollRef.value
  if (!el) return
  if (el.scrollWidth <= el.clientWidth) return
  el.scrollLeft += e.deltaY || e.deltaX
  updateTabsScrollState()
}

function scrollActiveTabIntoView() {
  nextTick(() => {
    const el = tabsScrollRef.value
    if (!el) return
    const activeEl = el.querySelector<HTMLElement>('[data-active-tab="true"]')
    activeEl?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
    updateTabsScrollState()
  })
}

function closeOtherTabs() {
  visitedTabs.value = visitedTabs.value.filter((t) => t.pinned || t.path === activeMenu.value)
  tabsMenuOpen.value = false
  persistTabs()
  scrollActiveTabIntoView()
}

function isGroupActive(group: SideNavGroup) {
  return group.items.some((item) => item.path === activeMenu.value)
}

function handleGroupClick(group: SideNavGroup) {
  if (group.items.length === 1) {
    openGroupTitle.value = null
    go(group.items[0].path)
    return
  }
  openGroupTitle.value = openGroupTitle.value === group.title ? null : group.title
  notifyOpen.value = false
  userMenuOpen.value = false
  tenantMenuOpen.value = false
}

function go(path: string) {
  mobileMenuOpen.value = false
  notifyOpen.value = false
  tenantMenuOpen.value = false
  openGroupTitle.value = null
  if (route.path !== path) router.push(path)
}

async function toggleNotify() {
  notifyOpen.value = !notifyOpen.value
  userMenuOpen.value = false
  tenantMenuOpen.value = false
  openGroupTitle.value = null
  if (notifyOpen.value) {
    try {
      const res = await getMessages({ isRead: false, page: 1, pageSize: 8 })
      unreadMessages.value = res.items ?? []
    } catch {
      unreadMessages.value = []
    }
  }
}

async function handleLogout() {
  userMenuOpen.value = false
  openGroupTitle.value = null
  const ok = await confirmAction({
    title: '退出当前工作台？',
    message: '退出登录后将安全断开实时消息通道，下次访问需重新验证身份。',
    cancelText: '暂不退出',
    mode: 'slide',
    slideHint: '向右滑动以退出登录',
    slideDoneText: '已安全退出 ✓'
  })
  if (!ok) return

  try {
    sessionStorage.removeItem(TABS_STORAGE_KEY)
  } catch {
    // ignore
  }
  try {
    await userStore.logout()
  } catch {
    // ignore store error so redirect still runs
  }
  try {
    void Promise.resolve(realtimeStore.stop()).catch(() => undefined)
  } catch {
    // ignore realtime stop error
  }
  toast.info('已安全退出登录')

  let loginHref = '/login'
  try {
    loginHref = router.resolve('/login').href || '/login'
  } catch {
    loginHref = '/login'
  }
  try {
    await router.replace({ path: '/login', query: {} })
  } catch {
    // fallback handled below
  }
  window.setTimeout(() => {
    window.location.replace(loginHref)
  }, 60)
}

function onDocClick(e: MouseEvent) {
  const target = e.target as Node
  if (!tenantMenuRef.value?.contains(target)) tenantMenuOpen.value = false
  if (!notifyRef.value?.contains(target)) notifyOpen.value = false
  if (!userMenuRef.value?.contains(target)) userMenuOpen.value = false
  if (!navBarRef.value?.contains(target)) openGroupTitle.value = null
  if (!tabsMenuRef.value?.contains(target)) tabsMenuOpen.value = false
}

watch(
  () => route.path,
  () => {
    mobileMenuOpen.value = false
    openGroupTitle.value = null
    dockOpen.value = false
    routeBarActive.value = true
    if (routeBarTimer) window.clearTimeout(routeBarTimer)
    routeBarTimer = window.setTimeout(() => {
      routeBarActive.value = false
    }, 480)
    recordVisitedRoute(route.path, route.meta?.title as string | undefined)
  },
  { immediate: true }
)

onMounted(() => {
  document.addEventListener('mousedown', onDocClick)
  window.addEventListener('resize', updateTabsScrollState)
  scrollActiveTabIntoView()
  realtimeStore.start()
  const welcome = userStore.consumeWelcome()
  if (welcome) {
    toast.success(`欢迎回来，${welcome.nickname}！`)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocClick)
  window.removeEventListener('resize', updateTabsScrollState)
  if (dockHideTimer) window.clearTimeout(dockHideTimer)
})
</script>

<template>
  <!-- 静奢多层次丝绸纸纹背景 × 上下双 Apple Liquid Glass 液态玻璃 Dock -->
  <div class="journal-paper-bg flex min-h-screen w-full flex-col text-ink">
    <!-- 顶部切页极细香槟金进度条 -->
    <div
      class="pointer-events-none fixed top-0 right-0 left-0 z-[110] h-[2px] origin-left bg-gradient-to-r from-[#c9a96e] via-accent to-[#c9a96e] transition-all duration-450"
      :class="routeBarActive ? 'scale-x-100 opacity-100' : 'scale-x-0 opacity-0'"
    />

    <!-- iOS 26 Top Scroll Edge Effect：内容在顶部液态玻璃胶囊下方自然淡出 -->
    <div class="scroll-edge-top pointer-events-none fixed inset-x-0 top-0 z-30 h-22" />

    <!-- 一、顶部 iOS 26 GlassEffectContainer 分组液态玻璃工具栏 -->
    <header ref="navBarRef" class="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
      <div class="mx-auto flex w-full max-w-[1380px] items-center justify-between gap-3">
        <!-- Union Group 1：品牌徽标 + 主导航液态玻璃胶囊 -->
        <GlassEffectContainer :spacing="10">
          <LiquidGlass
            :radius="999"
            :bezel="18"
            :refraction="32"
            :blur="2.2"
            interactive
            class="h-[52px] rounded-full px-2 sm:px-2.5"
          >
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                class="btn-spring flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 hover:bg-white/40 hover:text-ink dark:hover:bg-white/10 lg:hidden"
                aria-label="打开导航"
                @click="mobileMenuOpen = true"
              >
                <Menu class="h-4.5 w-4.5" />
              </button>

              <button
                type="button"
                class="group flex shrink-0 cursor-pointer items-center gap-2 rounded-full py-1 pr-2.5 pl-1 transition-colors hover:bg-white/35 dark:hover:bg-white/10"
                @click="go('/dashboard')"
              >
                <img
                  src="/logo.png"
                  alt="TeacherHub"
                  class="h-8 w-8 shrink-0 object-contain drop-shadow-[0_2px_4px_rgba(25,24,22,0.16)] transition-transform duration-200 group-hover:scale-105"
                />
                <span class="hidden font-serif text-[14px] font-bold tracking-[-0.02em] text-ink sm:inline">
                  TeacherHub
                </span>
              </button>

              <span class="hidden h-4 w-px bg-ink/10 dark:bg-white/15 lg:block" />

              <nav class="hidden items-center gap-0.5 lg:flex">
                <div v-for="group in navGroups" :key="group.title" class="relative">
                  <button
                    type="button"
                    class="btn-spring flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-all duration-150"
                    :class="[
                      isGroupActive(group)
                        ? 'lg-active-lens font-semibold text-ink'
                        : openGroupTitle === group.title
                          ? 'bg-white/45 text-ink dark:bg-white/12'
                          : 'text-ink-2 hover:bg-white/32 hover:text-ink dark:hover:bg-white/10'
                    ]"
                    @click="handleGroupClick(group)"
                  >
                    <span>{{ group.title }}</span>
                    <ChevronDown
                      v-if="group.items.length > 1"
                      class="h-3.5 w-3.5 opacity-60 transition-transform duration-200"
                      :class="openGroupTitle === group.title && 'rotate-180'"
                    />
                  </button>

                  <!-- 液态玻璃双列 Mega-Popover -->
                  <Transition name="dialog-pop">
                    <div
                      v-if="openGroupTitle === group.title && group.items.length > 1"
                      class="liquid-glass-popover absolute top-13 left-0 z-50 w-[344px] rounded-[24px] p-2.5"
                    >
                      <div class="mb-1.5 flex items-center justify-between px-2.5 pt-1">
                        <span class="font-mono text-[10px] font-semibold tracking-[0.15em] text-ink-3 uppercase">
                          {{ group.title }} · STUDIO
                        </span>
                        <span class="font-mono text-[10px] text-ink-3">{{ group.items.length }}</span>
                      </div>
                      <div class="grid grid-cols-2 gap-1">
                        <button
                          v-for="item in group.items"
                          :key="item.path"
                          type="button"
                          class="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left text-[13px] font-medium transition-colors"
                          :class="
                            activeMenu === item.path
                              ? 'lg-active-lens font-semibold text-ink'
                              : 'text-ink-2 hover:bg-white/45 hover:text-ink dark:hover:bg-white/10'
                          "
                          @click="go(item.path)"
                        >
                          <span
                            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                            :class="
                              activeMenu === item.path
                                ? 'bg-accent text-accent-fg shadow-xs'
                                : 'bg-white/55 text-ink-2 dark:bg-white/10'
                            "
                          >
                            <component :is="item.icon" class="h-3.5 w-3.5" />
                          </span>
                          <span class="truncate">{{ item.title }}</span>
                        </button>
                      </div>
                    </div>
                  </Transition>
                </div>
              </nav>
            </div>
          </LiquidGlass>
        </GlassEffectContainer>

        <!-- 中央独立悬浮：#1-238 上课中灵动岛 -->
        <DynamicIsland />

        <!-- Union Group 2：实时状态 + 新建 + 快捷命令 + 主题与账号控制液态玻璃胶囊 -->
        <GlassEffectContainer :spacing="10">
          <LiquidGlass
            :radius="999"
            :bezel="18"
            :refraction="32"
            :blur="2.2"
            interactive
            class="h-[52px] rounded-full px-2 sm:px-2.5"
          >
            <div class="flex shrink-0 items-center gap-1.5">
              <RealtimeBadge />

              <LiquidCreateMenu />

              <span class="hidden h-4 w-px bg-ink/10 dark:bg-white/15 sm:block" />

              <button
                type="button"
                class="btn-spring hidden h-8.5 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs text-ink-2 transition-colors hover:bg-white/40 hover:text-ink dark:hover:bg-white/10 md:inline-flex"
                title="快捷命令 (⌘K)"
                @click="commandOpen = true"
              >
                <Search class="h-3.5 w-3.5" />
                <kbd class="font-mono text-[10px] text-ink-3">⌘K</kbd>
              </button>

              <ThemeSwitcher />

              <!-- 所属机构切换胶囊 -->
              <div ref="tenantMenuRef" class="relative">
                <button
                  type="button"
                  :title="canSwitchTenant ? `切换所属机构（当前：${currentTenantName}）` : `当前所属机构：${currentTenantName}`"
                  class="btn-spring flex h-8.5 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-all duration-150"
                  :class="[
                    canSwitchTenant
                      ? 'cursor-pointer border-[#c9a96e]/35 bg-white/50 text-ink shadow-xs hover:border-[#c9a96e]/65 hover:bg-white/75 dark:border-[#c9a96e]/30 dark:bg-white/10 dark:hover:bg-white/18'
                      : 'cursor-default border-white/50 bg-white/35 text-ink-2 dark:border-white/12 dark:bg-white/8',
                    tenantMenuOpen && 'border-accent/45 bg-white/80 text-ink ring-2 ring-accent/12 dark:bg-white/16'
                  ]"
                  @click="toggleTenantMenu"
                >
                  <span class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                    <Building2 class="h-3 w-3" />
                  </span>
                  <span class="hidden max-w-[116px] truncate sm:inline xl:max-w-[148px]">
                    {{ currentTenantName }}
                  </span>
                  <ChevronDown
                    v-if="canSwitchTenant"
                    class="h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform duration-200"
                    :class="tenantMenuOpen && 'rotate-180 text-accent'"
                  />
                </button>

                <Transition name="dialog-pop">
                  <div
                    v-if="tenantMenuOpen && canSwitchTenant"
                    class="liquid-glass-popover absolute top-13 right-0 z-50 w-[308px] overflow-hidden rounded-[24px] p-2"
                  >
                    <div class="flex items-center justify-between border-b border-line-hair px-2.5 pt-1 pb-2">
                      <div>
                        <div class="text-xs font-semibold text-ink">切换所属机构</div>
                        <div class="mt-0.5 text-[10.5px] text-ink-3">选择后将刷新当前工作台数据</div>
                      </div>
                      <span class="rounded-full bg-paper-elevated px-2 py-0.5 font-mono text-[10.5px] font-semibold text-ink-2">
                        {{ userStore.myTenants.length }} 家
                      </span>
                    </div>

                    <div class="mt-1.5 max-h-72 space-y-1 overflow-y-auto pr-0.5">
                      <button
                        v-for="item in userStore.myTenants"
                        :key="item.tenantId"
                        type="button"
                        :disabled="item.status !== 1 || switchingTenantId !== null"
                        class="group flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-2.5 text-left transition-all duration-150"
                        :class="[
                          item.isCurrent || item.tenantId === userStore.profile?.tenantId
                            ? 'lg-active-lens border border-[#c9a96e]/35 text-ink'
                            : item.status !== 1
                              ? 'cursor-not-allowed opacity-55'
                              : 'cursor-pointer text-ink-2 hover:bg-white/55 hover:text-ink dark:hover:bg-white/10'
                        ]"
                        @click="handleSwitchTenant(item)"
                      >
                        <span
                          class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-serif text-xs font-bold transition-colors"
                          :class="
                            item.isCurrent || item.tenantId === userStore.profile?.tenantId
                              ? 'border border-[#c9a96e]/45 bg-[#181715] text-[#dfc38d]'
                              : 'border border-line-weak bg-paper text-ink-2 group-hover:border-accent/30 group-hover:text-accent'
                          "
                        >
                          {{ (item.tenantName || '机').charAt(0) }}
                        </span>

                        <div class="min-w-0 flex-1">
                          <div class="flex items-center gap-1.5">
                            <span class="truncate text-[13px] font-semibold text-ink">
                              {{ item.tenantName }}
                            </span>
                            <span
                              v-if="item.isCurrent || item.tenantId === userStore.profile?.tenantId"
                              class="shrink-0 rounded-full border border-accent/25 bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold leading-none text-accent"
                            >
                              当前
                            </span>
                            <span
                              v-else-if="item.status !== 1"
                              class="shrink-0 rounded-full border border-line-weak bg-paper-elevated px-1.5 py-0.5 text-[10px] font-medium leading-none text-ink-3"
                            >
                              已停用
                            </span>
                          </div>
                          <div class="mt-1 flex items-center gap-1.5 text-[11px] text-ink-3">
                            <span class="rounded-md bg-paper-elevated/90 px-1.5 py-0.5 text-[10px] font-medium text-ink-2">
                              {{ item.userTypeName || '成员' }}
                            </span>
                            <span class="truncate font-mono text-[10.5px]">{{ item.tenantCode }}</span>
                          </div>
                        </div>

                        <div class="flex shrink-0 items-center">
                          <Loader2
                            v-if="switchingTenantId === item.tenantId"
                            class="h-4 w-4 animate-spin text-accent"
                          />
                          <Check
                            v-else-if="item.isCurrent || item.tenantId === userStore.profile?.tenantId"
                            class="h-4 w-4 text-accent"
                          />
                        </div>
                      </button>
                    </div>
                  </div>
                </Transition>
              </div>

              <!-- 通知铃铛（保留 MorphIcon） -->
              <div ref="notifyRef" class="relative">
                <button
                  type="button"
                  class="btn-spring relative flex h-8.5 w-8.5 cursor-pointer items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-white/40 hover:text-ink dark:hover:bg-white/10"
                  :class="notifyOpen && 'bg-white/50 text-accent dark:bg-white/12'"
                  aria-label="通知中心"
                  @click="toggleNotify"
                >
                  <MorphIcon
                    :icon="notifyOpen || realtimeStore.unreadCount ? BellRing : BellMorph"
                    :size="18"
                    reduced-motion="user"
                  />
                  <span
                    v-if="realtimeStore.unreadCount > 0"
                    class="num-tabular absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-sk-red px-1 text-[10px] font-bold text-white shadow-xs"
                  >
                    {{ realtimeStore.unreadCount > 99 ? '99+' : realtimeStore.unreadCount }}
                  </span>
                </button>

                <Transition name="dialog-pop">
                  <div
                    v-if="notifyOpen"
                    class="liquid-glass-popover absolute top-13 right-0 z-50 w-80 overflow-hidden rounded-[24px]"
                  >
                    <div class="flex items-center justify-between border-b border-line-hair px-4 py-3">
                      <span class="text-sm font-semibold text-ink">实时通知</span>
                      <span v-if="realtimeStore.unreadCount" class="font-mono text-[11px] font-semibold text-accent">
                        {{ realtimeStore.unreadCount }} 未读
                      </span>
                    </div>

                    <div class="max-h-72 divide-y divide-line-hair overflow-y-auto">
                      <template v-if="unreadMessages.length">
                        <button
                          v-for="item in unreadMessages"
                          :key="item.id"
                          type="button"
                          class="flex w-full cursor-pointer items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-white/45 dark:hover:bg-white/8"
                          @click="go('/messages')"
                        >
                          <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />
                          <span class="min-w-0 flex-1">
                            <span class="block truncate text-xs font-semibold text-ink">{{ item.title }}</span>
                            <span class="mt-0.5 block text-[11px] text-ink-3">
                              {{ item.typeLabel || item.typeName || '站内消息' }} · {{ formatDateTimeShort(item.createdTime) }}
                            </span>
                          </span>
                        </button>
                      </template>
                      <template v-else-if="realtimeStore.recentEvents.length">
                        <div
                          v-for="(ev, idx) in realtimeStore.recentEvents.slice(0, 6)"
                          :key="`${ev.at}-${idx}`"
                          class="flex items-start gap-2.5 px-4 py-2.5"
                        >
                          <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sk-green" />
                          <div class="min-w-0 flex-1">
                            <div class="truncate text-xs font-semibold text-ink">{{ ev.eventType }}</div>
                            <div class="text-[11px] text-ink-3">{{ ev.at }}</div>
                          </div>
                        </div>
                      </template>
                      <JEmpty
                        v-else
                        compact
                        title="暂无新通知"
                        description="学生签到、交作业或排课变动会实时出现在这里"
                      />
                    </div>

                    <button
                      type="button"
                      class="w-full cursor-pointer border-t border-line-hair bg-white/30 py-2.5 text-center text-xs font-medium text-ink-2 transition-colors hover:bg-white/55 hover:text-ink dark:bg-white/5 dark:hover:bg-white/10"
                      @click="go('/messages')"
                    >
                      查看全部消息 →
                    </button>
                  </div>
                </Transition>
              </div>

              <!-- 头像胶囊 -->
              <div ref="userMenuRef" class="relative">
                <button
                  type="button"
                  class="btn-spring flex cursor-pointer items-center gap-2 rounded-full border border-white/60 bg-white/45 py-0.5 pr-2.5 pl-0.5 text-xs font-medium text-ink shadow-xs transition-colors hover:bg-white/70 dark:border-white/15 dark:bg-white/10 dark:hover:bg-white/18"
                  @click="userMenuOpen = !userMenuOpen; notifyOpen = false; tenantMenuOpen = false; openGroupTitle = null"
                >
                  <span class="flex h-7 w-7 items-center justify-center rounded-full border border-[#c9a96e]/40 bg-[#181715] font-serif text-[11px] font-bold text-[#dfc38d]">
                    {{ userStore.displayName.charAt(0) }}
                  </span>
                  <span class="hidden max-w-[82px] truncate sm:inline">{{ userStore.displayName }}</span>
                  <ChevronDown
                    class="h-3.5 w-3.5 text-ink-3 transition-transform duration-200"
                    :class="userMenuOpen && 'rotate-180'"
                  />
                </button>

                <Transition name="dialog-pop">
                  <div
                    v-if="userMenuOpen"
                    class="liquid-glass-popover absolute top-13 right-0 z-50 w-56 overflow-hidden rounded-[24px] p-1.5"
                  >
                    <div class="border-b border-line-hair px-3 py-2.5">
                      <div class="truncate text-sm font-semibold text-ink">{{ userStore.displayName }}</div>
                      <div class="mt-0.5 truncate text-[11px] text-ink-3">
                        {{ [roleText, userStore.profile?.tenantName].filter(Boolean).join(' · ') || '未分配角色' }}
                      </div>
                    </div>
                    <div class="mt-1 space-y-0.5">
                      <button
                        type="button"
                        class="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-ink transition-colors hover:bg-white/50 dark:hover:bg-white/10"
                        @click="profileVisible = true; userMenuOpen = false"
                      >
                        <User class="h-3.5 w-3.5 text-ink-2" />
                        个人名片与密码
                      </button>
                      <button
                        type="button"
                        class="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-sk-red transition-colors hover:bg-sk-red-face"
                        @click.stop.prevent="handleLogout"
                      >
                        <LogOut class="h-3.5 w-3.5" />
                        退出登录
                      </button>
                    </div>
                  </div>
                </Transition>
              </div>
            </div>
          </LiquidGlass>
        </GlassEffectContainer>
      </div>
    </header>

    <!-- 二、全幅通透杂志工作区 -->
    <main class="relative z-10 mx-auto w-full max-w-[1380px] flex-1 px-4 pt-4 pb-14 sm:px-6 lg:px-8">
      <!-- 历史页面多页签导航栏（左右渐隐遮罩 + 溢出微箭头 + 滚轮横滑 + 下拉总览，彻底告别生硬截断） -->
      <nav
        aria-label="已打开页面导航栏"
        class="mb-4 flex items-center gap-1.5"
      >
        <!-- 左侧溢出平滑回滚按钮 -->
        <button
          v-if="canScrollLeft"
          type="button"
          aria-label="向左滚动页签"
          class="btn-spring flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line-weak bg-card/85 text-ink-2 shadow-xs transition-colors hover:border-line hover:text-ink"
          @click="scrollTabsBy(-200)"
        >
          <ChevronLeft class="h-3.5 w-3.5" />
        </button>

        <!-- 可横滑渐隐页签轨道 -->
        <div
          ref="tabsScrollRef"
          class="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          :class="tabsMaskClass"
          @scroll="updateTabsScrollState"
          @wheel.prevent="onTabsWheel"
        >
          <div
            v-for="tab in visitedTabs"
            :key="tab.path"
            :data-active-tab="activeMenu === tab.path ? 'true' : undefined"
            class="group flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] transition-all duration-200"
            :class="
              activeMenu === tab.path
                ? 'border-line bg-card font-semibold text-ink shadow-xs'
                : 'border-line-hair bg-card/60 text-ink-2 hover:border-line-weak hover:bg-card/90 hover:text-ink'
            "
          >
            <button
              type="button"
              class="flex cursor-pointer items-center gap-1.5 whitespace-nowrap"
              @click="go(tab.path)"
            >
              <span
                class="h-1.5 w-1.5 rounded-full transition-colors"
                :class="activeMenu === tab.path ? 'bg-accent' : 'bg-ink-3/40 group-hover:bg-ink-2'"
              />
              <component
                :is="allNavItemsMap.get(tab.path)?.icon || LayoutDashboard"
                class="h-3.5 w-3.5 shrink-0 opacity-75"
                :class="activeMenu === tab.path && 'text-accent opacity-100'"
              />
              <span>{{ tab.title }}</span>
            </button>

            <button
              v-if="!tab.pinned"
              type="button"
              aria-label="关闭页面标签"
              class="ml-0.5 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-ink-3 opacity-60 transition-all hover:bg-ink/10 hover:text-ink hover:opacity-100 dark:hover:bg-white/15"
              @click.stop="closeTab(tab.path)"
            >
              <X class="h-2.5 w-2.5" />
            </button>
          </div>
        </div>

        <!-- 右侧溢出平滑滚动按钮 -->
        <button
          v-if="canScrollRight"
          type="button"
          aria-label="向右滚动页签"
          class="btn-spring flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line-weak bg-card/85 text-ink-2 shadow-xs transition-colors hover:border-line hover:text-ink"
          @click="scrollTabsBy(200)"
        >
          <ChevronRight class="h-3.5 w-3.5" />
        </button>

        <!-- 右侧已打开页签总览与清理胶囊 -->
        <div v-if="visitedTabs.length > 1" ref="tabsMenuRef" class="relative shrink-0">
          <button
            type="button"
            class="btn-spring flex h-7 cursor-pointer items-center gap-1 rounded-full border border-line-weak bg-card/80 px-2.5 text-[11px] font-medium text-ink-2 shadow-xs transition-colors hover:border-line hover:text-ink"
            title="已打开页面列表与管理"
            @click="tabsMenuOpen = !tabsMenuOpen"
          >
            <span class="num-tabular">{{ visitedTabs.length }}</span>
            <ChevronDown class="h-3 w-3 opacity-65 transition-transform" :class="tabsMenuOpen && 'rotate-180'" />
          </button>

          <Transition name="dialog-pop">
            <div
              v-if="tabsMenuOpen"
              class="liquid-glass-popover absolute top-9 right-0 z-40 w-48 overflow-hidden rounded-[20px] p-1.5"
            >
              <div class="max-h-60 space-y-0.5 overflow-y-auto">
                <button
                  v-for="tab in visitedTabs"
                  :key="`pop-${tab.path}`"
                  type="button"
                  class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors"
                  :class="
                    activeMenu === tab.path
                      ? 'lg-active-lens font-semibold text-ink'
                      : 'text-ink-2 hover:bg-white/45 hover:text-ink dark:hover:bg-white/10'
                  "
                  @click="go(tab.path); tabsMenuOpen = false"
                >
                  <span class="truncate">{{ tab.title }}</span>
                  <span v-if="activeMenu === tab.path" class="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                </button>
              </div>
              <div v-if="visitedTabs.length > 2" class="mt-1 border-t border-line-hair pt-1">
                <button
                  type="button"
                  class="flex w-full cursor-pointer items-center justify-center rounded-xl py-1.5 text-[11.5px] font-medium text-ink-3 transition-colors hover:bg-sk-red-face hover:text-sk-red"
                  @click="closeOtherTabs"
                >
                  关闭其他页签
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </nav>

      <router-view v-slot="{ Component, route: currentRoute }">
        <Transition name="journal-page" mode="out-in" appear>
          <component :is="Component" :key="`${currentRoute.path}-${userStore.profile?.tenantId ?? 0}`" />
        </Transition>
      </router-view>
    </main>

    <!-- 三、底部边缘感应区 + iOS 26 GlassEffectContainer 分体双胶囊自动隐藏 Dock -->
    <div
      class="fixed inset-x-0 bottom-0 z-30 flex h-10 items-end justify-center pb-2"
      @mouseenter="showDock"
      @mouseleave="scheduleHideDock"
      @touchstart.passive="showDock"
    >
      <div
        class="pointer-events-none h-1 w-14 rounded-full bg-ink/20 transition-all duration-300 dark:bg-white/25"
        :class="dockOpen ? 'scale-x-50 opacity-0' : 'scale-x-100 opacity-100'"
      />
    </div>

    <div
      class="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-3"
    >
      <nav
        aria-label="快捷切换坞"
        class="dock-auto-panel"
        :class="
          dockOpen
            ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
            : 'pointer-events-none translate-y-[calc(100%+32px)] scale-[0.96] opacity-0'
        "
        @mouseenter="showDock"
        @mouseleave="scheduleHideDock"
        @focusin="showDock"
        @focusout="scheduleHideDock"
      >
        <GlassEffectContainer :spacing="10">
          <!-- Union Group 1：核心教学高频直达主胶囊 -->
          <LiquidGlass
            :radius="999"
            :bezel="18"
            :refraction="36"
            :blur="2.0"
            variant="prominent"
            interactive
            class="h-[52px] rounded-full px-2"
          >
            <div class="flex items-center gap-1">
              <button
                v-for="item in dockItems"
                :key="item.path"
                type="button"
                class="btn-spring flex h-9.5 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-all duration-200 hover:-translate-y-0.5"
                :class="
                  activeMenu === item.path
                    ? 'lg-active-lens font-semibold text-ink'
                    : 'text-ink-2 hover:bg-white/30 hover:text-ink dark:hover:bg-white/10'
                "
                @click="go(item.path)"
              >
                <component
                  :is="item.icon"
                  class="h-4 w-4 shrink-0 transition-colors"
                  :class="activeMenu === item.path ? 'text-accent' : ''"
                />
                <span class="hidden sm:inline">{{ item.title }}</span>
              </button>
            </div>
          </LiquidGlass>

          <!-- Union Group 2：iOS 26 标志性独立伴生操作胶囊（消息 + 回顶，微染色强调玻璃） -->
          <LiquidGlass
            :radius="999"
            :bezel="18"
            :refraction="36"
            :blur="2.0"
            variant="prominent"
            tint
            interactive
            class="h-[52px] rounded-full px-1.5"
          >
            <div class="flex items-center gap-0.5">
              <button
                type="button"
                title="消息中心"
                class="btn-spring relative flex h-9.5 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-medium transition-all duration-200 hover:-translate-y-0.5"
                :class="
                  activeMenu === '/messages'
                    ? 'lg-active-lens font-semibold text-ink'
                    : 'text-ink-2 hover:bg-white/30 hover:text-ink dark:hover:bg-white/10'
                "
                @click="go('/messages')"
              >
                <MessageSquare class="h-4 w-4 shrink-0" :class="activeMenu === '/messages' ? 'text-accent' : ''" />
                <span class="hidden md:inline">消息</span>
                <span
                  v-if="realtimeStore.unreadCount > 0"
                  class="h-1.5 w-1.5 rounded-full bg-sk-red"
                />
              </button>

              <button
                type="button"
                title="回到顶部"
                class="btn-spring flex h-9.5 w-9.5 cursor-pointer items-center justify-center rounded-full text-ink-2 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/30 hover:text-ink dark:hover:bg-white/10"
                @click="scrollToTop"
              >
                <ArrowUp class="h-4 w-4" />
              </button>
            </div>
          </LiquidGlass>
        </GlassEffectContainer>
      </nav>
    </div>

    <!-- 移动端全模块网格抽屉 -->
    <Teleport to="body">
      <Transition name="fade-backdrop">
        <div
          v-if="mobileMenuOpen"
          class="fixed inset-0 z-50 flex items-end bg-[#141311]/45 p-3 backdrop-blur-[6px] sm:items-center sm:justify-center lg:hidden"
          @click.self="mobileMenuOpen = false"
        >
          <div class="liquid-glass-popover animate-pop max-h-[82vh] w-full max-w-md overflow-y-auto rounded-[28px] p-5">
            <div class="mb-4 flex items-center justify-between border-b border-line-hair pb-3">
              <span class="text-sm font-semibold text-ink">全部功能模块</span>
              <button
                type="button"
                class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/50 text-ink-2 dark:bg-white/10"
                @click="mobileMenuOpen = false"
              >
                <X class="h-4 w-4" />
              </button>
            </div>
            <div class="space-y-4">
              <div v-for="group in navGroups" :key="group.title">
                <div class="mb-2 text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
                  {{ group.title }}
                </div>
                <div class="grid grid-cols-2 gap-1.5">
                  <button
                    v-for="item in group.items"
                    :key="item.path"
                    type="button"
                    class="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-medium"
                    :class="activeMenu === item.path ? 'liquid-glass-active font-semibold text-ink' : 'bg-white/40 text-ink-2 dark:bg-white/8'"
                    @click="go(item.path)"
                  >
                    <component :is="item.icon" class="h-4 w-4 shrink-0" />
                    <span class="truncate">{{ item.title }}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <ProfileDialog v-model="profileVisible" />
    <CommandPalette v-model:open="commandOpen" :groups="navGroups" @navigate="go" />
    <BackToTopRing />
  </div>
</template>
