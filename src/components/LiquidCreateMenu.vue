<script setup lang="ts">
/**
 * #1-248 胶囊融开菜单（Liquid create menu）—— 保留原版无过冲过阻尼弹簧（stiffness=420, damping=30, mass=0.5）
 * MIT License (c) 2026 Lorenzo Cabra · https://motion.sadjjk.cn/?lang=zh-Hans#1-248
 *
 * 静奢高定视觉重塑：
 * - 去除高饱和彩色方块与廉价红渐变，改用「哑光曜石黑 + 香槟金极细高光 + 单色暗金磨砂图标槽」；
 * - 完整保留原版弹簧物理曲线与 22ms 交错上浮入场。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus, CalendarDays, Megaphone, ClipboardList, Sparkles, ArrowUpRight } from 'lucide-vue-next'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const userStore = useUserStore()
const open = ref(false)
const pressed = ref(false)
const rootRef = ref<HTMLElement | null>(null)

// 原版无过冲弹簧（stiffness 420 / damping 30 / mass 0.5）
const p = ref(0)
let vel = 0
let rafId = 0
let lastTs = 0

function runSpring() {
  if (rafId) return
  lastTs = performance.now()
  const tick = (now: number) => {
    const dt = Math.min(0.033, (now - lastTs) / 1000)
    lastTs = now
    const target = open.value ? 1 : 0
    const acc = (420 * (target - p.value) - 30 * vel) / 0.5
    vel += acc * dt
    p.value += vel * dt
    if (Math.abs(target - p.value) < 0.001 && Math.abs(vel) < 0.002) {
      p.value = target
      vel = 0
      rafId = 0
      return
    }
    rafId = requestAnimationFrame(tick)
  }
  rafId = requestAnimationFrame(tick)
}

function toggle() {
  open.value = !open.value
  runSpring()
}

function close() {
  if (!open.value) return
  open.value = false
  runSpring()
}

const allItems = [
  { label: '新建排课', sub: '月历排期', path: '/schedules', menuCode: 'schedules', icon: CalendarDays },
  { label: '发布公告', sub: '家校通知', path: '/notices', menuCode: 'notices', icon: Megaphone },
  { label: '布置作业', sub: '课后任务', path: '/homework', menuCode: 'homework', icon: ClipboardList },
  { label: '问 AI 助手', sub: '智能代办', path: '/ai-chat', menuCode: 'ai.chat', icon: Sparkles }
]

const items = computed(() =>
  allItems.filter((it) => userStore.isAdmin || userStore.menuCodes.includes(it.menuCode))
)

const boxStyle = computed(() => {
  const g = p.value
  const expandedH = Math.max(58, 16 + items.value.length * 42)
  const w = 82 + (224 - 82) * g
  const h = 34 + (expandedH - 34) * g
  const r = 17 + (20 - 17) * g
  const sc = pressed.value ? 0.95 : 1
  return {
    width: `${w}px`,
    height: `${h}px`,
    borderRadius: `${r}px`,
    transform: `scale(${sc})`
  }
})

function go(path: string) {
  close()
  router.push(path)
}

function onDocClick(e: MouseEvent) {
  if (!rootRef.value?.contains(e.target as Node)) close()
}

onMounted(() => document.addEventListener('mousedown', onDocClick))
onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  document.removeEventListener('mousedown', onDocClick)
})
</script>

<template>
  <div v-if="items.length" ref="rootRef" class="relative hidden h-[34px] w-[82px] sm:block">
    <div
      class="lux-create-shell absolute top-0 right-0 z-50 overflow-hidden select-none"
      :style="boxStyle"
      @pointerdown="pressed = true"
      @pointerup="pressed = false"
      @pointerleave="pressed = false"
      @click="!open && toggle()"
    >
      <!-- 收起态：哑光曜石黑胶囊 + 香槟金微标 -->
      <div
        class="absolute inset-0 flex cursor-pointer items-center justify-center gap-1.5 text-[12px] font-medium tracking-wide text-[#f6f2ea] transition-opacity duration-150"
        :style="{ opacity: p < 0.25 ? 1 - p * 4 : 0, pointerEvents: open ? 'none' : 'auto' }"
      >
        <Plus class="h-3.5 w-3.5 text-[#dfc38d]" :stroke-width="2.4" />
        <span>新建</span>
      </div>

      <!-- 展开态：单色暗金磨砂高定菜单 -->
      <div
        class="flex flex-col gap-0.5 p-2"
        :style="{ pointerEvents: open ? 'auto' : 'none' }"
        @click.stop
      >
        <button
          v-for="(item, idx) in items"
          :key="item.label"
          type="button"
          class="group flex h-[40px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 text-left transition-all duration-200 hover:bg-white/[0.08]"
          :style="{
            opacity: open ? 1 : 0,
            transform: open ? 'translateY(0)' : 'translateY(6px)',
            transitionDelay: open ? `${30 + idx * 22}ms` : '0ms'
          }"
          @click="go(item.path)"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <span
              class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.06] text-[#dfc38d] transition-colors group-hover:border-[#dfc38d]/40 group-hover:bg-[#dfc38d]/15"
            >
              <component :is="item.icon" class="h-3.5 w-3.5" />
            </span>
            <div class="min-w-0">
              <div class="truncate text-[12.5px] font-medium text-[#f6f2ea]">{{ item.label }}</div>
              <div class="truncate text-[10px] text-[#9b9387]">{{ item.sub }}</div>
            </div>
          </div>
          <ArrowUpRight class="h-3.5 w-3.5 shrink-0 text-[#7d766c] transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#dfc38d]" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lux-create-shell {
  background: linear-gradient(155deg, #23211d 0%, #161513 100%);
  border: 1px solid rgba(201, 169, 110, 0.28);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 6px 18px -6px rgba(20, 18, 15, 0.42);
}
</style>
