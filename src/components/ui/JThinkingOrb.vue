<script setup lang="ts">
/**
 * #1-171 思考球·运转（Thinking orb: working）：
 * 3D 点阵球面与倾斜粒子轨道持续运转，用于 AI 流式思考态
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

const canvasRef = ref<HTMLCanvasElement | null>(null)
let rafId = 0

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const SIZE = 32
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = SIZE * dpr
  canvas.height = SIZE * dpr
  const k = canvas.getContext('2d')
  if (!k) return

  const pts: Array<[number, number, number]> = []
  for (let i = 0; i < 28; i++) {
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 28)
    const theta = Math.PI * (1 + Math.sqrt(5)) * i
    pts.push([Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)])
  }

  const render = (now: number) => {
    const t = now / 1000
    k.setTransform(dpr, 0, 0, dpr, 0, 0)
    k.clearRect(0, 0, SIZE, SIZE)
    const cx = SIZE / 2
    const cy = SIZE / 2
    const R = 10.5
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#c7452a'

    // 倾斜轨道光环
    k.save()
    k.translate(cx, cy)
    k.rotate(-0.45)
    k.strokeStyle = accent
    k.globalAlpha = 0.35
    k.lineWidth = 1.2
    k.beginPath()
    k.ellipse(0, 0, 14, 5, 0, 0, Math.PI * 2)
    k.stroke()
    // 轨道飞驰粒子
    const ox = Math.cos(t * 4.2) * 14
    const oy = Math.sin(t * 4.2) * 5
    k.globalAlpha = 1
    k.fillStyle = accent
    k.beginPath()
    k.arc(ox, oy, 2.2, 0, Math.PI * 2)
    k.fill()
    k.restore()

    // 旋转球面点阵
    const rotY = t * 1.6
    const cosY = Math.cos(rotY)
    const sinY = Math.sin(rotY)
    for (const [x, y, z] of pts) {
      const rx = x * cosY - z * sinY
      const rz = x * sinY + z * cosY
      const alpha = 0.25 + 0.75 * ((rz + 1) / 2)
      const r = 0.9 + 0.8 * ((rz + 1) / 2)
      k.fillStyle = accent
      k.globalAlpha = alpha
      k.beginPath()
      k.arc(cx + rx * R, cy + y * R, r, 0, Math.PI * 2)
      k.fill()
    }
    k.globalAlpha = 1
    rafId = requestAnimationFrame(render)
  }
  rafId = requestAnimationFrame(render)
})

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<template>
  <canvas ref="canvasRef" class="block h-8 w-8 shrink-0" />
</template>
