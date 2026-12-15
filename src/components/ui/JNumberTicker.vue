<script setup lang="ts">
/**
 * #1-151 数字逐位滚动（Rolling digits / 里程表滚筒）：
 * 每一位独立 0-9 竖向滚筒，仅变化数位平滑滚动并带微错峰延迟
 */
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    value: number | string
    decimals?: number
  }>(),
  {
    decimals: 0
  }
)

const chars = computed(() => {
  if (typeof props.value === 'string' && props.decimals === 0) {
    return (props.value || '0').split('')
  }
  const num = Number(props.value)
  const str = Number.isFinite(num)
    ? props.decimals > 0
      ? num.toFixed(props.decimals)
      : String(Math.round(num))
    : String(props.value ?? '0')
  return str.split('')
})

const digits = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
</script>

<template>
  <span class="num-tabular inline-flex items-baseline overflow-hidden leading-none">
    <template v-for="(ch, idx) in chars" :key="idx">
      <span
        v-if="ch >= '0' && ch <= '9'"
        class="relative inline-block h-[1.12em] w-[0.64em] overflow-hidden align-baseline"
      >
        <span
          class="flex flex-col items-center transition-transform duration-650"
          :style="{
            transform: `translateY(${-Number(ch) * 10}%)`,
            transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
            transitionDelay: `${(chars.length - 1 - idx) * 45}ms`
          }"
        >
          <span v-for="d in digits" :key="d" class="flex h-[1.12em] items-center justify-center">
            {{ d }}
          </span>
        </span>
      </span>
      <span v-else class="inline-block">{{ ch }}</span>
    </template>
  </span>
</template>
