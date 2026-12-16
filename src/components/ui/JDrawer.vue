<script setup lang="ts">
import { ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import { cn } from '@/lib/utils'
import { useOverlayStack } from '@/composables/useOverlayStack'

const props = withDefaults(
  defineProps<{
    open: boolean
    title?: string
    subtitle?: string
    width?: string
    class?: string
  }>(),
  {
    title: '',
    subtitle: '',
    width: 'max-w-xl'
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  close: []
}>()

const backdropPressed = ref(false)
const scrolled = ref(false)

watch(
  () => props.open,
  (val) => {
    if (!val) scrolled.value = false
  }
)

function close() {
  backdropPressed.value = false
  emit('update:open', false)
  emit('close')
}

const { zIndex } = useOverlayStack(() => props.open, close)

function onBackdropPointerDown(e: PointerEvent) {
  backdropPressed.value = e.target === e.currentTarget
}

function onBackdropClick(e: MouseEvent) {
  if (backdropPressed.value && e.target === e.currentTarget) {
    close()
  }
  backdropPressed.value = false
}

function onBodyScroll(e: Event) {
  const el = e.target as HTMLElement
  scrolled.value = el.scrollTop > 6
}
</script>

<template>
  <Teleport to="body">
    <Transition name="fade-backdrop">
      <div
        v-if="open"
        :style="{ zIndex }"
        class="fixed inset-0 flex justify-end bg-[#181410]/34 backdrop-blur-[6px] sm:p-3.5"
        @pointerdown="onBackdropPointerDown"
        @click="onBackdropClick"
      >
        <Transition name="drawer-right" appear>
          <aside
            role="dialog"
            aria-modal="true"
            :aria-label="title || undefined"
            :class="
              cn(
                'relative flex h-full w-full flex-col overflow-hidden border border-line-weak bg-card dark:border-white/12 shadow-[0_32px_80px_-14px_rgba(24,18,12,0.32),0_0_0_1px_rgba(25,24,22,0.06)] sm:rounded-[28px]',
                width,
                props.class
              )
            "
          >
            <!-- 顶部柔光环境晕染 -->
            <div
              class="pointer-events-none absolute -top-20 right-8 h-44 w-64 rounded-full opacity-55 blur-3xl"
              style="background: radial-gradient(circle, rgba(214, 152, 92, 0.24) 0%, rgba(199, 69, 42, 0.08) 55%, transparent 100%)"
            />
            <!-- 极细顶部光学高光线 -->
            <div class="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/80 to-transparent dark:via-white/15" />

            <!-- 顶栏：随滚动产生微弱景深阴影 -->
            <header
              class="relative z-10 flex items-start justify-between gap-4 px-6 pb-4 pt-6 transition-shadow duration-200 sm:px-7"
              :class="scrolled ? 'border-b border-line-weak/90 bg-card/95 shadow-[0_6px_20px_-8px_rgba(25,24,22,0.12)] backdrop-blur-md' : 'border-b border-line-hair/70 bg-transparent'"
            >
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2.5">
                  <span class="h-2 w-2 shrink-0 rounded-full bg-accent shadow-[0_0_0_4px_rgba(199,69,42,0.12)]" />
                  <h3 v-if="title" class="truncate font-serif text-[19px] font-extrabold tracking-tight text-ink">
                    {{ title }}
                  </h3>
                </div>
                <p v-if="subtitle" class="mt-1.5 pl-4 text-xs leading-relaxed text-ink-3">
                  {{ subtitle }}
                </p>
              </div>

              <div class="flex shrink-0 items-center gap-2">
                <kbd class="hidden rounded-lg border border-line-weak/80 bg-paper/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-3 sm:inline-block">
                  ESC
                </kbd>
                <button
                  type="button"
                  class="group flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-line-weak/80 bg-paper/60 text-ink-2 transition-all duration-200 hover:border-accent/35 hover:bg-accent-soft hover:text-accent active:scale-95"
                  aria-label="关闭抽屉"
                  @click="close"
                >
                  <X class="h-4 w-4 transition-transform duration-200 group-hover:rotate-90" />
                </button>
              </div>
            </header>

            <!-- 内容区：自带呼吸感阶梯入场动效（预留滚动条槽位，展开折叠绝不导致画面向左收缩） -->
            <div
              class="relative flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-card via-card to-paper/35 px-6 py-6 sm:px-7"
              style="scrollbar-gutter: stable"
              @scroll.passive="onBodyScroll"
            >
              <div class="sheet-stagger">
                <slot />
              </div>
            </div>

            <!-- 底部液态毛玻璃操作坞 -->
            <footer
              v-if="$slots.footer"
              class="relative z-10 flex items-center justify-end gap-2.5 border-t border-line-hair/85 bg-card/95 px-6 py-4 backdrop-blur-md sm:px-7"
            >
              <slot name="footer" />
            </footer>
          </aside>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
