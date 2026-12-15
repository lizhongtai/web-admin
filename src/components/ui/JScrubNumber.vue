<script setup lang="ts">
/**
 * #1-225 拖动调数（Scrub field）：
 * 按住数值框左右拖动即可丝滑调分；超过上下限继续拉时带橡皮筋回弹感，也支持直接点击键入
 */
import { ref } from 'vue'
import { MoveHorizontal } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    modelValue: string | number
    min?: number
    max?: number
    step?: number
    suffix?: string
  }>(),
  {
    min: 0,
    max: 100,
    step: 1,
    suffix: '分'
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const stretchPx = ref(0)
const scrubbing = ref(false)
let startX = 0
let startVal = 0

function onPointerDown(e: PointerEvent) {
  if ((e.target as HTMLElement).tagName === 'INPUT') return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  scrubbing.value = true
  startX = e.clientX
  startVal = Number(props.modelValue) || 0
}

function onPointerMove(e: PointerEvent) {
  if (!scrubbing.value) return
  const dx = e.clientX - startX
  const raw = startVal + Math.round(dx / 4) * props.step
  if (raw < props.min) {
    stretchPx.value = Math.max(-10, (raw - props.min) * 0.35)
    emit('update:modelValue', String(props.min))
  } else if (raw > props.max) {
    stretchPx.value = Math.min(10, (raw - props.max) * 0.35)
    emit('update:modelValue', String(props.max))
  } else {
    stretchPx.value = 0
    emit('update:modelValue', String(raw))
  }
}

function onPointerUp() {
  scrubbing.value = false
  stretchPx.value = 0
}
</script>

<template>
  <div
    class="flex h-9.5 cursor-ew-resize items-center gap-1.5 rounded-xl border border-line bg-card px-2.5 transition-all duration-200 hover:border-accent"
    :class="scrubbing && 'border-accent ring-2 ring-accent/20 shadow-xs'"
    :style="{ transform: `translateX(${stretchPx}px)` }"
    title="按住左右拖动快速调分，或点击数字直接输入"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerUp"
  >
    <MoveHorizontal class="h-3.5 w-3.5 shrink-0 text-accent/70" />
    <input
      :value="modelValue"
      type="number"
      :min="min"
      :max="max"
      class="num-tabular w-full min-w-0 bg-transparent text-center text-sm font-bold text-ink outline-none"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
    <span v-if="suffix" class="shrink-0 text-[11px] text-ink-3">{{ suffix }}</span>
  </div>
</template>
