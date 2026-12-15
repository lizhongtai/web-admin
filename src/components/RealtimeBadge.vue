<script setup lang="ts">
import { computed } from 'vue'
import { useRealtimeStore } from '@/stores/realtime'

const realtimeStore = useRealtimeStore()

const statusMeta = computed(() => {
  switch (realtimeStore.state) {
    case 'connected':
      return {
        label: '实时',
        title: 'SignalR 实时同步已连接',
        dot: 'bg-emerald-500',
        ring: 'bg-emerald-400',
        pulse: true
      }
    case 'connecting':
    case 'reconnecting':
      return {
        label: '连接中',
        title: '正在连接实时通道…',
        dot: 'bg-amber-400',
        ring: 'bg-amber-300',
        pulse: true
      }
    default:
      return {
        label: '离线',
        title: '实时推送通道已断开',
        dot: 'bg-ink-3/60',
        ring: '',
        pulse: false
      }
  }
})
</script>

<template>
  <!-- 极简静奢呼吸指示微标：彻底去除笨重的绿底绿框贴纸感 -->
  <div
    class="hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium text-ink-2 transition-colors hover:bg-paper/75 sm:inline-flex"
    :title="statusMeta.title"
  >
    <span class="relative flex h-2 w-2 items-center justify-center">
      <span
        v-if="statusMeta.pulse"
        class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full opacity-65"
        :class="statusMeta.ring"
      />
      <span class="relative inline-flex h-1.5 w-1.5 rounded-full" :class="statusMeta.dot" />
    </span>
    <span class="tracking-wide">{{ statusMeta.label }}</span>
  </div>
</template>
