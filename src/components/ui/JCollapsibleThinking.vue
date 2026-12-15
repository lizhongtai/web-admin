<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-176 思考过程折叠（Collapsible thinking）
 * - 思考中：标题显示「正在思考 · x.xs」实时计时 + 左侧四角星外圈旋转弧 + 推理步骤逐条浮入带紫色微光扫过
 * - 结束后：标题交叉切换为「已思考 x.x 秒」+ 右侧小箭头，步骤可一键向上折叠/展开
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { ChevronDown, Sparkles } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    thinking: boolean
    steps?: string[]
  }>(),
  {
    steps: () => [
      '解析当前教务意图与上下文权限',
      '检索排课、学员与近期教学档案',
      '校验时间冲突并组织可执行方案'
    ]
  }
)

const elapsed = ref(0)
const collapsed = ref(false)
let timer = 0
let startMs = 0

function startClock() {
  window.clearInterval(timer)
  startMs = performance.now()
  elapsed.value = 0
  collapsed.value = false
  timer = window.setInterval(() => {
    elapsed.value = (performance.now() - startMs) / 1000
  }, 100)
}

watch(
  () => props.thinking,
  (val) => {
    if (val) {
      startClock()
    } else {
      window.clearInterval(timer)
      if (elapsed.value > 0) collapsed.value = true
    }
  },
  { immediate: true }
)

onBeforeUnmount(() => window.clearInterval(timer))
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-[#6a57f2]/20 bg-paper-card/90 shadow-xs transition-all duration-300">
    <button
      type="button"
      class="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left"
      @click="collapsed = !collapsed"
    >
      <div class="flex items-center gap-2">
        <span class="relative flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-[#8a76ff] to-[#2f8fe0] text-white">
          <Sparkles class="h-3 w-3" />
          <span
            v-if="thinking"
            class="pointer-events-none absolute -inset-1 rounded-full border-2 border-transparent border-t-[#6a57f2] animate-spin"
          />
        </span>
        <span class="text-xs font-bold text-ink">
          <template v-if="thinking">
            正在思考
            <span class="mx-1 text-ink-3">·</span>
            <span class="num-tabular font-mono text-[#6a57f2]">{{ elapsed.toFixed(1) }}s</span>
          </template>
          <template v-else>
            已思考 {{ Math.max(0.4, elapsed).toFixed(1) }} 秒
          </template>
        </span>
      </div>
      <span class="flex h-5 w-5 items-center justify-center rounded-md bg-[#6a57f2]/10 text-ink-2">
        <ChevronDown
          class="h-3.5 w-3.5 transition-transform duration-300"
          :class="collapsed ? '-rotate-90' : 'rotate-0'"
        />
      </span>
    </button>

    <div
      class="grid transition-[grid-template-rows,opacity] duration-350"
      :class="collapsed ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'"
    >
      <div class="overflow-hidden">
        <div class="relative space-y-1.5 border-t border-line-hair px-3.5 py-2.5 pl-6">
          <span class="pointer-events-none absolute bottom-3 left-3.5 top-3 w-px bg-[#6a57f2]/20" />
          <div
            v-for="(s, idx) in steps"
            :key="idx"
            class="relative flex items-center gap-2 text-[11px] text-ink-2"
          >
            <span
              class="absolute -left-3 h-1.5 w-1.5 rounded-full"
              :class="thinking && idx === steps.length - 1 ? 'bg-[#6a57f2] ring-4 ring-[#6a57f2]/20' : 'bg-[#b4aec4]'"
            />
            <span :class="thinking ? 'thinking-shimmer' : ''">{{ s }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.thinking-shimmer {
  background: linear-gradient(90deg, var(--ink-2) 0%, #7c66ff 50%, var(--ink-2) 100%);
  background-size: 220% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: think-sweep 1.4s linear infinite;
}

@keyframes think-sweep {
  0% {
    background-position: 120% 0;
  }
  100% {
    background-position: -120% 0;
  }
}
</style>
