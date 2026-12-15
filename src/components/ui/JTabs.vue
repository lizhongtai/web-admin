<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'

export interface TabItem {
  value: string
  label: string
  badge?: number | string
}

const props = defineProps<{
  modelValue: string
  items: TabItem[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const containerRef = ref<HTMLElement | null>(null)
const slider = ref({ left: 0, width: 0, ready: false })

function syncSlider() {
  nextTick(() => {
    const wrap = containerRef.value
    if (!wrap) return
    const active = wrap.querySelector<HTMLElement>('[data-tab-active="true"]')
    if (!active) return
    slider.value = {
      left: active.offsetLeft,
      width: active.offsetWidth,
      ready: true
    }
  })
}

onMounted(syncSlider)
watch(() => [props.modelValue, props.items.length], syncSlider)
</script>

<template>
  <div
    ref="containerRef"
    class="relative inline-flex items-center gap-1 rounded-xl border border-line-weak bg-paper-elevated/85 p-1"
  >
    <!-- 液态滑动白色胶囊底 -->
    <div
      v-if="slider.ready"
      class="pointer-events-none absolute top-1 bottom-1 z-0 rounded-lg bg-card shadow-xs transition-all duration-300"
      style="transition-timing-function: var(--ease-spring)"
      :style="{
        transform: `translateX(${slider.left - 4}px)`,
        width: `${slider.width}px`
      }"
    />

    <button
      v-for="item in items"
      :key="item.value"
      :data-tab-active="modelValue === item.value ? 'true' : 'false'"
      type="button"
      class="btn-spring relative z-[1] inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors duration-200"
      :class="modelValue === item.value ? 'text-ink' : 'text-ink-2 hover:text-ink'"
      @click="emit('update:modelValue', item.value)"
    >
      <span>{{ item.label }}</span>
      <span
        v-if="item.badge !== undefined && item.badge !== ''"
        class="num-tabular rounded-full px-1.5 py-0.2 text-[10px]"
        :class="modelValue === item.value ? 'bg-accent-soft text-accent' : 'bg-paper text-ink-3'"
      >
        {{ item.badge }}
      </span>
    </button>
  </div>
</template>
