<script setup lang="ts">
/**
 * iOS 26 GlassEffectContainer 等效容器
 * 将多个同级液态玻璃胶囊（glassEffectUnion）编排在同一光学容器内，
 * 控制胶囊间融合间距（spacing）与协同浮起交互。
 */
withDefaults(
  defineProps<{
    /** 相邻玻璃胶囊之间的间距（px），对应 GlassEffectContainer(spacing:) */
    spacing?: number
    /** 排列方向 */
    direction?: 'row' | 'col'
  }>(),
  {
    spacing: 10,
    direction: 'row'
  }
)
</script>

<template>
  <div
    class="lg-container flex items-center"
    :class="direction === 'col' ? 'flex-col' : 'flex-row'"
    :style="{ gap: `${spacing}px` }"
  >
    <slot />
  </div>
</template>
