<script setup lang="ts">
import { BookOpen } from 'lucide-vue-next'
import JCalicoCatBench from './JCalicoCatBench.vue'

withDefaults(
  defineProps<{
    title?: string
    description?: string
    compact?: boolean
  }>(),
  {
    title: '这一页还空着',
    description: '暂时没有找到相关记录',
    compact: false
  }
)
</script>

<template>
  <div
    class="flex flex-col items-center justify-center text-center"
    :class="compact ? 'py-7 px-4' : 'py-10 px-6'"
  >
    <!-- 非紧凑模式展示 #2-136 长椅上的三花猫手绘插画；紧凑模式用柔和图标 -->
    <slot name="icon">
      <JCalicoCatBench v-if="!compact" :width="260" :height="104" />
      <div
        v-else
        class="animate-float-gentle flex h-11 w-11 items-center justify-center rounded-2xl border border-dashed border-line-strong bg-card-warm text-ink-3 shadow-xs"
      >
        <BookOpen class="h-5 w-5" />
      </div>
    </slot>

    <p class="mt-2 font-serif font-bold text-ink" :class="compact ? 'text-sm' : 'text-base'">
      {{ title }}
    </p>
    <p v-if="description" class="mt-1 max-w-xs text-xs leading-relaxed text-ink-2">
      {{ description }}
    </p>
    <div v-if="$slots.action" class="mt-4">
      <slot name="action" />
    </div>
  </div>
</template>
