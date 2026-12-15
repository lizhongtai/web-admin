<script setup lang="ts">
/**
 * #1-038 勾选框打勾（Animated checkbox）：点击时方框弹簧回弹，对勾一笔手绘描出
 */
const props = withDefaults(
  defineProps<{
    modelValue: boolean
    label?: string
    disabled?: boolean
  }>(),
  {
    label: '',
    disabled: false
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  change: [value: boolean]
}>()

function toggle() {
  if (props.disabled) return
  const next = !props.modelValue
  emit('update:modelValue', next)
  emit('change', next)
}
</script>

<template>
  <button
    type="button"
    role="checkbox"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="group inline-flex cursor-pointer items-center gap-2 select-none disabled:cursor-not-allowed disabled:opacity-55"
    @click="toggle"
  >
    <span
      class="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-md border transition-all duration-250"
      style="transition-timing-function: var(--ease-spring)"
      :class="
        modelValue
          ? 'scale-105 border-accent bg-accent text-accent-fg shadow-xs'
          : 'border-line-strong bg-card group-hover:border-accent'
      "
    >
      <svg viewBox="0 0 16 16" class="h-3.5 w-3.5 fill-none stroke-current" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
        <path
          d="M3.2 8.4 L6.5 11.6 L12.8 4.6"
          class="transition-all duration-300"
          :style="{
            strokeDasharray: 18,
            strokeDashoffset: modelValue ? 0 : 18
          }"
        />
      </svg>
    </span>
    <span v-if="label" class="text-xs font-medium text-ink-2 transition-colors group-hover:text-ink">{{ label }}</span>
  </button>
</template>
