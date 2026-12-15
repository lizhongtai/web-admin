<script setup lang="ts">
/**
 * #1-155 滑动确认（Slide to confirm）—— 按原版规格 1:1 实现（拖拽防丢帧加固版）
 * Motion Prompt #1-155 · MIT License (c) 2026 Hannah · https://kittenjam-motion-library.vercel.app/
 * 动画演示: https://motion.sadjjk.cn/?lang=zh-Hans#1-155
 *
 * 原版运动规格 1:1 还原：
 * - 胶囊滑轨 300 × 56 px，把手半径 23 px（直径 46 px，内边距 5 px）；
 * - 提示文字上每 1.6 秒有一道流光由左扫到右，拖动超过 50% 行程时提示文字线性淡出；
 * - 未拖到阈值中途松开：把手按衰减余弦弹簧在 0.6 秒内弹回起点
 *   d(t) = startD * exp(-7 * t) * |cos(t * 9)| * (1 - t / 0.6)；
 * - 拖动超过阈值松开或滑至右端即触发确认：
 *   0.3 秒内（inOut3 三次缓入缓出）轨道填满变绿（emerald/mint）、把手箭头切换为对勾 ✓、显示「已确认 ✓」并立即派发 confirm。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    hint?: string
    doneText?: string
    disabled?: boolean
  }>(),
  {
    hint: '向右滑动以退出登录',
    doneText: '已确认 ✓',
    disabled: false
  }
)

const emit = defineEmits<{
  confirm: []
  confirming: []
}>()

// 原版 #1-155 几何与运动常量
const SLD_W_DEFAULT = 300
const SLD_H = 56
const SLD_R = 23
const SLD_PAD = 5
const SLD_PASS = 0.78
const SLD_AUTO_PASS = 0.94
const SLD_SNAP_DUR = 0.6
const SLD_DONE_DUR = 0.28

const trackRef = ref<HTMLElement | null>(null)
const trackWidth = ref(SLD_W_DEFAULT)
const dragOffset = ref(0) // 当前把手偏移 d ∈ [0, maxD]
const doneProgress = ref(0) // 确认完成进度 done ∈ [0, 1]
const isDragging = ref(false)
const isConfirmed = ref(false)

let activePointerId: number | null = null
let dragStartX = 0
let dragStartOffset = 0
let rafId = 0

const maxD = computed(() => Math.max(40, trackWidth.value - SLD_PAD * 2 - SLD_R * 2))

function clamp(v: number, lo = 0, hi = 1): number {
  return Math.max(lo, Math.min(hi, v))
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function inOut3(t: number): number {
  const x = clamp(t)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

const fillWidthPx = computed(() => {
  const kx = SLD_PAD + SLD_R + dragOffset.value
  const rawW = kx + SLD_R + SLD_PAD
  return mix(rawW, trackWidth.value, doneProgress.value)
})

const fillOpacity = computed(() => mix(0.25, 1, doneProgress.value))

const fillColor = computed(() => {
  const t = doneProgress.value
  const r = Math.round(mix(184, 16, t))
  const g = Math.round(mix(67, 185, t))
  const b = Math.round(mix(39, 129, t))
  return `rgb(${r}, ${g}, ${b})`
})

const hintOpacity = computed(() => {
  return clamp(1 - dragOffset.value / (0.5 * maxD.value)) * (1 - doneProgress.value)
})

const knobLeftPx = computed(() => SLD_PAD + dragOffset.value)

function cancelAnim() {
  if (rafId) {
    window.cancelAnimationFrame(rafId)
    rafId = 0
  }
}

function detachWindowDrag() {
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
  window.removeEventListener('pointercancel', onWindowPointerUp)
}

function measureTrack() {
  if (trackRef.value) {
    const w = trackRef.value.getBoundingClientRect().width
    if (w > 0) trackWidth.value = w
  }
}

function runSnapBack(startD: number) {
  cancelAnim()
  const t0 = performance.now()
  const step = (now: number) => {
    const t = (now - t0) / 1000
    if (t >= SLD_SNAP_DUR) {
      dragOffset.value = 0
      rafId = 0
      return
    }
    dragOffset.value =
      startD * Math.exp(-7 * t) * Math.abs(Math.cos(t * 9)) * (1 - t / SLD_SNAP_DUR)
    rafId = window.requestAnimationFrame(step)
  }
  rafId = window.requestAnimationFrame(step)
}

function triggerConfirm() {
  if (isConfirmed.value) return
  isConfirmed.value = true
  isDragging.value = false
  activePointerId = null
  detachWindowDrag()
  emit('confirming')
  cancelAnim()
  const startD = dragOffset.value
  const targetD = maxD.value
  const t0 = performance.now()

  const step = (now: number) => {
    const t = (now - t0) / 1000
    const p = inOut3(t / SLD_DONE_DUR)
    dragOffset.value = mix(startD, targetD, p)
    doneProgress.value = p
    if (t < SLD_DONE_DUR) {
      rafId = window.requestAnimationFrame(step)
    } else {
      dragOffset.value = targetD
      doneProgress.value = 1
      rafId = 0
      emit('confirm')
    }
  }
  rafId = window.requestAnimationFrame(step)
}

function onWindowPointerMove(e: PointerEvent) {
  if (!isDragging.value || activePointerId !== e.pointerId || isConfirmed.value) return
  const dx = e.clientX - dragStartX
  const next = clamp(dragStartOffset + dx, 0, maxD.value)
  dragOffset.value = next
  if (next >= maxD.value * SLD_AUTO_PASS) {
    triggerConfirm()
  }
}

function onWindowPointerUp(e: PointerEvent) {
  if (!isDragging.value || activePointerId !== e.pointerId) return
  isDragging.value = false
  activePointerId = null
  detachWindowDrag()
  if (isConfirmed.value) return
  if (dragOffset.value >= maxD.value * SLD_PASS) {
    triggerConfirm()
  } else {
    runSnapBack(dragOffset.value)
  }
}

function onPointerDown(e: PointerEvent) {
  if (props.disabled || isConfirmed.value) return
  if (e.button !== 0 && e.pointerType === 'mouse') return
  e.preventDefault()
  measureTrack()
  cancelAnim()
  isDragging.value = true
  activePointerId = e.pointerId
  dragStartX = e.clientX
  dragStartOffset = dragOffset.value
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
  window.addEventListener('pointercancel', onWindowPointerUp)
}

function onKeyDown(e: KeyboardEvent) {
  if (props.disabled || isConfirmed.value) return
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    triggerConfirm()
  }
}

onMounted(() => {
  measureTrack()
  window.addEventListener('resize', measureTrack)
})

onBeforeUnmount(() => {
  cancelAnim()
  detachWindowDrag()
  window.removeEventListener('resize', measureTrack)
})
</script>

<template>
  <div class="flex flex-col items-center">
    <div
      ref="trackRef"
      role="slider"
      tabindex="0"
      :aria-label="hint"
      :aria-valuemin="0"
      :aria-valuemax="100"
      :aria-valuenow="Math.round((dragOffset / maxD) * 100)"
      class="sld-track relative w-full max-w-[300px] touch-none select-none overflow-hidden rounded-full border border-line-strong/80 bg-paper-elevated shadow-[inset_0_1px_3px_rgba(24,23,21,0.08)]"
      :style="{ height: `${SLD_H}px` }"
      :class="disabled ? 'pointer-events-none opacity-60' : 'cursor-grab active:cursor-grabbing'"
      @pointerdown="onPointerDown"
      @keydown="onKeyDown"
      @click.stop
    >
      <!-- 进度填充层（平滑填满并转为薄荷绿） -->
      <div
        class="pointer-events-none absolute top-0 left-0 h-full rounded-full"
        :style="{
          width: `${fillWidthPx}px`,
          backgroundColor: fillColor,
          opacity: fillOpacity
        }"
      />

      <!-- 流光提示文字（每 1.6s 由左向右扫光，拖动超过 50% 淡出） -->
      <div
        v-if="hintOpacity > 0.01"
        class="pointer-events-none absolute inset-0 flex items-center justify-center pl-10 text-[13.5px] font-bold tracking-wide"
        :style="{ opacity: hintOpacity }"
      >
        <span class="sld-shimmer-text">{{ hint }}</span>
      </div>

      <!-- 确认完成文字（done 0 -> 1 淡入） -->
      <div
        v-if="doneProgress > 0.01"
        class="pointer-events-none absolute inset-0 flex items-center justify-center pr-10 text-[14.5px] font-extrabold tracking-wide text-white"
        :style="{ opacity: doneProgress }"
      >
        {{ doneText }}
      </div>

      <!-- 圆形把手（半径 23px，直径 46px，阴影 0 2px 8px） -->
      <div
        class="pointer-events-none absolute top-[5px] flex items-center justify-center rounded-full bg-white shadow-[0_2px_8px_rgba(24,23,21,0.18)]"
        :style="{
          width: `${SLD_R * 2}px`,
          height: `${SLD_R * 2}px`,
          transform: `translate3d(${knobLeftPx}px, 0, 0)`
        }"
      >
        <!-- 原版 2.2px 圆角描边：未完成为右箭头，done >= 0.5 切换为薄荷绿对勾 -->
        <svg
          width="20"
          height="20"
          viewBox="-10 -10 20 20"
          fill="none"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="transition-colors duration-150"
          :stroke="doneProgress < 0.5 ? '#181715' : '#10b981'"
        >
          <template v-if="doneProgress < 0.5">
            <line x1="-7" y1="0" x2="7" y2="0" />
            <polyline points="2,-5 7,0 2,5" />
          </template>
          <template v-else>
            <polyline points="-7,0 -2,5 7,-5" />
          </template>
        </svg>
      </div>
    </div>

    <div class="mt-2.5 text-[11px] tracking-wide text-ink-3">
      拖动滑块至右端即可退出，中途松开自动回弹
    </div>
  </div>
</template>

<style scoped>
.sld-shimmer-text {
  background: linear-gradient(
    90deg,
    var(--ink-3) 0%,
    var(--ink-3) 34%,
    var(--ink) 50%,
    var(--ink-3) 66%,
    var(--ink-3) 100%
  );
  background-size: 240% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: sld-shine 1.6s linear infinite;
}

@keyframes sld-shine {
  0% {
    background-position: 120% 0;
  }
  100% {
    background-position: -120% 0;
  }
}
</style>
