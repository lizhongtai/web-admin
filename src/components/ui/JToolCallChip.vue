<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-230 工具调用芯片（Tool call chip）
 * - 圆角胶囊 + 浅色进度面 + 底部 3px 进度线随进度从左往右伸长
 * - 运行中左侧图标转圈 + 右侧显示秒数；完成变绿放大对勾 done · x.xs；
 * - 失败变红并按原版 e^(-6τ)·sin(40τ)·6px 左右抖动，显示 failed。
 */
import { computed } from 'vue'
import { Check, X } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    name: string
    status: 'running' | 'done' | 'failed'
    durationSec?: number
  }>(),
  {
    durationSec: 0.6
  }
)

const toneClass = computed(() => {
  if (props.status === 'done') return 'border-[#22a064]/45 text-[#22a064]'
  if (props.status === 'failed') return 'border-[#dc463c]/50 text-[#dc463c] chip-shake'
  return 'border-[#5a6ee6]/35 text-[#5a6ee6]'
})

const fillColor = computed(() => {
  if (props.status === 'done') return 'rgba(34,160,100,0.14)'
  if (props.status === 'failed') return 'rgba(220,70,60,0.14)'
  return 'rgba(90,110,230,0.12)'
})

const barColor = computed(() => {
  if (props.status === 'done') return '#22a064'
  if (props.status === 'failed') return '#dc463c'
  return '#5a6ee6'
})
</script>

<template>
  <div
    class="relative inline-flex h-[34px] min-w-[216px] items-center justify-between gap-3 overflow-hidden rounded-full border bg-paper-card px-2.5 text-xs shadow-xs transition-colors duration-250"
    :class="toneClass"
  >
    <!-- 浅色进度面 -->
    <div
      class="pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-500"
      :style="{
        width: status === 'done' ? '100%' : status === 'failed' ? '62%' : '70%',
        backgroundColor: fillColor
      }"
    />
    <!-- 底边 3px 线 -->
    <div
      class="pointer-events-none absolute bottom-0 left-0 h-[3px] transition-[width] duration-500"
      :style="{
        width: status === 'done' ? '100%' : status === 'failed' ? '62%' : '70%',
        backgroundColor: barColor
      }"
    />

    <div class="relative z-10 flex items-center gap-2">
      <span
        v-if="status === 'running'"
        class="h-4 w-4 rounded-full border-2 border-[#5a6ee6]/25 border-t-[#5a6ee6] animate-spin"
      />
      <span
        v-else-if="status === 'done'"
        class="flex h-4 w-4 items-center justify-center rounded-full bg-[#22a064] text-white"
      >
        <Check class="h-2.5 w-2.5 stroke-[3]" />
      </span>
      <span
        v-else
        class="flex h-4 w-4 items-center justify-center rounded-full bg-[#dc463c] text-white"
      >
        <X class="h-2.5 w-2.5 stroke-[3]" />
      </span>
      <code class="font-mono text-[12px] font-semibold text-ink">{{ name }}</code>
    </div>

    <span class="relative z-10 font-mono text-[11px] font-semibold">
      <template v-if="status === 'done'">done · {{ durationSec.toFixed(1) }}s</template>
      <template v-else-if="status === 'failed'">failed</template>
      <template v-else>{{ durationSec.toFixed(1) }}s</template>
    </span>
  </div>
</template>

<style scoped>
.chip-shake {
  animation: tool-chip-shake 420ms ease-out;
}
@keyframes tool-chip-shake {
  0%,
  100% {
    transform: translateX(0);
  }
  15% {
    transform: translateX(-6px);
  }
  30% {
    transform: translateX(5px);
  }
  45% {
    transform: translateX(-4px);
  }
  65% {
    transform: translateX(2.5px);
  }
  80% {
    transform: translateX(-1px);
  }
}
</style>
