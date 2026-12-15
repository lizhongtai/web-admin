<script setup lang="ts">
/**
 * #2-045 手账朱砂印章（Rubber stamp）：双框橡皮印章，出现时带落印回弹动画
 */
withDefaults(
  defineProps<{
    text: string
    tone?: 'red' | 'green' | 'blue'
  }>(),
  {
    tone: 'red'
  }
)

const toneMap = {
  red: 'border-sk-red text-sk-red bg-sk-red-face/60',
  green: 'border-sk-green text-sk-green bg-sk-green-face/60',
  blue: 'border-sk-blue text-sk-blue bg-sk-blue-face/60'
}
</script>

<template>
  <span
    class="animate-stamp pointer-events-none inline-flex items-center justify-center rounded-md border-2 border-double px-2 py-0.5 font-serif text-[11px] font-black tracking-widest uppercase shadow-xs select-none"
    :class="toneMap[tone]"
  >
    {{ text }}
  </span>
</template>
