<script setup lang="ts">
/**
 * #1-183 手绘圈画标注（Hand-drawn annotations）：
 * 用朱砂红笔在关键词周围一笔手绘圈出椭圆标注
 */
</script>

<template>
  <span class="relative inline-flex items-center px-2 py-0.5 font-bold text-accent">
    <slot />
    <svg
      class="pointer-events-none absolute -inset-x-1 -inset-y-0.5 h-[calc(100%+4px)] w-[calc(100%+8px)] overflow-visible"
      viewBox="0 0 100 44"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M 14 26 C 8 10, 34 4, 62 6 C 90 8, 96 20, 88 32 C 78 42, 32 42, 12 34 C 4 30, 8 16, 22 10"
        fill="none"
        stroke="var(--accent)"
        stroke-width="2.4"
        stroke-linecap="round"
        class="hand-circle-path"
      />
    </svg>
  </span>
</template>

<style scoped>
.hand-circle-path {
  stroke-dasharray: 280;
  stroke-dashoffset: 280;
  animation: draw-hand-circle 0.85s cubic-bezier(0.22, 1, 0.36, 1) 0.25s forwards;
}

@keyframes draw-hand-circle {
  to {
    stroke-dashoffset: 0;
  }
}
</style>
