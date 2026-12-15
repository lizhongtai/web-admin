<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    code: string
    badge: string
    title: string
    description: string
    tone?: 'accent' | 'amber' | 'red' | 'blue'
  }>(),
  {
    tone: 'accent'
  }
)

const tiltX = ref(0)
const tiltY = ref(0)

function onMouseMove(e: MouseEvent) {
  const cx = window.innerWidth / 2
  const cy = window.innerHeight / 2
  const dx = (e.clientX - cx) / Math.max(cx, 1)
  const dy = (e.clientY - cy) / Math.max(cy, 1)
  tiltX.value = Number((-dy * 4.5).toFixed(2))
  tiltY.value = Number((dx * 5.5).toFixed(2))
}

function onMouseLeave() {
  tiltX.value = 0
  tiltY.value = 0
}

onMounted(() => {
  window.addEventListener('mousemove', onMouseMove, { passive: true })
  window.addEventListener('mouseleave', onMouseLeave)
})

onBeforeUnmount(() => {
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mouseleave', onMouseLeave)
})

const cardStyle = computed(() => ({
  transform: `perspective(1100px) rotateX(${tiltX.value}deg) rotateY(${tiltY.value}deg)`
}))

const toneClasses = computed(() => {
  switch (props.tone) {
    case 'amber':
      return {
        pill: 'border-amber-400/40 bg-amber-500/12 text-amber-700 dark:text-amber-300',
        dot: 'bg-amber-500',
        orbA: 'bg-amber-400/20',
        orbB: 'bg-orange-400/16'
      }
    case 'red':
      return {
        pill: 'border-rose-400/40 bg-rose-500/12 text-rose-700 dark:text-rose-300',
        dot: 'bg-rose-500',
        orbA: 'bg-rose-400/20',
        orbB: 'bg-red-400/16'
      }
    case 'blue':
      return {
        pill: 'border-sky-400/40 bg-sky-500/12 text-sky-700 dark:text-sky-300',
        dot: 'bg-sky-500',
        orbA: 'bg-sky-400/20',
        orbB: 'bg-indigo-400/16'
      }
    default:
      return {
        pill: 'border-accent/35 bg-accent/10 text-accent',
        dot: 'bg-accent',
        orbA: 'bg-accent/18',
        orbB: 'bg-sk-yellow/20'
      }
  }
})
</script>

<template>
  <div class="error-stage journal-paper-bg relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4 py-10">
    <!-- 动态背景漂浮光晕 + 细微点阵呼吸 -->
    <div class="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        :class="toneClasses.orbA"
        class="err-orb-1 absolute -left-24 -top-24 h-80 w-80 rounded-full blur-3xl"
      />
      <div
        :class="toneClasses.orbB"
        class="err-orb-2 absolute -bottom-24 -right-24 h-96 w-96 rounded-full blur-3xl"
      />
      <div class="err-grid-drift absolute inset-0 opacity-35" />
    </div>

    <!-- 主舞台卡片（支持鼠标 3D 视差微倾） -->
    <div
      :style="cardStyle"
      class="relative z-10 w-full max-w-2xl rounded-[30px] border border-line bg-card/92 p-7 shadow-[0_28px_80px_rgba(32,24,14,0.14)] backdrop-blur-md transition-transform duration-200 ease-out sm:p-10"
    >
      <!-- 顶部手账色带 -->
      <div class="pointer-events-none absolute inset-x-10 top-0 h-1 rounded-b-full bg-gradient-to-r from-accent via-sk-yellow-bright to-sk-green opacity-85" />

      <!-- 状态微胶囊 -->
      <div class="flex items-center justify-between gap-3">
        <span
          :class="toneClasses.pill"
          class="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold tracking-wide"
        >
          <span :class="toneClasses.dot" class="h-2 w-2 animate-ping rounded-full opacity-75" />
          <span :class="toneClasses.dot" class="-ml-4 h-2 w-2 rounded-full" />
          {{ badge }}
        </span>
        <span class="font-mono text-xs font-semibold tracking-widest text-ink-3">
          HTTP {{ code }}
        </span>
      </div>

      <!-- 动态 SVG 艺术插画区 -->
      <div class="my-6 flex items-center justify-center">
        <slot name="illustration" />
      </div>

      <!-- 标题与说明 -->
      <div class="mx-auto max-w-lg text-center">
        <h1 class="font-serif text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
          {{ title }}
        </h1>
        <p class="mt-2.5 text-sm leading-relaxed text-ink-2">
          {{ description }}
        </p>
      </div>

      <!-- 附加诊断 / 快捷入口 -->
      <div v-if="$slots.extra" class="mt-5">
        <slot name="extra" />
      </div>

      <!-- 操作按钮组 -->
      <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
        <slot name="actions" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.err-grid-drift {
  background-image: radial-gradient(circle, rgba(140, 120, 95, 0.22) 1px, transparent 1px);
  background-size: 28px 28px;
  animation: errGridDrift 22s linear infinite;
}

.err-orb-1 {
  animation: errOrbFloatA 12s ease-in-out infinite;
}

.err-orb-2 {
  animation: errOrbFloatB 15s ease-in-out infinite;
}

@keyframes errGridDrift {
  0% {
    transform: translate3d(0, 0, 0);
  }
  100% {
    transform: translate3d(28px, 28px, 0);
  }
}

@keyframes errOrbFloatA {
  0%, 100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(32px, 24px, 0) scale(1.08);
  }
}

@keyframes errOrbFloatB {
  0%, 100% {
    transform: translate3d(0, 0, 0) scale(1);
  }
  50% {
    transform: translate3d(-36px, -22px, 0) scale(1.1);
  }
}
</style>
