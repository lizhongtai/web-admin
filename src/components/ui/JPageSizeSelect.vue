<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Check, ChevronDown } from 'lucide-vue-next'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    modelValue: number
    options?: number[]
    disabled?: boolean
    class?: string
  }>(),
  {
    options: () => [10, 20, 30, 50, 100, 200],
    disabled: false
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: number]
  change: [value: number]
}>()

const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const menuRef = ref<HTMLElement | null>(null)
const menuStyle = ref<Record<string, string>>({})

function updatePosition() {
  const el = rootRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const viewportH = window.innerHeight
  const viewportW = window.innerWidth
  const width = Math.max(rect.width, 112)
  const estH = Math.min(260, props.options.length * 34 + 12)
  const spaceBelow = viewportH - rect.bottom - 8
  // 分页栏通常在底部，空间不足时自动向上弹出
  const openUpward = spaceBelow < estH && rect.top > spaceBelow
  const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportW - width - 8))

  menuStyle.value = openUpward
    ? {
        position: 'fixed',
        left: `${left}px`,
        bottom: `${viewportH - rect.top + 6}px`,
        width: `${width}px`,
        zIndex: '9999'
      }
    : {
        position: 'fixed',
        left: `${left}px`,
        top: `${rect.bottom + 6}px`,
        width: `${width}px`,
        zIndex: '9999'
      }
}

async function toggle() {
  if (props.disabled) return
  open.value = !open.value
  if (open.value) {
    await nextTick()
    updatePosition()
  }
}

function selectSize(size: number) {
  open.value = false
  if (size === props.modelValue) return
  emit('update:modelValue', size)
  emit('change', size)
}

function onDocMouseDown(e: MouseEvent) {
  const target = e.target as Node
  if (rootRef.value?.contains(target) || menuRef.value?.contains(target)) return
  open.value = false
}

function onKeydown(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') {
    e.stopPropagation()
    open.value = false
  }
}

function onWindowReposition() {
  if (open.value) updatePosition()
}

watch(open, (val) => {
  if (val) {
    window.addEventListener('resize', onWindowReposition)
    window.addEventListener('scroll', onWindowReposition, true)
    window.addEventListener('keydown', onKeydown, true)
  } else {
    window.removeEventListener('resize', onWindowReposition)
    window.removeEventListener('scroll', onWindowReposition, true)
    window.removeEventListener('keydown', onKeydown, true)
  }
})

onMounted(() => document.addEventListener('mousedown', onDocMouseDown))
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocMouseDown)
  window.removeEventListener('resize', onWindowReposition)
  window.removeEventListener('scroll', onWindowReposition, true)
  window.removeEventListener('keydown', onKeydown, true)
})
</script>

<template>
  <div ref="rootRef" :class="cn('relative inline-flex', props.class)">
    <button
      type="button"
      :disabled="disabled"
      :aria-expanded="open"
      aria-haspopup="listbox"
      class="num-tabular inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-line-weak bg-card px-2.5 text-xs font-medium text-ink shadow-2xs transition-all hover:border-line-strong hover:bg-paper/70 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-55"
      :class="open && 'border-accent/70 ring-2 ring-accent/15'"
      @click="toggle"
    >
      <span>{{ modelValue }} 条 / 页</span>
      <ChevronDown
        class="h-3.5 w-3.5 text-ink-3 transition-transform duration-150"
        :class="open && 'rotate-180 text-accent'"
      />
    </button>

    <Teleport to="body">
      <Transition name="dialog-pop">
        <div
          v-if="open"
          ref="menuRef"
          role="listbox"
          :style="menuStyle"
          class="overflow-hidden rounded-xl border border-line-weak bg-card p-1 shadow-xl"
        >
          <button
            v-for="size in options"
            :key="size"
            type="button"
            role="option"
            :aria-selected="size === modelValue"
            class="num-tabular flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-paper"
            :class="size === modelValue ? 'bg-accent-soft font-semibold text-accent' : 'text-ink'"
            @click="selectSize(size)"
          >
            <span>{{ size }} 条 / 页</span>
            <Check v-if="size === modelValue" class="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
