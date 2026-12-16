<script setup lang="ts">
/**
 * #1-267 涂抹开关（Smear toggle）—— 1:1 还原 Motion Prompt #1-267 动漫作画风 Canvas 2D
 * MIT License (c) 2026 Justin Finkelman · https://motion.sadjjk.cn/?lang=zh-Hans#1-267
 *
 * - 0.22s 加速冲向尽头并拉成泪滴拖尾；
 * - 撞击横向压扁 0.62（回左端 0.75）再按刚度 420 / 阻尼 14 弹簧回弹；
 * - 尽头炸出 11 角冲击星 + 上沿水花冠 + 7 道速度线 + 5 片晶片 + 弹出「啪！」拟声字 + 轨道白光波；
 * - 关闭滑回左端时冒出一小团烟；
 * - 弹出粒子与「啪！」拟声字通过 <Teleport to="body"> 透明浮层 Canvas 绘制，绝不被外层 overflow-hidden 截断。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    disabled?: boolean
    label?: string
  }>(),
  {
    disabled: false,
    label: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  change: [value: boolean]
}>()

const trackRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const fxCanvasRef = ref<HTMLCanvasElement | null>(null)

// 原地轨道与圆钮画布（紧贴 48x24 轨道及投影描边）
const BASE_W = 58
const BASE_H = 32
const BASE_TX = 29
const BASE_TY = 16

// Teleport 浮层特效画布（完整覆盖 11 角冲击星、水花/晶片、速度线、「啪！」拟声字、关闭烟团）
const FX_W = 148
const FX_H = 88
const FX_TX = 64
const FX_TY = 50

const TW = 48
const TH = 24
const KR = 9
const TAU = Math.PI * 2

const fxVisible = ref(false)
const fxPos = ref({ left: 0, top: 0 })

let rafId = 0
let animType: 'none' | 'on' | 'off' = 'none'
let animStart = 0
let cachedPri = '#c7452a'
let cachedInk = '#3a342c'

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const out3 = (t: number) => 1 - Math.pow(1 - t, 3)

function refreshThemeColors() {
  if (typeof document === 'undefined') return
  const style = getComputedStyle(document.documentElement)
  cachedPri = style.getPropertyValue('--accent').trim() || '#c7452a'
  cachedInk = style.getPropertyValue('--ink').trim() || '#3a342c'
}

function updateFxAnchor() {
  const el = trackRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  fxPos.value = {
    left: rect.left + rect.width / 2 - FX_TX,
    top: rect.top + rect.height / 2 - FX_TY
  }
}

function springVal(t: number, from: number, to: number, k = 420, d = 14) {
  if (t <= 0) return from
  if (t > 1.2) return to
  const w0 = Math.sqrt(k)
  const z = d / (2 * w0)
  const wd = w0 * Math.sqrt(Math.max(0.01, 1 - z * z))
  return to + (from - to) * Math.exp(-z * w0 * t) * Math.cos(wd * t)
}

function drawBaseSwitch(dt: number, p: number, vel: number, sq: number) {
  const canvas = canvasRef.value
  if (!canvas) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const targetW = Math.round(BASE_W * dpr)
  const targetH = Math.round(BASE_H * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  const k = canvas.getContext('2d')
  if (!k) return
  k.setTransform(dpr, 0, 0, dpr, 0, 0)
  k.clearRect(0, 0, BASE_W, BASE_H)

  const TX = BASE_TX
  const TY = BASE_TY
  const TL = TX - TW / 2
  const X0 = TL + KR + 3
  const X1 = TX + TW / 2 - KR - 3
  const kx = X0 + (X1 - X0) * p
  const moving = vel !== 0
  const dir = vel < 0 ? -1 : 1
  const pri = cachedPri
  const ink = cachedInk

  // 轨道投影
  k.fillStyle = 'rgba(58,52,44,0.16)'
  k.beginPath()
  k.roundRect(TL + 2.5, TY - TH / 2 + 2.5, TW, TH, TH / 2)
  k.fill()

  // 轨道底与主色灌满
  k.save()
  k.beginPath()
  k.roundRect(TL, TY - TH / 2, TW, TH, TH / 2)
  k.fillStyle = '#fffdf8'
  k.fill()
  k.clip()

  const fr = TL + TW * p
  if (fr > TL + 1) {
    k.fillStyle = pri
    k.beginPath()
    k.moveTo(TL, TY - TH / 2)
    for (let y = TY - TH / 2; y <= TY + TH / 2; y += 3) {
      k.lineTo(fr + (moving ? 2.5 * Math.sin(y * 0.5 + dt * 40) : 0), y)
    }
    k.lineTo(TL, TY + TH / 2)
    k.closePath()
    k.fill()
  }

  // 撞击后白色亮带回晃 0.5s
  if (animType === 'on' && dt >= 0.22 && dt < 0.72) {
    const wv = seg(dt, 0.22, 0.72)
    const wx = X1 + KR - (X1 + KR - (TL - 12)) * out3(wv)
    k.fillStyle = `rgba(255,255,255,${0.65 * (1 - wv)})`
    k.beginPath()
    k.moveTo(wx, TY - TH / 2)
    k.lineTo(wx + 9, TY - TH / 2)
    k.lineTo(wx + 3, TY + TH / 2)
    k.lineTo(wx - 6, TY + TH / 2)
    k.closePath()
    k.fill()
  }
  k.restore()

  // 轨道墨色粗边
  k.strokeStyle = ink
  k.lineWidth = 2
  k.beginPath()
  k.roundRect(TL, TY - TH / 2, TW, TH, TH / 2)
  k.stroke()

  // 圆钮：移动时泪滴拖尾，停住时压扁弹回
  k.save()
  if (moving) {
    const sl = 11 * Math.abs(vel)
    const r = KR / Math.sqrt(1 + 0.25 * Math.abs(vel))
    const tx = kx - dir * (r + sl)
    k.beginPath()
    k.moveTo(tx, TY)
    k.quadraticCurveTo(kx - dir * r * 0.6, TY - r * 1.02, kx, TY - r)
    k.arc(kx, TY, r, -Math.PI / 2, Math.PI / 2, dir < 0)
    k.quadraticCurveTo(kx - dir * r * 0.6, TY + r * 1.02, tx, TY)
    k.fillStyle = '#fffdf8'
    k.fill()
    k.strokeStyle = ink
    k.lineWidth = 2
    k.lineJoin = 'round'
    k.stroke()
  } else {
    const side = p > 0.5 ? 1 : -1
    const ex = (p > 0.5 ? X1 : X0) + side * KR * (1 - sq)
    k.beginPath()
    k.ellipse(ex, TY, KR * sq, KR * (1 + (1 - sq) * 0.6), 0, 0, TAU)
    k.fillStyle = '#fffdf8'
    k.fill()
    k.strokeStyle = ink
    k.lineWidth = 2
    k.stroke()
  }
  k.restore()
}

function drawOverlayFx(dt: number) {
  const canvas = fxCanvasRef.value
  if (!canvas) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const targetW = Math.round(FX_W * dpr)
  const targetH = Math.round(FX_H * dpr)
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW
    canvas.height = targetH
  }
  const k = canvas.getContext('2d')
  if (!k) return
  k.setTransform(dpr, 0, 0, dpr, 0, 0)
  k.clearRect(0, 0, FX_W, FX_H)

  const TX = FX_TX
  const TY = FX_TY
  const TL = TX - TW / 2
  const X0 = TL + KR + 3
  const X1 = TX + TW / 2 - KR - 3
  const pri = cachedPri
  const ink = cachedInk

  // 11 角冲击星（开启撞击时）
  if (animType === 'on' && dt >= 0.22 && dt < 0.54) {
    const bt = (dt - 0.22) / 0.32
    const br = 18 * out3(bt)
    k.save()
    k.translate(X1 + 4, TY)
    k.globalAlpha = 1 - bt
    k.fillStyle = '#e8b64c'
    k.beginPath()
    for (let i = 0; i < 22; i++) {
      const a = (i * Math.PI) / 11
      const r = i % 2 === 0 ? br : br * 0.45
      if (i === 0) k.moveTo(Math.cos(a) * r, Math.sin(a) * r)
      else k.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    k.closePath()
    k.fill()
    k.restore()
  }

  // 撞击水花冠、7 道速度线、5 片晶片与「啪！」拟声字
  if (animType === 'on' && dt >= 0.22 && dt < 0.98) {
    const t = dt - 0.22
    // 5 片晶片
    if (t < 0.45) {
      const f = t / 0.45
      k.save()
      k.globalAlpha = 1 - f
      k.fillStyle = pri
      for (let i = 0; i < 5; i++) {
        const a = -1.2 + i * 0.45
        const dist = 6 + 24 * out3(f)
        k.beginPath()
        k.arc(X1 + 6 + Math.cos(a) * dist, TY - 4 + Math.sin(a) * dist, 2.2 * (1 - f * 0.5), 0, TAU)
        k.fill()
      }
      k.restore()
    }
    // 7 道回射速度线
    if (t < 0.32) {
      const f = t / 0.32
      k.save()
      k.globalAlpha = 1 - f
      k.strokeStyle = ink
      k.lineWidth = 1.2
      for (let i = 0; i < 7; i++) {
        const yy = TY - 9 + i * 3
        const xStart = X1 - 6 - 16 * f
        k.beginPath()
        k.moveTo(xStart, yy)
        k.lineTo(xStart - 12 * (1 - f), yy)
        k.stroke()
      }
      k.restore()
    }
    // 弹出「啪！」拟声字
    const st = seg(t, 0, 0.72)
    if (st < 1) {
      k.save()
      const sc = st < 0.2 ? 0.5 + 0.65 * (st / 0.2) : 1.15 - 0.15 * ((st - 0.2) / 0.8)
      k.translate(TX + 26, TY - 20 - st * 5)
      k.rotate(-0.14)
      k.scale(sc, sc)
      k.globalAlpha = st > 0.65 ? 1 - (st - 0.65) / 0.35 : 1
      k.font = '900 13px "PingFang SC", "Microsoft YaHei", sans-serif'
      k.lineWidth = 3
      k.strokeStyle = '#fffdf8'
      k.strokeText('啪！', 0, 0)
      k.fillStyle = pri
      k.fillText('啪！', 0, 0)
      k.restore()
    }
  }

  // 关闭时左端烟团
  if (animType === 'off' && dt >= 0.22 && dt < 0.75) {
    const f = (dt - 0.22) / 0.53
    k.save()
    k.globalAlpha = 0.5 * (1 - f)
    k.fillStyle = '#9c8d76'
    for (let i = 0; i < 4; i++) {
      k.beginPath()
      k.arc(X0 - 8 - f * 12 - i * 2, TY + 5 - f * 8 - i * 2, 2.5 + f * 4, 0, TAU)
      k.fill()
    }
    k.restore()
  }
}

function drawFrame(now: number) {
  const dt = animType === 'none' ? 99 : (now - animStart) / 1000

  let p = props.modelValue ? 1 : 0
  let vel = 0
  let sq = 1

  if (animType === 'on') {
    if (dt < 0.22) {
      const q = dt / 0.22
      p = q * q
      vel = 2 * q
    } else {
      p = 1
      sq = springVal(dt - 0.22, 0.62, 1, 420, 14)
    }
  } else if (animType === 'off') {
    if (dt < 0.22) {
      const q = dt / 0.22
      p = 1 - q * q
      vel = -2 * q
    } else {
      p = 0
      sq = springVal(dt - 0.22, 0.75, 1, 420, 14)
    }
  }

  drawBaseSwitch(dt, p, vel, sq)

  if (fxVisible.value) {
    drawOverlayFx(dt)
  }

  if (animType !== 'none' && dt < 1.1) {
    rafId = requestAnimationFrame(drawFrame)
  } else {
    animType = 'none'
    rafId = 0
    fxVisible.value = false
  }
}

function trigger(next: boolean) {
  refreshThemeColors()
  updateFxAnchor()
  fxVisible.value = true
  animType = next ? 'on' : 'off'
  animStart = performance.now()
  if (rafId) cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(drawFrame)
}

function toggle() {
  if (props.disabled) return
  const next = !props.modelValue
  emit('update:modelValue', next)
  emit('change', next)
  trigger(next)
}

watch(
  () => props.modelValue,
  () => {
    if (!rafId) {
      refreshThemeColors()
      drawFrame(performance.now())
    }
  }
)

onMounted(() => {
  refreshThemeColors()
  drawFrame(performance.now())
})

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  fxVisible.value = false
})
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="group inline-flex h-10 cursor-pointer items-center gap-2.5 select-none disabled:cursor-not-allowed disabled:opacity-55"
    @click="toggle"
  >
    <!-- 固定 50x24 轨道占位，原地 Canvas 仅绘制轨道与圆钮 -->
    <span ref="trackRef" class="relative inline-block h-6 w-[50px] shrink-0 overflow-visible">
      <canvas
        ref="canvasRef"
        class="pointer-events-none absolute -top-[4px] -left-[4px] block h-[32px] w-[58px]"
      />
    </span>
    <span v-if="label" class="text-sm font-medium leading-none text-ink transition-colors group-hover:text-accent">
      {{ label }}
    </span>
  </button>

  <!-- 弹出特效浮层：通过 Teleport 挂载到 body，彻底避免被外层 overflow-hidden 卡片/容器截断 -->
  <Teleport to="body">
    <canvas
      v-if="fxVisible"
      ref="fxCanvasRef"
      class="pointer-events-none fixed z-[9999] block"
      :style="{
        left: `${fxPos.left}px`,
        top: `${fxPos.top}px`,
        width: `${FX_W}px`,
        height: `${FX_H}px`
      }"
    />
  </Teleport>
</template>
