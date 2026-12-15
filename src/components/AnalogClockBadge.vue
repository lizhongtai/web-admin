<script setup lang="ts">
/**
 * Motion Prompt #1-163 · 指针时钟（Analog clock）— 实时本地时间版
 * MIT License (c) 2026 Hannah · https://motion.sadjjk.cn/?lang=zh-Hans#1-163
 *
 * 保留原作几何美学与秒针机械回弹手感：
 * - 表盘基准半径 CLK_R = 70（60 刻度，每 5 格加粗加长，朱色圆心与秒针）；
 * - 时针、分针、秒针均由实时系统时间 new Date() 驱动，精准显示当前本地时间；
 * - 每逢整秒跳动时，秒针沿用原作 back-out 缓动（s = 1.7，耗时 0.15s）略微越过刻度后回弹落位。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    /** 显示尺寸（px） */
    size?: number
  }>(),
  {
    size: 58
  }
)

const canvasRef = ref<HTMLCanvasElement | null>(null)

const CLK_R = 70
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const CLK_BACK = (x: number) => {
  const s = 1.7
  return 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2)
}

let rafId = 0
let reducedTimer = 0

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const k = canvas.getContext('2d')
  if (!k) return

  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const viewSize = 168 // 70*2 + 28px 柔和外阴影留白
  canvas.width = Math.round(props.size * dpr)
  canvas.height = Math.round(props.size * dpr)

  const scale = (props.size * dpr) / viewSize
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const drawNow = (animateSecond: boolean) => {
    const now = new Date()
    const hours = now.getHours() % 12
    const minutes = now.getMinutes()
    const seconds = now.getSeconds()
    const ms = now.getMilliseconds()

    const isDark = document.documentElement.classList.contains('dark')
    const faceCol = isDark ? '#21201c' : '#fffdf8'
    const inkCol = isDark ? '#f1ede6' : '#191816'
    const subCol = isDark ? 'rgba(241,237,230,0.34)' : 'rgba(25,24,22,0.28)'
    const accCol = isDark ? '#e07a5f' : '#b8442c'

    k.setTransform(scale, 0, 0, scale, 0, 0)
    k.clearRect(0, 0, viewSize, viewSize)

    const ox = viewSize / 2
    const oy = viewSize / 2

    // 真实时间角度：时针与分针平滑联动，秒针每秒 0.15s back-out 机械回弹落位
    const hourAngle = ((hours + minutes / 60 + seconds / 3600) * Math.PI) / 6
    const minuteAngle = ((minutes + seconds / 60) * Math.PI) / 30
    const secProgress = animateSecond ? CLK_BACK(clamp(ms / 150)) : 1
    const secondAngle = ((seconds - 1 + secProgress) * Math.PI) / 30

    // 表盘投影与盘面
    k.save()
    k.shadowColor = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(28,35,51,0.16)'
    k.shadowBlur = 14
    k.shadowOffsetY = 4
    k.fillStyle = faceCol
    k.beginPath()
    k.arc(ox, oy, CLK_R, 0, Math.PI * 2)
    k.fill()
    k.restore()

    // 外圈描边
    k.strokeStyle = inkCol
    k.lineWidth = 3
    k.beginPath()
    k.arc(ox, oy, CLK_R, 0, Math.PI * 2)
    k.stroke()

    // 60 个刻度（每 5 格加粗加长）
    for (let i = 0; i < 60; i++) {
      const a = (i * Math.PI) / 30
      const big = i % 5 === 0
      const r0 = CLK_R - (big ? 13 : 8)
      k.strokeStyle = big ? inkCol : subCol
      k.lineWidth = big ? 2.4 : 1
      k.beginPath()
      k.moveTo(ox + Math.sin(a) * r0, oy - Math.cos(a) * r0)
      k.lineTo(ox + Math.sin(a) * (CLK_R - 5), oy - Math.cos(a) * (CLK_R - 5))
      k.stroke()
    }

    const hand = (a: number, len: number, tail: number, lw: number, col: string) => {
      k.strokeStyle = col
      k.lineWidth = lw
      k.lineCap = 'round'
      k.beginPath()
      k.moveTo(ox - Math.sin(a) * tail, oy + Math.cos(a) * tail)
      k.lineTo(ox + Math.sin(a) * len, oy - Math.cos(a) * len)
      k.stroke()
    }

    // 实时时针、分针与朱色机械回弹秒针
    hand(hourAngle, 36, 6, 5, inkCol)
    hand(minuteAngle, 52, 8, 3.5, inkCol)
    hand(secondAngle, 58, 14, 1.8, accCol)

    k.lineCap = 'butt'
    k.fillStyle = accCol
    k.beginPath()
    k.arc(ox, oy, 4.5, 0, Math.PI * 2)
    k.fill()
  }

  if (reducedMotion) {
    drawNow(false)
    reducedTimer = window.setInterval(() => drawNow(false), 1000)
    return
  }

  const loop = () => {
    drawNow(true)
    rafId = window.requestAnimationFrame(loop)
  }
  rafId = window.requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  if (rafId) window.cancelAnimationFrame(rafId)
  if (reducedTimer) window.clearInterval(reducedTimer)
})
</script>

<template>
  <canvas
    ref="canvasRef"
    aria-label="实时指针时钟"
    class="block shrink-0 select-none"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
</template>
