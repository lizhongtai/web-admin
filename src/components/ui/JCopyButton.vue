<script setup lang="ts">
/**
 * #1-158 复制成功反馈（Copy feedback）：点击复制后图标旋转缩放变成松叶绿对勾
 */
import { ref } from 'vue'
import { Copy, Check } from 'lucide-vue-next'
import { toast } from '@/composables/useToast'

const props = defineProps<{
  text: string
  label?: string
}>()

const copied = ref(false)
let timer: number | null = null

async function doCopy() {
  if (!props.text) return
  try {
    await navigator.clipboard.writeText(props.text)
    copied.value = true
    toast.success(`已复制：${props.text}`)
    if (timer) window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      copied.value = false
    }, 1600)
  } catch {
    toast.warning('复制失败，请手动复制')
  }
}
</script>

<template>
  <button
    type="button"
    class="group inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-xs text-ink-2 transition-colors hover:bg-paper-elevated hover:text-ink"
    :title="`点击复制 ${text}`"
    @click.stop="doCopy"
  >
    <span class="num-tabular">{{ label || text }}</span>
    <span class="relative inline-flex h-3.5 w-3.5 items-center justify-center">
      <Check
        class="h-3.5 w-3.5 text-sk-green transition-all duration-250"
        :class="copied ? 'scale-100 rotate-0 opacity-100' : 'scale-0 -rotate-90 opacity-0 absolute'"
      />
      <Copy
        class="h-3 w-3 text-ink-3 transition-all duration-250 group-hover:text-accent"
        :class="copied ? 'scale-0 rotate-90 opacity-0 absolute' : 'scale-100 rotate-0 opacity-100'"
      />
    </span>
  </button>
</template>
