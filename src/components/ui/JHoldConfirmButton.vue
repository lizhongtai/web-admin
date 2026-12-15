<script setup lang="ts">
/**
 * #1-106 长按确认（Hold to confirm）—— 1:1 还原 Motion Prompt #1-106
 * MIT License (c) 2026 Emil Kowalski · https://motion.sadjjk.cn/?lang=zh-Hans#1-106
 *
 * - 必须按满 1.2 秒进度条从左到右匀速填满才执行；
 * - 进度条扫过处文字自动反色为纯白；
 * - 中途松手以 0.35s easeOut(3次方) 退回并提示「未按满，已取消」。
 */
import { onBeforeUnmount, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    label?: string
    doneLabel?: string
    durationMs?: number
    disabled?: boolean
  }>(),
  {
    label: '按住确认删除',
    doneLabel: '已确认',
    durationMs: 1200,
    disabled: false
  }
)

const emit = defineEmits<{
  confirm: []
}>()

const prog = ref(0)
const holding = ref(false)
const done = ref(false)
const cancelledHint = ref(false)
let rafId = 0
let startTs = 0
let releaseStartProg = 0
let releaseTs = 0

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

function tickHold(now: number) {
  if (!holding.value) return
  const p = Math.min(1, (now - startTs) / props.durationMs)
  prog.value = p
  if (p >= 1) {
    holding.value = false
    done.value = true
    rafId = 0
    emit('confirm')
    return
  }
  rafId = requestAnimationFrame(tickHold)
}

function tickRetreat(now: number) {
  const t = Math.min(1, (now - releaseTs) / 350)
  const easeOut3 = 1 - Math.pow(1 - t, 3)
  prog.value = releaseStartProg * (1 - easeOut3)
  if (t < 1) {
    rafId = requestAnimationFrame(tickRetreat)
  } else {
    prog.value = 0
    rafId = 0
  }
}

function onPointerDown(e: PointerEvent) {
  if (done.value || props.disabled) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  stopLoop()
  holding.value = true
  cancelledHint.value = false
  startTs = performance.now() - prog.value * props.durationMs
  rafId = requestAnimationFrame(tickHold)
}

function onPointerUp() {
  if (!holding.value) return
  holding.value = false
  stopLoop()
  if (prog.value > 0.05 && prog.value < 1) {
    cancelledHint.value = true
    releaseStartProg = prog.value
    releaseTs = performance.now()
    rafId = requestAnimationFrame(tickRetreat)
  } else {
    prog.value = 0
  }
}

onBeforeUnmount(stopLoop)
</script>

<template>
  <div class="inline-flex flex-col items-end gap-1">
    <button
      type="button"
      class="relative h-9.5 min-w-[148px] cursor-pointer overflow-hidden rounded-full border border-sk-red/40 bg-sk-red-face px-5 text-xs font-bold text-sk-red transition-transform duration-100 select-none"
      :class="holding && 'scale-[0.97]'"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <!-- 底层文字 -->
      <span class="relative z-[1]">{{ done ? doneLabel : label }}</span>

      <!-- 原版 clip-path 反色填满层 -->
      <span
        class="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center bg-sk-red text-white"
        :style="{ clipPath: `inset(0 ${(1 - prog) * 100}% 0 0)` }"
      >
        {{ done ? doneLabel : label }}
      </span>
    </button>
    <span class="text-[10px] font-medium" :class="cancelledHint ? 'text-sk-red' : 'text-ink-3'">
      {{ done ? '已执行' : cancelledHint ? '未按满，已取消' : '按住 1.2 秒防误触' }}
    </span>
  </div>
</template>
