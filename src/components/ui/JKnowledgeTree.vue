<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #2-129 生长知识树（Growing knowledge tree）
 * - 3 层结构：底部金色根节点「主题」→ 中层 3 根金色 S 形发光分支（宽 3px）→ 顶层 6 个金色末梢圆点（暗金连线 2px）
 * - 第 d 层在 0.3 + 0.9*d 秒出现，连线提前 0.5s 画出，节点按阻尼弹簧弹出
 * - 整棵树上下温和浮动 2px，支持点击「重播生长」再次触发
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RotateCcw } from 'lucide-vue-next'
import { useThemeStore } from '@/stores/theme'

export interface TreeBranch {
  label: string
  score: number // 0..100，控制末梢点亮强度
}

const props = withDefaults(
  defineProps<{
    rootLabel?: string
    branches?: TreeBranch[]
    height?: number
  }>(),
  {
    rootLabel: '学习图谱',
    branches: () => [
      { label: '出勤率', score: 92 },
      { label: '作业率', score: 86 },
      { label: '成绩值', score: 90 }
    ],
    height: 220
  }
)

const themeStore = useThemeStore()
const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
let rafId = 0
let startAt = 0
let width = 520
let dpr = 1

function clamp(v: number, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v))
}

function seg(u: number, a: number, b: number) {
  return clamp((u - a) / Math.max(1e-6, b - a))
}

/** 原版阻尼弹簧弹出 */
function springPop(t: number) {
  if (t <= 0) return 0
  if (t > 1.4) return 1
  return 1 - Math.exp(-7.5 * t) * Math.cos(14 * t)
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** 原版 S 形发光曲线：按 progress 0..1 逐步绘出 */
function drawGlowCurve(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  progress: number,
  color: string,
  lineWidth: number
) {
  if (progress <= 0) return
  const steps = 28
  const midY = (y0 + y1) / 2
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  ctx.shadowColor = color
  ctx.shadowBlur = 8
  ctx.beginPath()
  const maxStep = Math.max(1, Math.floor(steps * progress))
  for (let i = 0; i <= maxStep; i++) {
    const t = (i / steps) * Math.min(1, progress / (maxStep / steps))
    const u = 1 - t
    // 三次贝塞尔 S 曲线：控制点 (x0, midY) 和 (x1, midY)
    const px = u * u * u * x0 + 3 * u * u * t * x0 + 3 * u * t * t * x1 + t * t * t * x1
    const py = u * u * u * y0 + 3 * u * u * t * midY + 3 * u * t * t * midY + t * t * t * y1
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.stroke()
  ctx.restore()
}

function render(now: number) {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const u = (now - startAt) / 1000
  const isDark = themeStore.isDark
  const GOLD = isDark ? '#F0C05A' : '#D99B26'
  const GOLD_D = isDark ? '#9E7B2E' : '#B5842A'
  const CARD_BG = isDark ? '#22252E' : '#FFFDF7'
  const INK = isDark ? '#F4EFE4' : '#2E261E'
  const ROOT_TXT = '#1E1A14'

  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, props.height)

  const bob = 2 * Math.sin(((u * Math.PI * 2) / 6.4) * 2)
  const cx = width / 2
  const span = Math.min(165, Math.max(96, width * 0.3))
  const X1 = [cx - span, cx, cx + span]
  const y0 = props.height - 34
  const y1 = props.height * 0.52
  const y2 = 34

  interface TreeNode {
    x: number
    y: number
    d: number
    label?: string
    score?: number
    p: number
  }

  const b = props.branches.slice(0, 3)
  while (b.length < 3) b.push({ label: '维度', score: 80 })

  const nodes: TreeNode[] = [{ x: cx, y: y0, d: 0, label: props.rootLabel, p: -1 }]
  X1.forEach((x, i) => nodes.push({ x, y: y1, d: 1, label: b[i].label, score: b[i].score, p: 0 }))
  X1.forEach((x, i) => {
    const spread = Math.min(42, span * 0.28)
    nodes.push({ x: x - spread, y: y2, d: 2, score: b[i].score, p: 1 + i })
    nodes.push({ x: x + spread, y: y2, d: 2, score: b[i].score, p: 1 + i })
  })

  const T0 = (d: number) => 0.25 + 0.85 * d

  // 连线（提前 0.5s 画出）
  for (const nd of nodes) {
    if (nd.p < 0) continue
    const pa = nodes[nd.p]
    const prog = seg(u, T0(nd.d) - 0.5, T0(nd.d))
    drawGlowCurve(ctx, pa.x, pa.y + bob, nd.x, nd.y + bob, prog, nd.d === 1 ? GOLD : GOLD_D, nd.d === 1 ? 3 : 2)
  }

  // 节点弹性弹出
  for (const nd of nodes) {
    const s = springPop(u - T0(nd.d))
    if (s <= 0.01) continue
    const y = nd.y + bob
    if (nd.label) {
      const bw = nd.d ? 78 : 88
      const bh = nd.d ? 32 : 36
      ctx.save()
      ctx.translate(nd.x, y)
      ctx.scale(s, s)
      drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 9)
      ctx.fillStyle = nd.d ? CARD_BG : GOLD
      ctx.fill()
      ctx.strokeStyle = GOLD
      ctx.lineWidth = 1.6
      ctx.stroke()

      ctx.fillStyle = nd.d ? INK : ROOT_TXT
      ctx.font = `700 ${nd.d ? 13 : 14}px "Noto Sans SC", system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(nd.label, 0, nd.d && nd.score != null ? -4 : 0.5)

      if (nd.d && nd.score != null) {
        ctx.fillStyle = GOLD
        ctx.font = '700 10px ui-monospace, monospace'
        ctx.fillText(`${Math.round(nd.score)}%`, 0, 9)
      }
      ctx.restore()
    } else {
      ctx.save()
      ctx.fillStyle = GOLD
      ctx.shadowColor = GOLD
      ctx.shadowBlur = 10
      ctx.beginPath()
      ctx.arc(nd.x, y, 7 * s, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  ctx.restore()
  rafId = requestAnimationFrame(render)
}

function replay() {
  startAt = performance.now()
}

function syncSize() {
  const el = containerRef.value
  const canvas = canvasRef.value
  if (!el || !canvas) return
  width = Math.max(260, el.clientWidth)
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(props.height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${props.height}px`
}

let ro: ResizeObserver | null = null
onMounted(() => {
  syncSize()
  startAt = performance.now()
  rafId = requestAnimationFrame(render)
  if (containerRef.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(syncSize)
    ro.observe(containerRef.value)
  }
})

watch(
  () => [props.rootLabel, props.branches],
  () => {
    replay()
  },
  { deep: true }
)

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  ro?.disconnect()
})
</script>

<template>
  <div ref="containerRef" class="relative w-full">
    <canvas ref="canvasRef" class="block w-full" />
    <button
      type="button"
      class="absolute right-2 top-1.5 inline-flex items-center gap-1 rounded-full border border-line bg-paper-card/80 px-2.5 py-1 text-[11px] font-medium text-ink-2 transition-colors hover:border-accent hover:text-accent"
      @click="replay"
    >
      <RotateCcw class="h-3 w-3" />
      重播生长
    </button>
  </div>
</template>
