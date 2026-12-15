<script setup lang="ts">
/**
 * #1-143 撕票根（Tear-off ticket stub）—— 按原版 Motion Prompt #1-143 规格实现
 * MIT License (c) 2026 sadjjk · https://motion.sadjjk.cn/?lang=zh-Hans#1-143
 *
 * - 左侧主票面 + 中间半圆咬口打孔线 + 右侧可下拉撕开的票根；
 * - 向下拖动票根时沿打孔线张开（最大 0.3 rad），撕断后票根旋转抛物线坠落，主票面回弹并盖上朱砂印章。
 */
import { ref } from 'vue'
import JStamp from './JStamp.vue'

const props = withDefaults(
  defineProps<{
    title: string
    subtitle: string
    timeLabel: string
    stubLabel?: string
    stamped?: boolean
    stampText?: string
  }>(),
  {
    stubLabel: '撕票',
    stamped: false,
    stampText: '已检票'
  }
)

const emit = defineEmits<{
  tear: []
  click: []
}>()

const dragY = ref(0)
const tearing = ref(false)
const torn = ref(props.stamped)
const falling = ref(false)
let startY = 0

function onStubDown(e: PointerEvent) {
  if (torn.value) return
  e.stopPropagation()
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  tearing.value = true
  startY = e.clientY
}

function onStubMove(e: PointerEvent) {
  if (!tearing.value) return
  const dy = Math.max(0, Math.min(72, e.clientY - startY))
  dragY.value = dy
  if (dy >= 52) {
    tearing.value = false
    falling.value = true
    torn.value = true
    emit('tear')
    window.setTimeout(() => {
      falling.value = false
    }, 680)
  }
}

function onStubUp() {
  if (!tearing.value) return
  tearing.value = false
  if (dragY.value > 12 && dragY.value < 52) {
    // 轻点/半拉松手弹回
    dragY.value = 0
  } else if (dragY.value <= 12) {
    // 轻点票根直接撕开
    dragY.value = 56
    falling.value = true
    torn.value = true
    emit('tear')
    window.setTimeout(() => {
      falling.value = false
    }, 680)
  }
}
</script>

<template>
  <div class="relative flex items-stretch select-none">
    <!-- 左侧主票面 -->
    <div
      class="group relative flex flex-1 cursor-pointer items-center justify-between gap-3 rounded-l-xl border border-r-0 border-line-weak bg-card px-4 py-3 shadow-xs transition-all duration-250 hover:border-accent/45 hover:bg-card-warm"
      :class="torn && 'rounded-r-xl border-r'"
      @click="emit('click')"
    >
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <span class="num-tabular text-xs font-bold text-accent">{{ timeLabel }}</span>
          <span class="truncate text-sm font-bold text-ink group-hover:text-accent">{{ title }}</span>
        </div>
        <div class="mt-0.5 truncate text-xs text-ink-2">{{ subtitle }}</div>
      </div>

      <JStamp v-if="torn || stamped" :text="stampText" tone="red" />
    </div>

    <!-- 中间打孔虚线 + 上下半圆缺口 -->
    <div v-if="!torn || falling" class="relative w-0">
      <div class="pointer-events-none absolute -top-1.5 -left-1.5 z-10 h-3 w-3 rounded-full border-b border-line-weak bg-paper" />
      <div class="pointer-events-none absolute top-2 bottom-2 left-0 border-l border-dashed border-line-strong" />
      <div class="pointer-events-none absolute -bottom-1.5 -left-1.5 z-10 h-3 w-3 rounded-full border-t border-line-weak bg-paper" />
    </div>

    <!-- 右侧可下拉撕开的票根 -->
    <div
      v-if="!torn || falling"
      class="flex w-16 shrink-0 cursor-grab flex-col items-center justify-center rounded-r-xl border border-l-0 border-line-weak bg-card-warm px-2 text-center shadow-xs transition-transform active:cursor-grabbing"
      :class="falling ? 'duration-650 ease-in pointer-events-none opacity-0' : tearing ? 'duration-0' : 'duration-300'"
      :style="
        falling
          ? { transform: 'translate(26px, 95px) rotate(32deg)' }
          : {
              transformOrigin: 'top left',
              transform: `translateY(${dragY * 0.45}px) rotate(${(dragY / 52) * 17}deg)`
            }
      "
      title="向下拉或点击撕下票根"
      @pointerdown="onStubDown"
      @pointermove="onStubMove"
      @pointerup="onStubUp"
      @pointercancel="onStubUp"
    >
      <span class="font-serif text-[11px] font-bold text-accent">{{ stubLabel }}</span>
      <span class="mt-0.5 text-[9px] text-ink-3">↓ 下拉</span>
    </div>
  </div>
</template>
