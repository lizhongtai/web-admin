<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-240 签名板（Signature pad · bencho signature）
 * - 笔重 40 → 线宽 1.6px ~ 4.2px；笔速越快越细，平滑追手 62.5%，线宽按 0.35 缓动逼近目标
 * - 过各点中点的二次贝塞尔曲线分段绘制深蓝墨迹 (#1B2A6B)
 * - 首次落笔提示 220ms 淡出、右上角 Clear 按钮从 0.9 弹到 1
 * - 点 Clear 时按每点 6ms（350~2400ms）二次缓入缓出从最后一点倒退擦除
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

interface SigPoint {
  x: number
  y: number
  w: number
}

const props = withDefaults(
  defineProps<{
    height?: number
    hint?: string
  }>(),
  {
    height: 150,
    hint: '在此手写老师签阅'
  }
)

const emit = defineEmits<{
  change: [hasInk: boolean]
  signed: [dataUrl: string]
}>()

const SG_PEN = 40
const SG_THIN = 0.8 + (SG_PEN / 100) * 2 // 1.6px
const SG_THICK = 2.2 + (SG_PEN / 100) * 5 // 4.2px
const SG_K = 1 - (50 / 100) * 0.75 // 0.625 平滑追手
const SG_PER = 2 + ((100 - 50) / 100) * 8 // 6ms / 点
const SG_INK = '#1B2A6B'

const canvasRef = ref<HTMLCanvasElement | null>(null)
const containerRef = ref<HTMLDivElement | null>(null)
const strokes = ref<SigPoint[][]>([])
const isDrawing = ref(false)
const isRewinding = ref(false)

let lastPt: { x: number; y: number; t: number; w: number } | null = null
let rewindRaf = 0
let dpr = 1
let width = 320

const hasInk = computed(() => strokes.value.some((s) => s.length > 0))

function clamp(v: number, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v))
}

function drawPieces(ctx: CanvasRenderingContext2D, s: SigPoint[], upto: number) {
  const n = Math.min(s.length, upto)
  if (n <= 0) return
  if (n === 1 || s.length === 1) {
    ctx.beginPath()
    ctx.arc(s[0].x, s[0].y, s[0].w / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }
  for (let i = 1; i < n; i++) {
    const a = s[i - 1]
    const b = s[i]
    const st = i === 1 ? a : { x: (s[i - 2].x + a.x) / 2, y: (s[i - 2].y + a.y) / 2 }
    const en = i === s.length - 1 ? b : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    ctx.lineWidth = (a.w + b.w) / 2
    ctx.beginPath()
    ctx.moveTo(st.x, st.y)
    ctx.quadraticCurveTo(a.x, a.y, en.x, en.y)
    ctx.stroke()
  }
}

function render(maxPoints = Infinity) {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, props.height)

  // 签名线（距底部 34px，左右缩进 24px）
  const lineY = props.height - 34
  ctx.fillStyle = 'rgba(15, 155, 142, 0.42)'
  ctx.fillRect(24, lineY, Math.max(0, width - 48), 1)

  // 深蓝墨迹
  ctx.strokeStyle = SG_INK
  ctx.fillStyle = SG_INK
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  let left = maxPoints
  for (const s of strokes.value) {
    if (left <= 0) break
    drawPieces(ctx, s, left)
    left -= s.length
  }
  ctx.restore()
}

function getLocalPos(e: PointerEvent) {
  const rect = canvasRef.value!.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function onPointerDown(e: PointerEvent) {
  if (isRewinding.value) return
  canvasRef.value?.setPointerCapture(e.pointerId)
  isDrawing.value = true
  const { x, y } = getLocalPos(e)
  const w0 = (SG_THIN + SG_THICK) / 2
  const pt: SigPoint = { x, y, w: w0 }
  strokes.value = [...strokes.value, [pt]]
  lastPt = { x, y, t: performance.now(), w: w0 }
  render()
  emit('change', true)
}

function onPointerMove(e: PointerEvent) {
  if (!isDrawing.value || !lastPt || isRewinding.value) return
  const raw = getLocalPos(e)
  const x = lastPt.x + (raw.x - lastPt.x) * SG_K
  const y = lastPt.y + (raw.y - lastPt.y) * SG_K
  const d = Math.hypot(x - lastPt.x, y - lastPt.y)
  if (d < 0.8) return
  const now = performance.now()
  const v = d / Math.max(1, now - lastPt.t)
  const target = SG_THICK - (SG_THICK - SG_THIN) * clamp(v / 1.6)
  const w = lastPt.w + (target - lastPt.w) * 0.35
  lastPt = { x, y, t: now, w }
  const cur = strokes.value[strokes.value.length - 1]
  cur.push({ x, y, w })
  render()
}

function onPointerUp(e: PointerEvent) {
  if (!isDrawing.value) return
  isDrawing.value = false
  lastPt = null
  try {
    canvasRef.value?.releasePointerCapture(e.pointerId)
  } catch {
    // ignore
  }
  if (canvasRef.value && hasInk.value) {
    emit('signed', canvasRef.value.toDataURL('image/png'))
  }
}

/** 点击 Clear：按原版从最后一点逐点倒退擦除 */
function clearSignature() {
  if (!hasInk.value || isRewinding.value) return
  const total = strokes.value.reduce((sum, s) => sum + s.length, 0)
  const dur = clamp(total * SG_PER, 350, 2400)
  const t0 = performance.now()
  isRewinding.value = true

  const step = (now: number) => {
    const q = clamp((now - t0) / dur)
    const ease = q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2
    const left = q >= 1 ? 0 : Math.round(total * (1 - ease))
    render(left)
    if (q < 1) {
      rewindRaf = requestAnimationFrame(step)
    } else {
      rewindRaf = 0
      strokes.value = []
      isRewinding.value = false
      render()
      emit('change', false)
    }
  }
  rewindRaf = requestAnimationFrame(step)
}

function syncSize() {
  const el = containerRef.value
  const canvas = canvasRef.value
  if (!el || !canvas) return
  width = Math.max(200, el.clientWidth)
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(props.height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${props.height}px`
  render()
}

let ro: ResizeObserver | null = null
onMounted(() => {
  syncSize()
  if (containerRef.value && typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(syncSize)
    ro.observe(containerRef.value)
  }
})

onBeforeUnmount(() => {
  if (rewindRaf) cancelAnimationFrame(rewindRaf)
  ro?.disconnect()
})

function getDataUrl(): string {
  if (!canvasRef.value || !hasInk.value) return ''
  return canvasRef.value.toDataURL('image/png')
}

defineExpose({ clearSignature, hasInk, getDataUrl })
</script>

<template>
  <div
    ref="containerRef"
    class="relative w-full overflow-hidden rounded-2xl border border-[#0f9b8e]/30 bg-[#f1fbf8] shadow-[0_6px_18px_rgba(4,60,58,0.12)] dark:bg-[#142220] dark:border-[#2cc9b0]/25 select-none"
    :style="{ height: `${height}px` }"
  >
    <canvas
      ref="canvasRef"
      class="block touch-none cursor-crosshair"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    />

    <!-- 签名线下方提示：首次落笔 220ms 淡出 -->
    <div
      class="pointer-events-none absolute inset-x-0 bottom-2.5 text-center text-[11px] font-medium text-[#0b5f57] dark:text-[#6ad8c8] transition-opacity duration-200"
      :style="{ opacity: hasInk && !isRewinding ? 0 : 0.7 }"
    >
      {{ hint }}
    </div>

    <!-- 右上角青绿色 Clear 按钮（从 0.9 弹到 1） -->
    <button
      type="button"
      class="absolute right-2.5 top-2.5 h-7 rounded-[10px] bg-[#0c8378] px-3 text-[11px] font-semibold text-white shadow-sm transition-all duration-200 hover:bg-[#0b5f57] active:scale-95"
      :class="hasInk && !isRewinding ? 'opacity-100 scale-100 pointer-events-auto' : 'opacity-0 scale-90 pointer-events-none'"
      style="transition-timing-function: cubic-bezier(0.24, 1.34, 0.38, 1)"
      @click="clearSignature"
    >
      清空重签
    </button>
  </div>
</template>
