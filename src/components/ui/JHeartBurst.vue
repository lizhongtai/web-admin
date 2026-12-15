<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-150 点赞爱心迸发（Heart burst like）
 * - 点击后 0.7s 节拍 (1 → 0.72 → 1.24 → 0.94 → 1)，渐变红 #FF4D6D→#FF8A5B 由中心填满
 * - 粉色圆环延迟 0.1s 扩到 1 倍变细消失；7 对彩色小点按 51.4° 间隔向外迸发
 * - 点赞计数向上/向下滚动切换
 */
import { computed, onBeforeUnmount, ref } from 'vue'
import JNumberTicker from './JNumberTicker.vue'

let heartUid = 1
const gradId = `j-heart-grad-${heartUid++}`

const props = withDefaults(
  defineProps<{
    modelValue?: boolean
    count?: number
    label?: string
  }>(),
  {
    modelValue: false,
    count: 0,
    label: '表扬'
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  change: [value: boolean]
}>()

const burstKey = ref(0)
const bursting = ref(false)
let timer = 0

const DOTS: Array<[string, string, number]> = [
  ['#FF4D6D', '#FFB26B', 0],
  ['#8B6CFF', '#FF7A93', 51.4],
  ['#FFB547', '#22C3A6', 102.8],
  ['#FF4D6D', '#8B6CFF', 154.2],
  ['#22C3A6', '#FFB547', 205.6],
  ['#FF7A93', '#5B8CFF', 257],
  ['#FFB547', '#FF4D6D', 308.4]
]

const displayCount = computed(() => props.count + (props.modelValue ? 1 : 0))

function toggle() {
  const next = !props.modelValue
  emit('update:modelValue', next)
  emit('change', next)
  if (next) {
    burstKey.value += 1
    bursting.value = true
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      bursting.value = false
    }, 750)
  }
}

onBeforeUnmount(() => window.clearTimeout(timer))
</script>

<template>
  <button
    type="button"
    class="relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-all active:scale-90 select-none"
    :class="
      modelValue
        ? 'border-[#FF4D6D]/40 bg-[#FF4D6D]/10 text-[#FF4D6D]'
        : 'border-line-weak bg-paper-card text-ink-2 hover:border-[#FF4D6D]/35 hover:text-[#FF4D6D]'
    "
    @click="toggle"
  >
    <span class="relative flex h-4 w-4 items-center justify-center">
      <!-- 粉色扩散圆环 -->
      <span
        v-if="bursting"
        :key="`ring-${burstKey}`"
        class="heart-ring pointer-events-none absolute inset-0 rounded-full border-2 border-[#FF7A93]"
      />
      <!-- 7 对彩色迸发小点 -->
      <template v-if="bursting">
        <span
          v-for="([c1, c2, deg], idx) in DOTS"
          :key="`${burstKey}-${idx}`"
          class="pointer-events-none absolute left-1/2 top-1/2"
          :style="{ transform: `rotate(${deg}deg)` }"
        >
          <span class="heart-dot-1 block h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full" :style="{ backgroundColor: c1 }" />
          <span class="heart-dot-2 block h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full" :style="{ backgroundColor: c2 }" />
        </span>
      </template>

      <!-- 渐变红爱心 -->
      <svg
        viewBox="-26 -24 52 50"
        class="h-4 w-4 overflow-visible"
        :class="bursting ? 'heart-beat' : ''"
      >
        <defs>
          <linearGradient :id="gradId" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#FF4D6D" />
            <stop offset="100%" stop-color="#FF8A5B" />
          </linearGradient>
        </defs>
        <path
          d="M 0 21.8 C -28.7 3.4 -24.1 -21.8 0 -9.6 C 24.1 -21.8 28.7 3.4 0 21.8 Z"
          :fill="modelValue ? `url(#${gradId})` : 'none'"
          :stroke="modelValue ? 'none' : 'currentColor'"
          stroke-width="3.2"
          stroke-linejoin="round"
        />
      </svg>
    </span>

    <span>{{ label }}</span>
    <JNumberTicker v-if="displayCount > 0" :value="displayCount" class="font-mono text-[11px]" />
  </button>
</template>

<style scoped>
.heart-beat {
  animation: j-heart-beat 700ms ease-out forwards;
}
@keyframes j-heart-beat {
  0% {
    transform: scale(1);
  }
  18% {
    transform: scale(0.72);
  }
  48% {
    transform: scale(1.24);
  }
  70% {
    transform: scale(0.94);
  }
  100% {
    transform: scale(1);
  }
}

.heart-ring {
  animation: j-heart-ring 600ms 100ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@keyframes j-heart-ring {
  0% {
    transform: scale(0.3);
    opacity: 1;
    border-width: 4px;
  }
  100% {
    transform: scale(2.4);
    opacity: 0;
    border-width: 0.5px;
  }
}

.heart-dot-1 {
  animation: j-dot-fly-1 600ms 120ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
.heart-dot-2 {
  animation: j-dot-fly-2 600ms 150ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@keyframes j-dot-fly-1 {
  0% {
    transform: translate(-50%, -50%) translateY(-8px) scale(1);
    opacity: 1;
  }
  100% {
    transform: translate(-50%, -50%) translateY(-24px) scale(0);
    opacity: 0;
  }
}
@keyframes j-dot-fly-2 {
  0% {
    transform: translate(-50%, -50%) rotate(16deg) translateY(-6px) scale(1);
    opacity: 1;
  }
  100% {
    transform: translate(-50%, -50%) rotate(16deg) translateY(-19px) scale(0);
    opacity: 0;
  }
}
</style>
