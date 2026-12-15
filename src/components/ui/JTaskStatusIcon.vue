<script setup lang="ts">
/**
 * #1-165 任务状态图标（Task status icon）—— 按原版规格实现
 * MIT License (c) 2026 sadjjk · https://motion.sadjjk.cn/?lang=zh-Hans#1-165
 *
 * - pending: 12 段虚线待机环
 * - running: 旋转进度弧（1.25 圈/秒）
 * - done: 圆盘填绿放大回弹 + 一笔画勾
 * - failed: 圆盘填红画叉 + 左右抖动
 */
defineProps<{
  status: 'pending' | 'running' | 'done' | 'failed'
}>()
</script>

<template>
  <span
    class="relative inline-flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full border shadow-xs transition-all duration-300"
    :class="[
      status === 'pending' && 'border-line bg-paper-elevated text-ink-3',
      status === 'running' && 'border-accent/40 bg-accent-soft text-accent',
      status === 'done' && 'scale-105 border-sk-green bg-sk-green text-white',
      status === 'failed' && 'animate-shake border-sk-red bg-sk-red text-white'
    ]"
  >
    <!-- 12 段虚线待机环 -->
    <svg v-if="status === 'pending'" viewBox="0 0 24 24" class="h-4.5 w-4.5">
      <circle
        cx="12"
        cy="12"
        r="8.6"
        fill="none"
        stroke="currentColor"
        stroke-width="2.2"
        stroke-dasharray="2.4 2.1"
        stroke-linecap="round"
      />
    </svg>

    <!-- 旋转进度弧 -->
    <svg v-else-if="status === 'running'" viewBox="0 0 24 24" class="h-4.5 w-4.5 animate-spin" style="animation-duration: 0.8s">
      <circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2.2" opacity="0.2" />
      <path d="M12 3.4 A8.6 8.6 0 0 1 20.6 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
    </svg>

    <!-- 填绿画勾 -->
    <svg v-else-if="status === 'done'" viewBox="0 0 24 24" class="h-4 w-4 fill-none stroke-current" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M5.5 12.5 L10 17 L18.5 7.5" class="status-draw" />
    </svg>

    <!-- 填红画叉 -->
    <svg v-else viewBox="0 0 24 24" class="h-3.5 w-3.5 fill-none stroke-current" stroke-width="2.8" stroke-linecap="round">
      <path d="M7 7 L17 17 M17 7 L7 17" class="status-draw" />
    </svg>
  </span>
</template>

<style scoped>
.status-draw {
  stroke-dasharray: 28;
  stroke-dashoffset: 28;
  animation: draw-mark 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}
@keyframes draw-mark {
  to { stroke-dashoffset: 0; }
}
</style>
