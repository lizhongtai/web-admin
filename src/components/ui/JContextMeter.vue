<script setup lang="ts">
/**
 * #1-234 上下文用量条（Context meter）—— 1:1 还原 Motion Prompt #1-234
 * MIT License (c) 2026 Lorenzo Cabra · https://motion.sadjjk.cn/?lang=zh-Hans#1-234
 *
 * - 深松绿色 #0F3B37 仪表卡片，圆角 20px，分色堆叠长条（高 40px，段间隔 3px）；
 * - 悬停某一段时，其余段在 220ms 内淡到 0.22，上方大数字滚筒实时滚动到该段数值；
 * - 移出后数字丝滑滚回总用量。
 */
import { computed, ref } from 'vue'
import JNumberTicker from './JNumberTicker.vue'

export interface MeterSegment {
  key: string
  label: string
  value: number
  color: string
}

const props = defineProps<{
  title?: string
  segments: MeterSegment[]
  unit?: string
}>()

const hoveredKey = ref<string | null>(null)

const total = computed(() => props.segments.reduce((s, x) => s + Math.max(0, x.value), 0))
const activeSeg = computed(() => props.segments.find((s) => s.key === hoveredKey.value) ?? null)
const shownValue = computed(() => (activeSeg.value ? activeSeg.value.value : total.value))
const shownLabel = computed(() => (activeSeg.value ? activeSeg.value.label : '总 Token 消耗'))
</script>

<template>
  <div class="rounded-[20px] border border-white/10 bg-[#0F3B37] p-5 text-white shadow-md">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <div class="text-xs font-semibold text-[#9FF0D2]">{{ title || 'Token 结构分布' }}</div>
        <div class="mt-1 flex items-baseline gap-2">
          <JNumberTicker :value="shownValue" class="font-mono text-3xl font-bold text-white" />
          <span class="text-xs font-semibold text-white/65">{{ unit || 'tok' }} · {{ shownLabel }}</span>
        </div>
      </div>
      <span class="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#9FF0D2]">
        悬停色段查看明细
      </span>
    </div>

    <!-- 原版 40px 高、3px 间隔分色堆叠长条 -->
    <div
      class="mt-4 flex h-[40px] w-full items-stretch gap-[3px] rounded-xl bg-white/8 p-1"
      @mouseleave="hoveredKey = null"
    >
      <div
        v-for="seg in segments"
        :key="seg.key"
        class="h-full min-w-[6px] cursor-pointer rounded-[5px] transition-all duration-220"
        :style="{
          flexGrow: Math.max(1, seg.value),
          backgroundColor: seg.color,
          opacity: hoveredKey && hoveredKey !== seg.key ? 0.22 : 1,
          transform: hoveredKey === seg.key ? 'scaleY(1.06)' : 'scaleY(1)'
        }"
        @mouseenter="hoveredKey = seg.key"
      />
    </div>

    <!-- 图例纸片 -->
    <div class="mt-3.5 flex flex-wrap gap-2">
      <button
        v-for="seg in segments"
        :key="`chip-${seg.key}`"
        type="button"
        class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-semibold transition-all duration-200"
        :class="hoveredKey === seg.key ? 'bg-white/18 text-white' : 'bg-white/6 text-white/75 hover:bg-white/12'"
        @mouseenter="hoveredKey = seg.key"
        @mouseleave="hoveredKey = null"
      >
        <span class="h-2.5 w-2.5 rounded-sm" :style="{ backgroundColor: seg.color }" />
        <span>{{ seg.label }}</span>
        <span class="num-tabular opacity-80">{{ seg.value }}</span>
      </button>
    </div>
  </div>
</template>
