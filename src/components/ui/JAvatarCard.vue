<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import JAvatar, { type JAvatarSize, type JAvatarTone } from '@/components/ui/JAvatar.vue'
import JBadge from '@/components/ui/JBadge.vue'

export interface AvatarCardMeta {
  label: string
  value?: string | number | null
}

export interface AvatarCardStat {
  label: string
  value: string | number
}

const props = withDefaults(
  defineProps<{
    name?: string | null
    avatarUrl?: string | null
    size?: JAvatarSize
    tone?: JAvatarTone
    fallback?: string
    subtitle?: string | null
    badge?: string | null
    badgeTone?: 'neutral' | 'accent' | 'red' | 'green' | 'blue' | 'yellow' | 'dashed'
    stats?: AvatarCardStat[]
    meta?: AvatarCardMeta[]
    tags?: string[]
    footerTitle?: string | null
    footerSub?: string | null
    ring?: boolean
    class?: string
  }>(),
  {
    name: '',
    avatarUrl: null,
    size: 'sm',
    tone: 'male',
    fallback: '?',
    subtitle: '',
    badge: '',
    badgeTone: 'neutral',
    stats: () => [],
    meta: () => [],
    tags: () => [],
    footerTitle: '',
    footerSub: '',
    ring: false
  }
)

const open = ref(false)
const imgFailed = ref(false)
const pos = ref({ x: 0, y: 0, arrowOffset: 0, placement: 'top' as 'top' | 'bottom' })
let closeTimer: number | null = null

watch(
  () => props.avatarUrl,
  () => {
    imgFailed.value = false
  }
)

const imgSizeClass: Record<JAvatarSize, string> = {
  sm: 'h-7 w-7 rounded-full',
  md: 'h-8 w-8 rounded-full',
  lg: 'h-12 w-12 rounded-2xl'
}

const bannerClass = computed(() => {
  if (props.tone === 'female') {
    return 'from-rose-500/20 via-pink-400/10 to-transparent dark:from-rose-500/28 dark:via-pink-500/12'
  }
  if (props.tone === 'male' || props.tone === 'sky') {
    return 'from-sky-500/20 via-cyan-400/10 to-transparent dark:from-sky-500/28 dark:via-cyan-500/12'
  }
  if (props.tone === 'warm') {
    return 'from-amber-500/22 via-orange-400/10 to-transparent dark:from-amber-500/28 dark:via-orange-500/12'
  }
  if (props.tone === 'accent') {
    return 'from-accent/22 via-amber-500/10 to-transparent'
  }
  return 'from-ink-3/14 via-ink-3/6 to-transparent'
})

const accentDotClass = computed(() => {
  if (props.tone === 'female') return 'bg-rose-500'
  if (props.tone === 'male' || props.tone === 'sky') return 'bg-sky-500'
  if (props.tone === 'warm') return 'bg-amber-500'
  if (props.tone === 'accent') return 'bg-accent'
  return 'bg-ink-3'
})

const visibleMeta = computed(() =>
  props.meta.filter(
    (m) => m.value !== undefined && m.value !== null && String(m.value).trim() !== ''
  )
)

const visibleTags = computed(() =>
  props.tags.filter((t) => Boolean(String(t ?? '').trim())).slice(0, 6)
)

function clearTimer() {
  if (closeTimer !== null) {
    window.clearTimeout(closeTimer)
    closeTimer = null
  }
}

function showCard(e: MouseEvent) {
  clearTimer()
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  const cardWidth = 296
  const centerX = rect.left + rect.width / 2
  const clampedX = Math.max(
    cardWidth / 2 + 12,
    Math.min(window.innerWidth - cardWidth / 2 - 12, centerX)
  )
  const arrowOffset = Math.max(-110, Math.min(110, centerX - clampedX))
  const showBelow = rect.top < 250
  pos.value = {
    x: clampedX,
    y: showBelow ? rect.bottom + 12 : rect.top - 12,
    arrowOffset,
    placement: showBelow ? 'bottom' : 'top'
  }
  open.value = true
}

function scheduleClose() {
  clearTimer()
  closeTimer = window.setTimeout(() => {
    open.value = false
    closeTimer = null
  }, 130)
}

function closeImmediate() {
  clearTimer()
  open.value = false
}

watch(open, (val) => {
  if (val) {
    window.addEventListener('scroll', closeImmediate, true)
    window.addEventListener('resize', closeImmediate)
  } else {
    window.removeEventListener('scroll', closeImmediate, true)
    window.removeEventListener('resize', closeImmediate)
  }
})

onBeforeUnmount(() => {
  clearTimer()
  window.removeEventListener('scroll', closeImmediate, true)
  window.removeEventListener('resize', closeImmediate)
})
</script>

<template>
  <span
    class="relative inline-flex shrink-0 cursor-pointer rounded-full transition-all duration-200 ease-out hover:z-20 hover:scale-[1.34] hover:ring-2 hover:ring-accent hover:shadow-md"
    :class="[ring ? 'ring-2 ring-card' : '', props.class]"
    @mouseenter="showCard"
    @mouseleave="scheduleClose"
  >
    <img
      v-if="avatarUrl && !imgFailed"
      :src="avatarUrl"
      :alt="name || fallback"
      class="object-cover"
      :class="imgSizeClass[size]"
      @error="imgFailed = true"
    />
    <JAvatar
      v-else
      :name="name"
      :size="size"
      :tone="tone"
      :fallback="fallback"
    />

    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0 scale-95"
        enter-to-class="opacity-100 scale-100"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="opacity-100 scale-100"
        leave-to-class="opacity-0 scale-95"
      >
        <div
          v-if="open"
          class="fixed z-[130] w-[296px] rounded-[20px] border border-line-weak bg-card text-left shadow-[0_18px_42px_-12px_rgba(32,26,18,0.24)]"
          :style="{
            left: `${pos.x}px`,
            top: `${pos.y}px`,
            transform: pos.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)'
          }"
          @mouseenter="clearTimer"
          @mouseleave="scheduleClose"
          @click.stop
        >
          <!-- 指向小箭头 -->
          <span
            class="pointer-events-none absolute h-2.5 w-2.5 rotate-45 border-line-weak bg-card"
            :class="pos.placement === 'top' ? '-bottom-[6px] border-r border-b' : '-top-[6px] border-t border-l'"
            :style="{ left: `calc(50% + ${pos.arrowOffset}px - 5px)` }"
          />

          <div class="overflow-hidden rounded-[20px]">
            <!-- 顶部色阶氛围横幅 -->
            <div class="relative h-14 overflow-hidden bg-gradient-to-br" :class="bannerClass">
              <div class="pointer-events-none absolute -top-6 -right-6 h-24 w-24 rounded-full border border-current opacity-[0.08]" />
              <div class="pointer-events-none absolute top-2 right-5 h-9 w-9 rounded-full border border-current opacity-[0.07]" />
            </div>

            <!-- 跨缝悬浮头像 + 身份主栏 -->
            <div class="px-4 pb-3.5">
              <div class="-mt-7 flex items-end justify-between gap-3">
                <div class="relative shrink-0 rounded-2xl bg-card p-0.5 shadow-md ring-2 ring-card">
                  <img
                    v-if="avatarUrl && !imgFailed"
                    :src="avatarUrl"
                    :alt="name || fallback"
                    class="h-13 w-13 rounded-[14px] object-cover"
                    @error="imgFailed = true"
                  />
                  <JAvatar
                    v-else
                    :name="name"
                    size="lg"
                    :tone="tone"
                    :fallback="fallback"
                    class="!h-13 !w-13 !rounded-[14px] !text-lg"
                  />
                </div>
                <div v-if="badge" class="pb-1">
                  <JBadge :tone="badgeTone" dot>
                    {{ badge }}
                  </JBadge>
                </div>
              </div>

              <div class="mt-2.5">
                <div class="flex items-center gap-2">
                  <span class="truncate font-serif text-[17px] font-extrabold tracking-tight text-ink">
                    {{ name || '未命名' }}
                  </span>
                </div>
                <div v-if="subtitle" class="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-ink-3">
                  <span class="h-1.5 w-1.5 shrink-0 rounded-full" :class="accentDotClass" />
                  <span class="num-tabular truncate">{{ subtitle }}</span>
                </div>
              </div>

              <!-- 关键数值小瓷砖（2 列 / 3 列自适应） -->
              <div
                v-if="stats.length"
                class="mt-3 grid gap-2"
                :class="stats.length === 3 ? 'grid-cols-3' : stats.length === 1 ? 'grid-cols-1' : 'grid-cols-2'"
              >
                <div
                  v-for="(st, idx) in stats.slice(0, 3)"
                  :key="idx"
                  class="rounded-xl border border-line-hair bg-paper-elevated/75 px-2.5 py-2"
                >
                  <div class="text-[10px] font-medium text-ink-3">{{ st.label }}</div>
                  <div class="num-tabular mt-0.5 truncate text-xs font-extrabold text-ink">
                    {{ st.value }}
                  </div>
                </div>
              </div>

              <!-- 精致分割线信息行 -->
              <div
                v-if="visibleMeta.length"
                class="mt-3 divide-y divide-line-hair rounded-xl border border-line-hair bg-paper/45 px-3"
              >
                <div
                  v-for="(item, idx) in visibleMeta"
                  :key="idx"
                  class="flex items-center justify-between gap-3 py-1.5 text-xs"
                >
                  <span class="shrink-0 text-ink-3">{{ item.label }}</span>
                  <span class="num-tabular truncate font-semibold text-ink">
                    {{ item.value }}
                  </span>
                </div>
              </div>

              <!-- 关联标签胶囊（课程 / 学员 / 角色等） -->
              <div v-if="visibleTags.length" class="mt-2.5 flex flex-wrap gap-1.5">
                <span
                  v-for="(tag, idx) in visibleTags"
                  :key="idx"
                  class="inline-flex max-w-[128px] truncate rounded-full border border-line-weak bg-card-warm px-2 py-0.5 text-[10.5px] font-semibold text-ink-2"
                >
                  {{ tag }}
                </span>
              </div>
            </div>

            <!-- 底部柔光页脚 -->
            <div
              v-if="footerTitle || footerSub"
              class="border-t border-line-hair bg-paper-elevated/75 px-4 py-2.5 text-[11px] text-ink-3"
            >
              <div v-if="footerTitle" class="truncate font-semibold text-ink-2">{{ footerTitle }}</div>
              <div v-if="footerSub" class="num-tabular mt-0.5 truncate text-ink-3">{{ footerSub }}</div>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </span>
</template>
