<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-154 星星评分（Star rating）
 * - 5 颗五角星（外半径 17px、内半径 7.5px）
 * - 悬停前 N 颗 0.15s 浅金 45% 预览 + 下方评价词
 * - 点击第 N 颗：第 1..N 颗每隔 0.08s 依次填成金色 #F5B301，各自在 0.3s 内按 1 + 0.35*sin(πt) 弹到 1.35 再回落
 */
import { computed, onBeforeUnmount, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: number
    labels?: string[]
    size?: number
  }>(),
  {
    labels: () => ['很差', '较差', '一般', '很好', '超赞！'],
    size: 34
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: number]
  change: [value: number]
}>()

const hovered = ref(0)
const scales = ref<number[]>([1, 1, 1, 1, 1])
const animValue = ref(props.modelValue)
let rafId = 0
let clickStart = 0
let targetPick = props.modelValue

const STAR_PATH = (() => {
  const ro = 17
  const ri = 7.5
  const pts: string[] = []
  for (let j = 0; j < 10; j++) {
    const r = j % 2 ? ri : ro
    const a = -Math.PI / 2 + (j * Math.PI) / 5
    pts.push(`${(20 + Math.cos(a) * r).toFixed(2)},${(20 + Math.sin(a) * r).toFixed(2)}`)
  }
  return `M ${pts.join(' L ')} Z`
})()

const activeLabel = computed(() => {
  if (hovered.value > 0) return props.labels[hovered.value - 1] ?? ''
  if (props.modelValue > 0) return props.labels[props.modelValue - 1] ?? ''
  return '点击星星评分'
})

function tick(now: number) {
  const u = (now - clickStart) / 1000
  let running = false
  const nextScales = [1, 1, 1, 1, 1]
  let filledCount = 0

  for (let i = 0; i < 5; i++) {
    const t0 = i * 0.08
    if (i < targetPick && u >= t0) {
      filledCount = i + 1
      const p = Math.min(1, Math.max(0, (u - t0) / 0.3))
      nextScales[i] = 1 + 0.35 * Math.sin(Math.PI * p)
      if (p < 1) running = true
    } else if (i < targetPick) {
      running = true
    }
  }

  animValue.value = filledCount
  scales.value = nextScales
  if (running) {
    rafId = requestAnimationFrame(tick)
  } else {
    rafId = 0
    scales.value = [1, 1, 1, 1, 1]
    animValue.value = targetPick
  }
}

function handlePick(star: number) {
  emit('update:modelValue', star)
  emit('change', star)
  targetPick = star
  clickStart = performance.now()
  if (rafId) cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(tick)
}

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<template>
  <div class="inline-flex flex-col items-center gap-1 select-none" @mouseleave="hovered = 0">
    <div class="flex items-center gap-1.5">
      <button
        v-for="i in 5"
        :key="i"
        type="button"
        class="relative flex items-center justify-center rounded-full p-0.5 focus:outline-none"
        :style="{ width: `${size}px`, height: `${size}px` }"
        :aria-label="`${i} 星：${labels[i - 1]}`"
        @mouseenter="hovered = i"
        @click="handlePick(i)"
      >
        <svg
          viewBox="0 0 40 40"
          class="h-full w-full overflow-visible"
          :style="{ transform: `scale(${scales[i - 1]})`, transformOrigin: 'center' }"
        >
          <!-- 底色 -->
          <path
            :d="STAR_PATH"
            :fill="i <= (rafId ? animValue : modelValue) ? '#F5B301' : 'var(--bg-paper-elevated)'"
            :stroke="i <= (rafId ? animValue : modelValue) ? '#E0A100' : 'var(--border-ink)'"
            stroke-width="1.6"
            stroke-linejoin="round"
            class="transition-colors duration-150"
          />
          <!-- 悬停浅色预览层（0.15s 过渡，45% 透明度） -->
          <path
            :d="STAR_PATH"
            fill="#F5B301"
            class="transition-opacity duration-150 pointer-events-none"
            :style="{
              opacity: i > (rafId ? animValue : modelValue) && i <= hovered ? 0.45 : 0
            }"
          />
        </svg>
      </button>
    </div>
    <span
      class="text-[11px] font-bold transition-all duration-200"
      :class="modelValue > 0 ? 'text-ink' : 'text-ink-3'"
    >
      {{ activeLabel }}
    </span>
  </div>
</template>
