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
    tape?: boolean
    class?: string
  }>(),
  {
    title: '',
    subtitle: '',
    width: 'max-w-lg',
    tape: false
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
        class="fixed inset-0 flex items-center justify-center bg-[#181410]/38 p-4 backdrop-blur-[6px]"
        @pointerdown="onBackdropPointerDown"
        @click="onBackdropClick"
      >
        <Transition name="dialog-pop" appear>
          <div
            role="dialog"
            aria-modal="true"
            :aria-label="title || undefined"
            :class="
              cn(
                'relative flex max-h-[88vh] w-full flex-col overflow-hidden rounded-[26px] border border-line-weak bg-card dark:border-white/12 shadow-[0_32px_72px_-16px_rgba(24,18,12,0.34),0_0_0_1px_rgba(25,24,22,0.06)]',
                width,
                props.class
              )
            "
          >
            <!-- 柔和暖光顶部晕染 -->
            <div
              class="pointer-events-none absolute -top-16 left-1/2 h-32 w-72 -translate-x-1/2 rounded-full opacity-55 blur-3xl"
              style="background: radial-gradient(circle, rgba(214, 152, 92, 0.25) 0%, rgba(199, 69, 42, 0.08) 60%, transparent 100%)"
            />
            <div class="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-white/80 to-transparent dark:via-white/15" />

            <!-- 顶栏 -->
            <header
              class="relative z-10 flex items-start justify-between gap-4 px-6 pb-4 pt-5 transition-shadow duration-200"
              :class="scrolled ? 'border-b border-line-weak/90 bg-card/95 shadow-[0_6px_18px_-8px_rgba(25,24,22,0.12)]' : 'border-b border-line-hair/65'"
            >
              <div class="min-w-0 flex-1">
                <h3 v-if="title" class="font-serif text-[17px] font-extrabold tracking-tight text-ink">
                  {{ title }}
                </h3>
                <p v-if="subtitle" class="mt-1 text-xs leading-relaxed text-ink-3">
                  {{ subtitle }}
                </p>
              </div>
              <button
                type="button"
                class="group flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line-weak/80 bg-paper/60 text-ink-2 transition-all duration-200 hover:border-accent/35 hover:bg-accent-soft hover:text-accent active:scale-95"
                aria-label="关闭弹窗"
                @click="close"
              >
                <X class="h-4 w-4 transition-transform duration-200 group-hover:rotate-90" />
              </button>
            </header>

            <!-- 正文区 -->
            <div
              class="relative flex-1 overflow-y-auto bg-gradient-to-b from-card to-paper/30 px-6 py-5"
              @scroll.passive="onBodyScroll"
            >
              <div class="sheet-stagger">
                <slot />
              </div>
            </div>

            <!-- 底部栏 -->
            <footer
              v-if="$slots.footer"
              class="relative z-10 flex items-center justify-end gap-2.5 border-t border-line-hair/80 bg-card/95 px-6 py-4 backdrop-blur-md"
            >
              <slot name="footer" />
            </footer>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
