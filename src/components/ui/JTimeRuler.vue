<script setup lang="ts">
/**
 * #1-241 刻度尺拨时间（Time ruler）—— 按原版规格 1:1 实现
 * MIT License (c) Lorenzo Cabra · https://motion.sadjjk.cn/?lang=zh-Hans#1-241
 *
 * - 每分钟 2px，每 5 分钟一个刻度（普通 10px / 刻钟 17px / 整点 25px）；
 * - 离中心距离平方衰减：高度 0.55~1 倍、不透明度 0.3~1、两端 22% 渐隐；
 * - 松手落点 = 松手速度 × 21 帧后取整到 15 分钟，弹簧（pull=0.022, damping=0.26）丝滑归位。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import JNumberTicker from './JNumberTicker.vue'

const props = withDefaults(
  defineProps<{
    modelValue: string // HH:mm
    minHour?: number
    maxHour?: number
  }>(),
  {
    minHour: 7,
    maxHour: 22
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const PX_PER_MIN = 2 // 原版：每分钟 2px，5分钟=10px
const minMins = computed(() => props.minHour * 60)
const maxMins = computed(() => props.maxHour * 60)

function parseToMins(val: string): number {
  const [h, m] = (val || '09:00').split(':').map(Number)
  const raw = (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0)
  return Math.max(minMins.value, Math.min(maxMins.value, raw))
}

function minsToStr(mins: number): string {
  const c = Math.max(minMins.value, Math.min(maxMins.value, Math.round(mins)))
  return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`
}

const currentMins = ref(parseToMins(props.modelValue))
const trackRef = ref<HTMLElement | null>(null)
const dragging = ref(false)
let lastX = 0
let velocity = 0
let targetMins = currentMins.value
let rafId = 0

watch(
  () => props.modelValue,
  (val) => {
    if (dragging.value) return
    currentMins.value = parseToMins(val)
    targetMins = currentMins.value
  }
)

const displayHour = computed(() => String(Math.floor(Math.round(currentMins.value) / 60)).padStart(2, '0'))
const displayMin = computed(() => String(Math.round(currentMins.value) % 60).padStart(2, '0'))

const visibleTicks = computed(() => {
  const center = currentMins.value
  const halfSpan = 85 // 左右各约 85 分钟可见
  const start = Math.max(minMins.value, Math.floor((center - halfSpan) / 5) * 5)
  const end = Math.min(maxMins.value, Math.ceil((center + halfSpan) / 5) * 5)
  const out: Array<{ min: number; dx: number; h: number; opacity: number; label?: string }> = []
  const HALF_PX = 160

  for (let m = start; m <= end; m += 5) {
    const dx = (m - center) * PX_PER_MIN
    const ratio = Math.min(1, Math.abs(dx) / HALF_PX)
    const f = Math.max(0, 1 - ratio * ratio)
    const baseH = m % 60 === 0 ? 25 : m % 15 === 0 ? 17 : 10
    const edgeFade = ratio > 0.78 ? Math.max(0, (1 - ratio) / 0.22) : 1
    out.push({
      min: m,
      dx,
      h: baseH * (0.55 + 0.45 * f),
      opacity: (0.3 + 0.7 * f) * edgeFade,
      label: m % 60 === 0 ? `${String(m / 60).padStart(2, '0')}:00` : undefined
    })
  }
  return out
})

function runSpring() {
  if (rafId) cancelAnimationFrame(rafId)
  const tick = () => {
    // 原版弹簧：pull = 0.022, damping = 0.26
    velocity += (targetMins - currentMins.value) * 0.022 - velocity * 0.26
    currentMins.value = Math.max(minMins.value, Math.min(maxMins.value, currentMins.value + velocity))
    emit('update:modelValue', minsToStr(currentMins.value))

    if (Math.abs(targetMins - currentMins.value) < 0.08 && Math.abs(velocity) < 0.05) {
      currentMins.value = targetMins
      velocity = 0
      emit('update:modelValue', minsToStr(targetMins))
      rafId = 0
      return
    }
    rafId = requestAnimationFrame(tick)
  }
  rafId = requestAnimationFrame(tick)
}

function onPointerDown(e: PointerEvent) {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  dragging.value = true
  lastX = e.clientX
  velocity = 0
}

function onPointerMove(e: PointerEvent) {
  if (!dragging.value) return
  const dx = e.clientX - lastX
  lastX = e.clientX
  const dm = -dx / PX_PER_MIN
  velocity = velocity * 0.5 + dm * 0.5
  currentMins.value = Math.max(minMins.value, Math.min(maxMins.value, currentMins.value + dm))
  emit('update:modelValue', minsToStr(currentMins.value))
}

function onPointerUp() {
  if (!dragging.value) return
  dragging.value = false
  // 原版公式：落点 = 松手速度 × 21 帧后取整到 15 分钟，弹簧以 0.6 倍初速起步
  const clampedV = Math.max(-14, Math.min(14, velocity))
  const predicted = currentMins.value + clampedV * 21
  targetMins = Math.max(minMins.value, Math.min(maxMins.value, Math.round(predicted / 15) * 15))
  velocity = clampedV * 0.6
  runSpring()
}

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<template>
  <div class="overflow-hidden rounded-2xl border border-accent/25 bg-gradient-to-br from-accent to-accent-hover p-3 text-accent-fg shadow-sm select-none">
    <div class="mb-2 flex items-baseline justify-between px-1">
      <span class="text-[11px] font-medium opacity-80">左右拨动或甩动刻度尺</span>
      <div class="flex items-baseline gap-0.5 font-mono text-2xl font-bold tracking-tight">
        <JNumberTicker :value="displayHour" />
        <span class="opacity-75">:</span>
        <JNumberTicker :value="displayMin" />
      </div>
    </div>

    <div
      ref="trackRef"
      class="relative h-13 w-full cursor-grab overflow-hidden rounded-xl bg-black/12 active:cursor-grabbing"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <!-- 固定中线指针（深靛色 3px） -->
      <div class="pointer-events-none absolute top-1 bottom-1 left-1/2 z-10 w-[3px] -translate-x-1/2 rounded-full bg-[#231B5E] shadow-xs" />

      <!-- 衰减刻度 -->
      <div
        v-for="t in visibleTicks"
        :key="t.min"
        class="pointer-events-none absolute bottom-1.5 left-1/2 flex flex-col items-center"
        :style="{
          transform: `translateX(${t.dx}px) translateX(-50%)`,
          opacity: t.opacity
        }"
      >
        <span v-if="t.label" class="num-tabular mb-1 font-mono text-[9px] font-semibold">
          {{ t.label }}
        </span>
        <span
          class="w-[1.5px] rounded-full bg-white"
          :style="{ height: `${t.h}px` }"
        />
      </div>
    </div>
  </div>
</template>
