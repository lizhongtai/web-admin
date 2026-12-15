<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #2-122 折纸展开字（Fold text）
 * - 顶部琥珀黄标题条 (#F2C14E)，下方纸带挂在上一条下沿，绕上沿从 θ=90° 按 out3 缓动翻折展开到 0°
 * - 奇数条向里折（阴影 0.32*sinθ），偶数条向外折（高光 0.5*sinθ），折痕处画细线
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    tag?: string
    lines: string[]
    triggerKey?: string | number
  }>(),
  {
    tag: '公告摘要'
  }
)

const progress = ref<number[]>([])
let rafId = 0

function out3(t: number) {
  const c = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - c, 3)
}

function play() {
  if (rafId) cancelAnimationFrame(rafId)
  const count = 1 + Math.max(1, props.lines.length)
  progress.value = new Array(count).fill(0)
  const start = performance.now()

  const tick = (now: number) => {
    const u = (now - start) / 1000
    const next: number[] = []
    let allDone = true
    for (let i = 0; i < count; i++) {
      const t0 = i === 0 ? 0.05 : 0.35 + (i - 1) * 0.22
      const dur = i === 0 ? 0.42 : 0.55
      const p = out3((u - t0) / dur)
      next.push(p)
      if (p < 0.999) allDone = false
    }
    progress.value = next
    if (!allDone) {
      rafId = requestAnimationFrame(tick)
    } else {
      rafId = 0
    }
  }
  rafId = requestAnimationFrame(tick)
}

onMounted(play)
watch(() => [props.triggerKey, props.lines], play, { deep: true })
onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
})

function bandStyle(index: number) {
  const p = progress.value[index] ?? 1
  const theta = ((1 - p) * Math.PI) / 2
  const cosT = Math.cos(theta)
  return {
    transform: `scaleY(${Math.max(0.001, cosT).toFixed(4)})`,
    transformOrigin: 'top center',
    maxHeight: `${Math.round((index === 0 ? 36 : 40) * cosT)}px`,
    opacity: p > 0.02 ? 1 : 0
  }
}

function shadeStyle(index: number) {
  const p = progress.value[index] ?? 1
  const theta = ((1 - p) * Math.PI) / 2
  const sinT = Math.sin(theta)
  return {
    background:
      index % 2 === 1
        ? `rgba(30, 40, 55, ${(0.32 * sinT).toFixed(3)})`
        : `rgba(255, 255, 255, ${(0.5 * sinT).toFixed(3)})`
  }
}
</script>

<template>
  <div class="overflow-hidden rounded-xl border border-line-weak shadow-[0_6px_16px_rgba(36,48,60,0.12)]">
    <!-- 标题条 -->
    <div
      class="relative flex h-9 items-center justify-between overflow-hidden bg-[#F2C14E] px-4 text-[#5B4310]"
      :style="bandStyle(0)"
    >
      <span class="font-mono text-xs font-extrabold tracking-wider uppercase">{{ tag }}</span>
      <span class="text-[10px] font-bold opacity-75">FOLD NOTE</span>
      <div class="pointer-events-none absolute inset-0" :style="shadeStyle(0)" />
    </div>

    <!-- 正文折纸条 -->
    <div
      v-for="(line, idx) in lines"
      :key="idx"
      class="relative flex h-10 items-center overflow-hidden border-t border-[#28323c]/15 bg-[#FBF7EE] px-4 text-sm font-bold text-[#24303C] dark:bg-[#231f1a] dark:text-[#f0e9db]"
      :style="bandStyle(idx + 1)"
    >
      <span class="truncate">{{ line }}</span>
      <div class="pointer-events-none absolute inset-0" :style="shadeStyle(idx + 1)" />
    </div>
  </div>
</template>
