<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-140 全息闪卡（Holographic card）
 * - 鼠标按卡片相对位置最多倾斜 13°（透视 600px）
 * - 斜向彩虹条纹以 color-dodge 叠加并随光标平移，倾斜越大不透明度越高（0.15 → 0.75）
 * - 白色径向柔光（半径 90px，不透明度 0.35）跟随光标
 * - 离开后平滑回正、箔光减弱
 */
import { computed, ref } from 'vue'

withDefaults(
  defineProps<{
    title: string
    code?: string
    subtitle?: string
    badge?: string
    metricLabel?: string
    metricValue?: string
  }>(),
  {
    code: 'No. 027',
    subtitle: '阶段成长星辉卡',
    badge: '星辉',
    metricLabel: '综合评分',
    metricValue: 'A+'
  }
)

const cardRef = ref<HTMLElement | null>(null)
const hovered = ref(false)
const px = ref(0.5)
const py = ref(0.5)

function onMove(e: PointerEvent) {
  const el = cardRef.value
  if (!el) return
  const r = el.getBoundingClientRect()
  px.value = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
  py.value = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
  hovered.value = true
}

function onLeave() {
  hovered.value = false
  px.value = 0.5
  py.value = 0.5
}

const tilt = computed(() => {
  if (!hovered.value) return 0
  return Math.min(1, Math.hypot(px.value - 0.5, py.value - 0.5) * 2)
})

const cardStyle = computed(() => {
  const maxDeg = 13
  const ry = hovered.value ? (px.value - 0.5) * 2 * maxDeg : 0
  const rx = hovered.value ? -(py.value - 0.5) * 2 * maxDeg : 0
  return {
    transform: `perspective(600px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`,
    transition: hovered.value ? 'transform 80ms linear' : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)'
  }
})

const foilStyle = computed(() => {
  const offset = (px.value - 0.5) * 160 + (py.value - 0.5) * 50
  return {
    opacity: (0.15 + 0.6 * tilt.value).toFixed(3),
    backgroundPosition: `${50 + offset * 0.45}% ${50 + offset * 0.25}%`,
    transition: hovered.value ? 'opacity 120ms linear' : 'opacity 360ms ease'
  }
})

const glareStyle = computed(() => ({
  opacity: hovered.value ? 1 : 0,
  background: `radial-gradient(90px circle at ${(px.value * 100).toFixed(1)}% ${(py.value * 100).toFixed(1)}%, rgba(255,255,255,0.35), rgba(255,255,255,0) 72%)`,
  transition: hovered.value ? 'opacity 120ms linear' : 'opacity 320ms ease'
}))
</script>

<template>
  <div class="relative inline-flex flex-col items-center">
    <div
      ref="cardRef"
      class="holo-card relative h-[228px] w-[166px] cursor-pointer overflow-hidden rounded-[14px] border border-white/30 p-3 text-white shadow-[0_14px_30px_rgba(20,18,38,0.42)] select-none"
      :style="cardStyle"
      @pointermove="onMove"
      @pointerleave="onLeave"
    >
      <!-- 深紫夜空卡面 -->
      <div class="absolute inset-0 bg-gradient-to-br from-[#2A2350] to-[#141226]" />

      <!-- 上半部星辉画框 -->
      <div class="relative z-10 flex h-[112px] flex-col items-center justify-center rounded-[9px] bg-gradient-to-b from-[#5B4BD6] to-[#E06AA8] shadow-inner">
        <div class="flex h-16 w-16 items-center justify-center rounded-full border border-white/35">
          <svg viewBox="0 0 64 64" class="h-12 w-12 drop-shadow-[0_2px_8px_rgba(255,233,168,0.6)]">
            <polygon
              fill="#FFE9A8"
              points="32,6 38.5,22.2 56,23.6 42.5,34.8 46.8,52 32,42.6 17.2,52 21.5,34.8 8,23.6 25.5,22.2"
            />
          </svg>
        </div>
        <span class="mt-1 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#FFE9A8]">
          {{ badge }}
        </span>
      </div>

      <!-- 下半部信息区 -->
      <div class="relative z-10 mt-2.5 flex items-baseline justify-between gap-1">
        <span class="truncate font-serif text-[15px] font-black tracking-tight text-white">{{ title }}</span>
        <span class="shrink-0 font-mono text-[10px] font-bold text-white/70">{{ code }}</span>
      </div>
      <div class="relative z-10 mt-0.5 truncate text-[10px] text-white/75">{{ subtitle }}</div>

      <div class="relative z-10 mt-2.5 flex items-center justify-between rounded-lg bg-white/10 px-2 py-1 text-[10px]">
        <span class="text-white/70">{{ metricLabel }}</span>
        <span class="font-mono font-bold text-[#FFE9A8]">{{ metricValue }}</span>
      </div>

      <!-- 原版 color-dodge 斜向彩虹箔光 -->
      <div class="holo-foil pointer-events-none absolute inset-0 z-20" :style="foilStyle" />

      <!-- 原版 90px 径向白色柔光跟随指针 -->
      <div class="pointer-events-none absolute inset-0 z-30" :style="glareStyle" />
    </div>

    <!-- 底部地面投影随倾角偏移 -->
    <div
      class="mt-2.5 h-2 w-28 rounded-full bg-black/35 blur-[3px] transition-transform duration-150"
      :style="{ transform: hovered ? `translateX(${((0.5 - px) * 18).toFixed(1)}px)` : 'translateX(0)' }"
    />
  </div>
</template>

<style scoped>
.holo-foil {
  mix-blend-mode: color-dodge;
  background-image: linear-gradient(
    125deg,
    hsl(0, 90%, 62%),
    hsl(60, 90%, 35%),
    hsl(120, 90%, 62%),
    hsl(180, 90%, 35%),
    hsl(240, 90%, 62%),
    hsl(300, 90%, 35%),
    hsl(360, 90%, 62%),
    hsl(60, 90%, 35%),
    hsl(120, 90%, 62%)
  );
  background-size: 240% 240%;
}
</style>
