<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-153 纸飞机发送（Send plane button）
 * - 点击或外部调用 triggerFly() 时：按钮缩到 0.94 回弹；文字右移 16px 淡出；
 * - 纸飞机先向后撤 6px 蓄力，再按 t³ 加速向右上飞出按钮，被按钮圆角裁切；
 * - 按钮丝滑转绿，浮入「已发送 ✓」，稍后飞机从左下飞回恢复原样；
 * - 动画播放期间保持高亮不灰显（避免发送清空输入框后按钮变 disabled 灰态）。
 */
import { computed, onBeforeUnmount, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    label?: string
    sentLabel?: string
    disabled?: boolean
    loading?: boolean
  }>(),
  {
    label: '发送',
    sentLabel: '已发送 ✓',
    disabled: false,
    loading: false
  }
)

const emit = defineEmits<{
  click: []
}>()

const phase = ref<'idle' | 'flying' | 'sent' | 'return'>('idle')
let timers: number[] = []

const isAnimating = computed(() => phase.value !== 'idle')
const isDisabled = computed(() => isAnimating.value || props.disabled || props.loading)

function clearTimers() {
  timers.forEach((id) => window.clearTimeout(id))
  timers = []
}

function triggerFly() {
  clearTimers()
  phase.value = 'flying'
  timers.push(
    window.setTimeout(() => {
      phase.value = 'sent'
    }, 520),
    window.setTimeout(() => {
      phase.value = 'return'
    }, 1550),
    window.setTimeout(() => {
      phase.value = 'idle'
    }, 2000)
  )
}

function handleClick() {
  if (isDisabled.value) return
  triggerFly()
  emit('click')
}

onBeforeUnmount(clearTimers)
defineExpose({ triggerFly })
</script>

<template>
  <button
    type="button"
    :disabled="isDisabled"
    class="send-plane-btn relative inline-flex h-10 min-w-[104px] cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl px-4 text-xs font-extrabold text-white shadow-sm transition-all duration-300 active:scale-[0.94]"
    :class="[
      phase === 'sent' ? 'bg-sk-green shadow-sk-green/30' : 'bg-accent hover:bg-accent-hover',
      !isAnimating && (disabled || loading) ? 'cursor-not-allowed opacity-50' : isAnimating ? 'cursor-default' : ''
    ]"
    @click="handleClick"
  >
    <!-- 纸飞机 SVG（原版折纸飞机路径） -->
    <svg
      viewBox="-14 -14 28 28"
      class="h-4 w-4 shrink-0 overflow-visible"
      :class="{
        'plane-fly': phase === 'flying',
        'plane-hidden': phase === 'sent',
        'plane-return': phase === 'return'
      }"
    >
      <path d="M-10 -1 L11 -9 L4 10 L1 2 Z" fill="currentColor" />
      <path d="M1 2 L11 -9" stroke="rgba(0,0,0,0.22)" stroke-width="1.2" />
    </svg>

    <!-- 原文字 -->
    <span
      class="inline-block transition-all duration-300"
      :class="
        phase === 'flying' || phase === 'sent'
          ? 'translate-x-4 opacity-0'
          : 'translate-x-0 opacity-100'
      "
    >
      {{ loading && !isAnimating ? '处理中…' : label }}
    </span>

    <!-- 已发送 ✓ -->
    <span
      class="pointer-events-none absolute inset-0 flex items-center justify-center font-extrabold transition-all duration-300"
      :class="
        phase === 'sent'
          ? 'translate-x-0 opacity-100'
          : '-translate-x-4 opacity-0'
      "
    >
      {{ sentLabel }}
    </span>
  </button>
</template>

<style scoped>
.plane-fly {
  animation: send-plane-launch 540ms cubic-bezier(0.5, 0, 0.85, 0.25) forwards;
}

.plane-hidden {
  opacity: 0;
  transform: translate(120px, -32px) rotate(-25deg);
}

.plane-return {
  animation: send-plane-back 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes send-plane-launch {
  0% {
    transform: translate(0, 0) rotate(0deg);
    opacity: 1;
  }
  26% {
    transform: translate(-6px, 2px) rotate(-10deg);
    opacity: 1;
  }
  100% {
    transform: translate(140px, -36px) rotate(-25deg);
    opacity: 0;
  }
}

@keyframes send-plane-back {
  0% {
    transform: translate(-36px, 20px) rotate(20deg);
    opacity: 0;
  }
  100% {
    transform: translate(0, 0) rotate(0deg);
    opacity: 1;
  }
}
</style>
