<script setup lang="ts">
/**
 * #1-228 引线撤销（Fuse undo）—— 1:1 还原 Motion Prompt #1-228 原版 Canvas 2D
 * MIT License (c) 2026 sadjjk · https://motion.sadjjk.cn/?lang=zh-Hans#1-228
 *
 * - 撤销按钮胶囊外缘是一根引线，从上边中点顺时针燃烧 4 秒；
 * - 烧过部分为灰色虚线 #5A5660，未烧部分为宽半透明橙光叠细亮线 #FFB547；
 * - 燃点处每 1/20s 随机 7 道火星 #FFD36B；
 * - 中途点击撤销：火熄灭、3 团灰烟 0.7s 升起消散、取消删除；烧完则真正执行删除。
 */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fuseTask, cancelFuseTask, commitFuseTask } from '@/composables/useToast'

const canvasRef = ref<HTMLCanvasElement | null>(null)
const hovered = ref(false)
let rafId = 0
let startMs = 0
let undoMs = 0
let burnedRatioAtUndo = 0

const W = 404
const H = 68
const BAR = [12, 13, 380, 44] as const
const PILL = [302, 22, 78, 26] as const
const R = 13
const SL = PILL[2] - 2 * R
const TAU = Math.PI * 2
const LEN = 2 * SL + TAU * R
const BURN_SEC = 4.0

const hash = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

function fbPt(s: number): [number, number] {
  const [x, y, w, h] = PILL
  const r = R
  const cxL = x + r
  const cxR = x + w - r
  const cy = y + h / 2
  s = (((s + SL / 2) % LEN) + LEN) % LEN
  if (s < SL) return [cxL + s, y]
  s -= SL
  if (s < Math.PI * r) {
    const a = -Math.PI / 2 + s / r
    return [cxR + r * Math.cos(a), cy + r * Math.sin(a)]
  }
  s -= Math.PI * r
  if (s < SL) return [cxR - s, y + h]
  s -= SL
  const a = Math.PI / 2 + s / r
  return [cxL + r * Math.cos(a), cy + r * Math.sin(a)]
}

function fbStroke(k: CanvasRenderingContext2D, s0: number, s1: number) {
  if (s1 - s0 < 0.5) return
  k.beginPath()
  for (let s = s0; ; s += 1.5) {
    const [px, py] = fbPt(Math.min(s, s1))
    if (s === s0) k.moveTo(px, py)
    else k.lineTo(px, py)
    if (s >= s1) break
  }
  k.stroke()
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

function render(now: number) {
  const task = fuseTask.value
  if (!task) {
    rafId = 0
    return
  }

  const canvas = canvasRef.value
  if (!canvas) {
    // 等待 Teleport + Transition 完成挂载，绝不提前退出循环
    rafId = requestAnimationFrame(render)
    return
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
    canvas.width = W * dpr
    canvas.height = H * dpr
  }
  const k = canvas.getContext('2d')
  if (!k) return
  k.setTransform(dpr, 0, 0, dpr, 0, 0)
  k.clearRect(0, 0, W, H)

  const elapsed = Math.max(0, (now - startMs) / 1000)
  const isUndone = undoMs > 0
  const ratio = isUndone ? burnedRatioAtUndo : Math.min(1, elapsed / BURN_SEC)
  const sb = ratio * LEN

  // 提示条主体
  k.save()
  k.shadowColor = 'rgba(0,0,0,0.34)'
  k.shadowBlur = 16
  k.shadowOffsetY = 6
  k.beginPath()
  k.roundRect(BAR[0], BAR[1], BAR[2], BAR[3], 22)
  k.fillStyle = '#1E1D22'
  k.fill()
  k.restore()

  // 文案
  k.fillStyle = '#F4F2EE'
  k.font = '600 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
  k.textAlign = 'left'
  k.textBaseline = 'middle'
  const msg = task.message.length > 18 ? `${task.message.slice(0, 18)}…` : task.message
  k.fillText(msg, 30, 35)

  // 撤销胶囊底
  k.beginPath()
  k.roundRect(PILL[0], PILL[1], PILL[2], PILL[3], R)
  k.fillStyle = hovered.value ? '#423F48' : '#2E2C33'
  k.fill()

  k.fillStyle = '#FFFFFF'
  k.font = '700 12.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
  k.textAlign = 'center'
  k.textBaseline = 'middle'
  k.fillText(isUndone ? '已撤销' : '撤销', PILL[0] + PILL[2] / 2, PILL[1] + PILL[3] / 2 + 0.5)

  // 烧过部分：灰色虚线
  k.lineCap = 'round'
  k.strokeStyle = '#5A5660'
  k.lineWidth = 2
  k.setLineDash([2, 3])
  fbStroke(k, 0, sb)
  k.setLineDash([])

  // 未烧部分：宽的半透明橙光叠细亮线
  k.strokeStyle = 'rgba(255,138,61,0.30)'
  k.lineWidth = 6
  fbStroke(k, sb, LEN)
  k.strokeStyle = '#FFB547'
  k.lineWidth = 2.5
  fbStroke(k, sb, LEN)

  // 燃点火星（每 1/20 秒随机 7 道）
  if (!isUndone && ratio < 1) {
    const [px, py] = fbPt(sb)
    const fr = Math.floor(elapsed * 20) * 31
    k.fillStyle = 'rgba(255,138,61,0.40)'
    k.beginPath()
    k.arc(px, py, 6.5, 0, TAU)
    k.fill()
    k.fillStyle = '#FFF3C4'
    k.beginPath()
    k.arc(px, py, 2.6, 0, TAU)
    k.fill()
    k.strokeStyle = '#FFD36B'
    k.lineWidth = 1.3
    for (let i = 0; i < 7; i++) {
      const a = hash(i * 13 + fr) * TAU
      const l0 = 3 + 2 * hash(i * 5 + fr)
      const l = l0 + 6.5 * hash(i * 7 + fr + 1)
      k.beginPath()
      k.moveTo(px + Math.cos(a) * l0, py + Math.sin(a) * l0)
      k.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l)
      k.stroke()
    }
  }

  // 熄灭冒烟（0.7 秒升起消散）
  if (isUndone) {
    const st = (now - undoMs) / 700
    if (st < 1) {
      const [px, py] = fbPt(sb)
      for (let i = 0; i < 3; i++) {
        k.fillStyle = `rgba(150,146,156,${0.48 * (1 - st)})`
        k.beginPath()
        k.arc(px + (i - 1) * 4 * st, py - st * 28 - i * 4, 3 + st * 8 - i, 0, TAU)
        k.fill()
      }
    } else {
      cancelFuseTask()
      rafId = 0
      return
    }
  } else if (ratio >= 1) {
    commitFuseTask()
    rafId = 0
    return
  }

  rafId = requestAnimationFrame(render)
}

function startLoop() {
  stopLoop()
  startMs = performance.now()
  rafId = requestAnimationFrame(render)
}

function onUndoClick() {
  if (!fuseTask.value || undoMs > 0) return
  const elapsed = (performance.now() - startMs) / 1000
  burnedRatioAtUndo = Math.min(1, elapsed / BURN_SEC)
  undoMs = performance.now()
}

watch(
  fuseTask,
  async (val) => {
    stopLoop()
    undoMs = 0
    burnedRatioAtUndo = 0
    if (val) {
      await nextTick()
      startLoop()
    }
  },
  { flush: 'post', immediate: true }
)

watch(canvasRef, (el) => {
  if (el && fuseTask.value && !rafId) {
    startLoop()
  }
})

onMounted(() => {
  if (fuseTask.value && !rafId) {
    startLoop()
  }
})

onBeforeUnmount(stopLoop)
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog-pop">
      <div
        v-if="fuseTask"
        class="fixed bottom-6 left-1/2 z-[145] -translate-x-1/2 select-none"
      >
        <div class="relative" :style="{ width: `${W}px`, height: `${H}px` }">
          <canvas ref="canvasRef" class="block h-full w-full" />
          <!-- 透明撤销点击热区，精准盖在胶囊按钮上 -->
          <button
            type="button"
            class="absolute cursor-pointer rounded-full bg-transparent"
            style="left: 298px; top: 18px; width: 86px; height: 34px"
            aria-label="撤销删除"
            @mouseenter="hovered = true"
            @mouseleave="hovered = false"
            @click="onUndoClick"
          />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
