<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-056 部署流水线（Deploy pipeline）
 * - 深色背景 (#0f172a → #020617) 上 4 张阶段卡依次运行
 * - 通过时卡片描边变绿 #16a34a、右上圆点亮 #22c55e 带光晕、状态字转绿加粗
 * - 通过后 0.05s 起连接线用 0.35s 二次缓出填满到下一阶段，压在卡片之上
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface PipelineStage {
  step: string
  name: string
  okText: string
}

const props = withDefaults(
  defineProps<{
    stages?: PipelineStage[]
    activeTrigger?: number
  }>(),
  {
    stages: () => [
      { step: '阶段 01', name: 'Enqueue', okText: '已入队 · 校验通过' },
      { step: '阶段 02', name: 'Worker', okText: '调度器已领单' },
      { step: '阶段 03', name: 'Execute', okText: '业务执行成功' },
      { step: '阶段 04', name: 'Persist', okText: '状态已落库' }
    ],
    activeTrigger: 0
  }
)

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
let rafId = 0
let startAt = 0
let width = 680
const height = 166
let dpr = 1

const TIMINGS: Array<[number | null, number]> = [
  [0.45, 0.95],
  [1.35, 1.85],
  [2.25, 2.75],
  [null, 3.2]
]

function clamp(v: number, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v))
}

function seg(t: number, a: number, b: number) {
  return clamp((t - a) / Math.max(1e-6, b - a))
}

function mixHex(a: string, b: string, k: number) {
  const parse = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
  const A = parse(a)
  const B = parse(b)
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`
}

function render(now: number) {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const t = (now - startAt) / 1000
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  // 原版深蓝径向背景
  const g = ctx.createRadialGradient(width * 0.5, height * 0.35, 0, width * 0.5, height * 0.35, width * 0.65)
  g.addColorStop(0, '#0f172a')
  g.addColorStop(1, '#020617')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)

  const padX = 18
  const gap = 14
  const count = props.stages.length
  const sw = Math.max(110, (width - padX * 2 - gap * (count - 1)) / count)
  const sh = 122
  const floatDy = t >= 3.3 && t <= 3.7 ? -2.5 * (-(Math.cos(Math.PI * seg(t, 3.3, 3.7)) - 1) / 2) : 0
  const y0 = (height - sh) / 2 + floatDy
  const SX = (i: number) => padX + i * (sw + gap)

  props.stages.forEach((st, i) => {
    const [tr, tp] = TIMINGS[i] ?? [0.5 + i * 0.8, 0.9 + i * 0.8]
    const x = SX(i)
    const p = t >= tp ? 1 : 0
    const run = tr !== null && t >= tr && t < tp

    // 卡片背景
    ctx.beginPath()
    ctx.roundRect(x, y0, sw, sh, 10)
    ctx.fillStyle = '#0f172a'
    ctx.fill()

    // 通过外光圈 + 描边变绿 #16a34a
    if (p > 0) {
      ctx.beginPath()
      ctx.roundRect(x - 1, y0 - 1, sw + 2, sh + 2, 11)
      ctx.strokeStyle = 'rgba(34,197,94,0.35)'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.roundRect(x, y0, sw, sh, 10)
    ctx.strokeStyle = mixHex('#1e293b', '#16a34a', p)
    ctx.lineWidth = 1.2
    ctx.stroke()

    // 右上角圆点（#334155 → #22c55e 带光晕）
    ctx.save()
    if (p > 0) {
      ctx.shadowColor = 'rgba(34,197,94,0.75)'
      ctx.shadowBlur = 7
    }
    ctx.beginPath()
    ctx.arc(x + sw - 15, y0 + 20, 4.5, 0, Math.PI * 2)
    ctx.fillStyle = p > 0 ? '#22c55e' : run ? '#38bdf8' : '#334155'
    ctx.fill()
    ctx.restore()

    // 阶段名
    ctx.fillStyle = '#64748b'
    ctx.font = '600 10px "Noto Sans SC", system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(st.step, x + 13, y0 + 21)

    // 标题
    ctx.fillStyle = '#e2e8f0'
    ctx.font = '700 17px ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.fillText(st.name, x + 13, y0 + 50)

    // 状态文字
    const sy = y0 + 98
    if (p > 0) {
      ctx.fillStyle = '#22c55e'
      ctx.font = '700 11px "Noto Sans SC", system-ui, sans-serif'
      ctx.fillText(st.okText, x + 13, sy)
    } else {
      ctx.fillStyle = run ? '#38bdf8' : '#64748b'
      ctx.font = '500 11px "Noto Sans SC", system-ui, sans-serif'
      ctx.fillText(run ? '运行中…' : '排队中', x + 13, sy)
    }
  })

  // 连接线：压在卡片之上（原版 y0 + 70，每段通过后 0.05s 起用 0.35s 二次缓出填满）
  for (let i = 0; i < count - 1; i++) {
    const tp = TIMINGS[i]?.[1] ?? 1 + i * 0.8
    const a = SX(i) + sw * 0.53
    const b = SX(i + 1) + sw * 0.46
    const by = y0 + 70
    ctx.fillStyle = '#1e293b'
    ctx.beginPath()
    ctx.roundRect(a, by - 1, b - a, 2.5, 1.2)
    ctx.fill()

    const q = seg(t, tp + 0.05, tp + 0.4)
    const p = 1 - (1 - q) * (1 - q)
    if (p > 0) {
      ctx.fillStyle = '#22c55e'
      ctx.fillRect(a, by - 1, (b - a) * p, 2.5)
    }
  }

  ctx.restore()
  if (t < 4.2) {
    rafId = requestAnimationFrame(render)
  } else {
    rafId = 0
  }
}

function replay() {
  if (rafId) cancelAnimationFrame(rafId)
  startAt = performance.now()
  rafId = requestAnimationFrame(render)
}

function syncSize() {
  const el = containerRef.value
  const canvas = canvasRef.value
  if (!el || !canvas) return
  width = Math.max(480, el.clientWidth)
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  replay()
}

let ro: ResizeObserver | null = null
onMounted(() => {
  syncSize()
  if (containerRef.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(syncSize)
    ro.observe(containerRef.value)
  }
})

watch(() => props.activeTrigger, replay)

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  ro?.disconnect()
})

defineExpose({ replay })
</script>

<template>
  <div ref="containerRef" class="relative w-full overflow-x-auto rounded-2xl border border-slate-800/80 shadow-md">
    <canvas ref="canvasRef" class="block" />
    <button
      type="button"
      class="absolute right-3 top-2.5 rounded-full border border-slate-700 bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-emerald-500 hover:text-emerald-400"
      @click="replay"
    >
      重演流水线
    </button>
  </div>
</template>
