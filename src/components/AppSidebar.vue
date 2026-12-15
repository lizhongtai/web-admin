<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { ChevronLeft } from 'lucide-vue-next'
import type { SideNavGroup } from '@/types/nav'

const props = defineProps<{
  groups: SideNavGroup[]
  activePath: string
  collapsed: boolean
  showMemo?: boolean
  remaining?: number
  total?: number
  percent?: number
}>()

const emit = defineEmits<{
  'toggle-collapse': []
  navigate: [path: string]
}>()

const navRef = ref<HTMLElement | null>(null)
const pillStyle = ref<{ top: number; height: number; visible: boolean }>({
  top: 0,
  height: 36,
  visible: false
})

function syncActivePill() {
  nextTick(() => {
    const nav = navRef.value
    if (!nav) return
    const activeEl = nav.querySelector<HTMLElement>('[data-active="true"]')
    if (!activeEl) {
      pillStyle.value.visible = false
      return
    }
    const navRect = nav.getBoundingClientRect()
    const elRect = activeEl.getBoundingClientRect()
    pillStyle.value = {
      top: elRect.top - navRect.top + nav.scrollTop,
      height: elRect.height,
      visible: true
    }
  })
}

onMounted(() => {
  syncActivePill()
  window.setTimeout(syncActivePill, 180)
})

watch(
  () => [props.activePath, props.collapsed, props.groups.length],
  () => {
    syncActivePill()
    window.setTimeout(syncActivePill, 320)
  }
)
</script>

<template>
  <!-- 取消硬切直角边框，自然融入外层柔和暖雾底色（Craft / Arc / Linear 桌面端拓扑） -->
  <aside
    class="relative flex h-full flex-col bg-transparent text-ink transition-[width] duration-300 select-none"
    style="transition-timing-function: var(--ease-silk)"
    :class="collapsed ? 'w-[72px]' : 'w-[228px]'"
  >
    <!-- 顶部静奢品牌区（无虚线、无拥挤） -->
    <div
      class="flex h-[64px] items-center justify-between transition-all duration-300"
      :class="collapsed ? 'justify-center px-2' : 'px-4'"
    >
      <button
        type="button"
        class="group flex min-w-0 cursor-pointer items-center gap-2.5 text-left"
        @click="emit('navigate', '/dashboard')"
      >
        <div
          class="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-xl border border-line-weak bg-card text-accent shadow-xs transition-colors duration-200 group-hover:border-line"
        >
          <img src="/logo.png" alt="TeacherHub" class="h-6 w-6 object-contain" />
        </div>
        <div v-if="!collapsed" class="min-w-0">
          <div class="truncate text-[14px] font-semibold tracking-[-0.02em] text-ink">
            TeacherHub
          </div>
          <div class="truncate text-[10.5px] font-medium text-ink-3">
            教务工作台
          </div>
        </div>
      </button>

      <!-- 克制的侧栏收起按钮 -->
      <button
        v-if="!collapsed"
        type="button"
        class="btn-spring hidden h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-card/80 hover:text-ink lg:flex"
        title="收起侧边栏"
        @click="emit('toggle-collapse')"
      >
        <ChevronLeft class="h-4 w-4" />
      </button>
    </div>

    <!-- 折叠态展开按钮 -->
    <div v-if="collapsed" class="mb-1 hidden justify-center lg:flex">
      <button
        type="button"
        class="btn-spring flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-card/80 hover:text-ink"
        title="展开侧边栏"
        @click="emit('toggle-collapse')"
      >
        <ChevronLeft class="h-4 w-4 rotate-180" />
      </button>
    </div>

    <!-- 导航列表：纯留白分组 + 保留液态滑动高亮胶囊 + 收敛图标悬停乱晃 -->
    <nav ref="navRef" class="relative flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-3 py-3">
      <!-- 液态滑动高亮胶囊（光学白浮片 + 精致柔和投影） -->
      <div
        v-if="pillStyle.visible"
        class="pointer-events-none absolute right-3 left-3 z-0 rounded-xl border border-line-weak bg-card shadow-xs transition-all duration-350"
        style="transition-timing-function: var(--ease-spring)"
        :style="{
          transform: `translateY(${pillStyle.top}px)`,
          height: `${pillStyle.height}px`,
          top: '0px'
        }"
      >
        <span class="absolute top-2 bottom-2 left-0 w-[2.5px] rounded-r-full bg-accent" />
      </div>

      <div v-for="group in groups" :key="group.title" class="relative z-[1]">
        <div
          v-if="!collapsed"
          class="mb-1.5 px-2.5 text-[10.5px] font-semibold tracking-[0.06em] text-ink-3/90 uppercase"
        >
          {{ group.title }}
        </div>
        <div v-else class="mx-auto my-2 h-px w-5 bg-line-weak" />

        <div class="space-y-0.5">
          <button
            v-for="item in group.items"
            :key="item.path"
            :data-active="activePath === item.path ? 'true' : 'false'"
            type="button"
            :title="collapsed ? item.title : undefined"
            class="btn-spring group relative flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors duration-150"
            :class="[
              collapsed ? 'justify-center px-0' : '',
              activePath === item.path
                ? 'font-semibold text-ink'
                : 'text-ink-2 hover:bg-card/55 hover:text-ink'
            ]"
            @click="emit('navigate', item.path)"
          >
            <component
              :is="item.icon"
              class="h-4 w-4 shrink-0 transition-colors duration-150"
              :class="activePath === item.path ? 'text-accent' : 'text-ink-3 group-hover:text-ink-2'"
            />
            <span v-if="!collapsed" class="truncate">{{ item.title }}</span>
          </button>
        </div>
      </div>
    </nav>

    <!-- 底部极简课次进度微条（彻底去除歪斜便签纸与虚线框） -->
    <div v-if="showMemo && !collapsed" class="px-3 pb-3.5">
      <button
        type="button"
        class="group w-full cursor-pointer rounded-2xl border border-line-weak bg-card/75 p-3 text-left transition-all duration-200 hover:border-line hover:bg-card hover:shadow-xs"
        @click="emit('navigate', '/schedules')"
      >
        <div class="flex items-center justify-between text-[11.5px]">
          <span class="font-medium text-ink-2">今日课次进度</span>
          <span class="num-tabular font-semibold text-ink">
            {{ remaining ?? 0 }} / {{ total ?? 0 }}
          </span>
        </div>
        <div class="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-paper-elevated">
          <div
            class="h-full rounded-full bg-accent transition-all duration-500"
            :style="{ width: `${percent ?? 0}%` }"
          />
        </div>
        <div class="mt-1.5 flex items-center justify-between text-[10.5px] text-ink-3">
          <span>前往排课中心</span>
          <span class="transition-transform duration-150 group-hover:translate-x-0.5">→</span>
        </div>
      </button>
    </div>
  </aside>
</template>
