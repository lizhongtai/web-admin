<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #2-075 小票打印（Receipt printing）
 * - 深色出纸口 (#1f2937 / 内描边 #374151) + 顶部 11px 渐变出纸嘴 (#4b5563 → #1f2937)
 * - 白色热敏小票 (#f9fafb) 从顶部出纸嘴缓缓送出：先二次缓出送出主体，再正弦微补送 5px 停稳
 * - 露出抬头、明细行、虚线 (#9ca3af) 下方的合计结果
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Printer } from 'lucide-vue-next'

export interface ReceiptLine {
  label: string
  value: string
}

const props = withDefaults(
  defineProps<{
    title?: string
    lines: ReceiptLine[]
    totalLabel?: string
    totalValue?: string
  }>(),
  {
    title: 'GLT · 教务回执单',
    totalLabel: '状态',
    totalValue: '已核销'
  }
)

const offsetY = ref(-148)
let rafId = 0

function qOut(t: number) {
  const c = Math.max(0, Math.min(1, t))
  return 1 - (1 - c) * (1 - c)
}

function sIO(t: number) {
  const c = Math.max(0, Math.min(1, t))
  return -(Math.cos(Math.PI * c) - 1) / 2
}

function replay() {
  if (rafId) cancelAnimationFrame(rafId)
  offsetY.value = -148
  const start = performance.now()
  const tick = (now: number) => {
    const u = (now - start) / 1000
    const p1 = qOut((u - 0.08) / 1.1)
    const p2 = sIO((u - 1.18) / 0.45)
    offsetY.value = -148 + 143 * p1 + 5 * p2
    if (u < 1.7) {
      rafId = requestAnimationFrame(tick)
    } else {
      offsetY.value = 0
      rafId = 0
    }
  }
  rafId = requestAnimationFrame(tick)
}

onMounted(replay)
watch(() => [props.title, props.lines, props.totalValue], replay, { deep: true })
onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<template>
  <div class="relative overflow-hidden rounded-xl border-2 border-[#374151] bg-[#1f2937] px-4 pb-4 pt-3 shadow-lg select-none">
    <!-- 顶部 11px 渐变出纸嘴 -->
    <div
      class="pointer-events-none absolute inset-x-0 top-0 z-20 h-[11px]"
      style="background: linear-gradient(180deg, #4b5563 0%, #1f2937 100%)"
    />

    <button
      type="button"
      class="absolute right-2.5 top-3.5 z-30 inline-flex items-center gap-1 rounded-full bg-slate-800/85 px-2 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:text-white"
      @click="replay"
    >
      <Printer class="h-3 w-3" />
      重打小票
    </button>

    <!-- 热敏小票纸张 -->
    <div class="overflow-hidden pt-2">
      <div
        class="mx-auto max-w-[300px] rounded-b-sm bg-[#f9fafb] px-4 py-3.5 font-mono text-[#111827] shadow-[0_6px_14px_rgba(0,0,0,0.3)]"
        :style="{ transform: `translateY(${offsetY.toFixed(1)}px)` }"
      >
        <div class="text-sm font-extrabold tracking-tight">{{ title }}</div>
        <div class="mt-2.5 space-y-1.5 text-xs">
          <div v-for="(row, i) in lines" :key="i" class="flex items-center justify-between gap-2">
            <span class="text-slate-600">{{ row.label }}</span>
            <span class="font-semibold">{{ row.value }}</span>
          </div>
        </div>
        <div class="my-2.5 border-t border-dashed border-[#9ca3af]" />
        <div class="flex items-center justify-between text-xs font-extrabold">
          <span>{{ totalLabel }}</span>
          <span class="text-[#16a34a]">{{ totalValue }}</span>
        </div>
      </div>
    </div>
  </div>
</template>
