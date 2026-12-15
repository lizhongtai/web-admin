<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #1-144 碎纸机删除（Shredder delete）
 * MIT License (c) 2026 sadjjk · https://motion.sadjjk.cn/?lang=zh-Hans#1-144
 *
 * - 石墨色碎纸机（机头顶面 + 进纸暗缝 + 品牌面板 + 烟色玻璃纸篓窗 + 7Hz 橙色闪烁「粉碎中」/ 绿色「待机」灯）
 * - 待机态：待删除记录卡片悬停在进纸口上方；
 * - 触发 shred()：卡片先慢后快吸入进纸槽，机身震动 (0.9*sin(95t), 0.5*sin(71t+1.3))，
 *   15 条卷曲纸条（中间两条带文档色带碎片）从刀口挤出、抛物下坠、越卷越紧落入纸篓窗！
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    fileName?: string
    tag?: string
    accentColor?: string
  }>(),
  {
    fileName: '待删除记录',
    tag: 'DEL',
    accentColor: '#FF5A2C'
  }
)

const emit = defineEmits<{
  done: []
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const W = 320
const H = 186
const TAU = Math.PI * 2
const SANS = '-apple-system, "PingFang SC", "Helvetica Neue", sans-serif'

const SHR = {
  cx: W / 2,
  x0: 75,
  x1: 245,
  topBack: 70,
  slotY: 77,
  topFront: 82,
  faceBot: 122,
  binBot: 178
}
const WINB = {
  x: SHR.x0 + 18,
  y: SHR.faceBot + 4,
  w: SHR.x1 - SHR.x0 - 36,
  h: SHR.binBot - SHR.faceBot - 14,
  r: 6
}

const hash = (i: number, s: number) => {
  const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453
  return x - Math.floor(x)
}
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const P = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const eOut = (x: number) => 1 - Math.pow(1 - x, 3)
const eIn = (x: number) => x * x

function rr(k: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  k.beginPath()
  k.roundRect(x, y, w, h, r)
}

const NS = 15
const EXT = 0.34
const FALL = 1.05
const STRIPS = Array.from({ length: NS }, (_, i) => {
  const r1 = hash(i, 1)
  const r2 = hash(i, 2)
  const r3 = hash(i, 3)
  return {
    x: SHR.cx - 56 + (i + 0.5) * (112 / NS) + (r1 - 0.5) * 3,
    tb: 0.24 + (0.3 * (i % 5)) / 5 + r2 * 0.12 + (i % 3) * 0.04,
    len: 24 + r3 * 15,
    curl: (r1 > 0.5 ? 1 : -1) * (0.9 + r2 * 0.9),
    drift: (r3 - 0.5) * 18,
    isTint: i === 6 || i === 7
  }
})

let rafId = 0
let shredStartMs = 0
let shredding = false
let doneFired = false

function drawBin(k: CanvasRenderingContext2D, ox: number, oy: number) {
  const bx = SHR.x0 + 7 + ox
  const bw = SHR.x1 - SHR.x0 - 14
  const by = SHR.faceBot - 4 + oy
  const bh = SHR.binBot - (SHR.faceBot - 4)
  rr(k, bx + 2, by + 2, bw, bh, 8)
  k.fillStyle = '#1D2231'
  k.fill()
  const gr = k.createLinearGradient(bx, 0, bx + bw, 0)
  gr.addColorStop(0, '#4A5268')
  gr.addColorStop(0.45, '#3A4256')
  gr.addColorStop(1, '#262C3C')
  rr(k, bx, by, bw, bh, 8)
  k.fillStyle = gr
  k.fill()
  const { x: wx, y: wy, w: ww, h: wh, r } = WINB
  const wg = k.createLinearGradient(0, wy + oy, 0, wy + oy + wh)
  wg.addColorStop(0, '#10131C')
  wg.addColorStop(1, '#1E2433')
  rr(k, wx + ox, wy + oy, ww, wh, r)
  k.fillStyle = wg
  k.fill()
}

function drawGlass(k: CanvasRenderingContext2D, ox: number, oy: number) {
  const { x: wx, y: wy, w: ww, h: wh, r } = WINB
  k.save()
  rr(k, wx + ox, wy + oy, ww, wh, r)
  k.clip()
  k.fillStyle = 'rgba(120,140,190,0.10)'
  k.fillRect(wx + ox, wy + oy, ww, wh)
  k.globalCompositeOperation = 'lighter'
  k.fillStyle = 'rgba(255,255,255,0.08)'
  k.beginPath()
  k.moveTo(wx + ox + 18, wy + oy)
  k.lineTo(wx + ox + 52, wy + oy)
  k.lineTo(wx + ox + 22, wy + oy + wh)
  k.lineTo(wx + ox - 12, wy + oy + wh)
  k.fill()
  k.restore()
  rr(k, wx + ox, wy + oy, ww, wh, r)
  k.strokeStyle = 'rgba(0,0,0,0.45)'
  k.lineWidth = 1.2
  k.stroke()
}

function drawHead(k: CanvasRenderingContext2D, ox: number, oy: number, u: number) {
  const x0 = SHR.x0 + ox
  const x1 = SHR.x1 + ox
  const tb = SHR.topBack + oy
  const sy = SHR.slotY + oy
  const tf = SHR.topFront + oy
  const fb = SHR.faceBot + oy
  const cx = SHR.cx + ox

  rr(k, x0 + 2, tf - 2, x1 - x0, fb - tf + 5, 9)
  k.fillStyle = '#1D2231'
  k.fill()

  const tg = k.createLinearGradient(0, tb, 0, tf)
  tg.addColorStop(0, '#7C869E')
  tg.addColorStop(1, '#5A6379')
  k.beginPath()
  k.moveTo(x0 + 10, tb)
  k.lineTo(x1 - 10, tb)
  k.quadraticCurveTo(x1 - 2, tb, x1, tf)
  k.lineTo(x0, tf)
  k.quadraticCurveTo(x0 + 2, tb, x0 + 10, tb)
  k.closePath()
  k.fillStyle = tg
  k.fill()

  // 进纸口凹槽 + 暗缝
  const sw = 62
  rr(k, cx - sw - 4, sy - 3.2, sw * 2 + 8, 6.4, 3.2)
  k.fillStyle = 'rgba(30,36,50,0.55)'
  k.fill()
  rr(k, cx - sw, sy - 1.4, sw * 2, 2.8, 1.4)
  k.fillStyle = '#07090E'
  k.fill()
  k.fillStyle = 'rgba(255,255,255,0.28)'
  k.fillRect(cx - sw + 2, sy + 1.9, sw * 2 - 4, 0.7)

  // 正面面板
  const fg = k.createLinearGradient(0, tf, 0, fb)
  fg.addColorStop(0, '#5E6880')
  fg.addColorStop(0.35, '#373F53')
  fg.addColorStop(1, '#2A3142')
  rr(k, x0, tf - 2, x1 - x0, fb - tf + 2, 9)
  k.fillStyle = fg
  k.fill()

  k.fillStyle = 'rgba(255,255,255,0.55)'
  k.font = `700 8.5px ${SANS}`
  k.textAlign = 'left'
  k.textBaseline = 'middle'
  k.fillText('SHRED · 01', x0 + 14, tf + 20)

  // 指示灯：待机绿灯 / 粉碎中 7Hz 闪烁橙灯
  const lx = x1 - 22
  const ly = tf + 20
  const on = shredding && u < 1.35
  const blink = on ? 0.55 + 0.45 * Math.cos(u * TAU * 7) : 0
  const col = on ? '255,122,60' : '86,214,140'
  const lv = on ? blink : 0.8
  const gl = k.createRadialGradient(lx, ly, 0, lx, ly, 14)
  gl.addColorStop(0, `rgba(${col},${0.55 * lv})`)
  gl.addColorStop(1, `rgba(${col},0)`)
  k.fillStyle = gl
  k.fillRect(lx - 14, ly - 14, 28, 28)
  k.fillStyle = `rgba(${col},${0.7 + 0.3 * lv})`
  k.beginPath()
  k.arc(lx, ly, 4, 0, TAU)
  k.fill()

  k.font = `600 8px ${SANS}`
  k.textAlign = 'right'
  k.fillStyle = on ? 'rgba(255,190,160,0.95)' : 'rgba(255,255,255,0.5)'
  k.fillText(on ? '粉碎中' : '待机', lx - 10, ly + 0.5)
}

function drawCard(k: CanvasRenderingContext2D, u: number, nowSec: number) {
  const feed = shredding ? eIn(P(u, 0.0, 0.72)) : 0
  if (feed >= 1) return

  const cw = 132
  const ch = 40
  const floatY = shredding ? 0 : Math.sin(nowSec * 2.6) * 2.5
  const yTop = 18 + floatY + feed * (SHR.slotY - 14)
  const xLeft = SHR.cx - cw / 2

  k.save()
  // 进纸口以上裁切，模拟卡片真的被吸进缝里
  k.beginPath()
  k.rect(0, 0, W, SHR.slotY + 1)
  k.clip()

  k.save()
  k.shadowColor = 'rgba(28,35,51,0.22)'
  k.shadowBlur = 10
  k.shadowOffsetY = 4
  rr(k, xLeft, yTop, cw, ch, 8)
  k.fillStyle = '#FFFFFF'
  k.fill()
  k.restore()

  rr(k, xLeft, yTop, cw, ch, 8)
  k.strokeStyle = 'rgba(28,35,51,0.14)'
  k.lineWidth = 1
  k.stroke()

  // 文件色带图标
  rr(k, xLeft + 10, yTop + 10, 22, 20, 4)
  k.fillStyle = props.accentColor
  k.fill()
  k.fillStyle = '#FFFFFF'
  k.font = `800 7px ${SANS}`
  k.textAlign = 'center'
  k.textBaseline = 'middle'
  k.fillText(props.tag.slice(0, 4), xLeft + 21, yTop + 20.5)

  // 文件名
  k.fillStyle = '#1C2333'
  k.font = `700 11px ${SANS}`
  k.textAlign = 'left'
  k.textBaseline = 'middle'
  const txt = props.fileName.length > 9 ? `${props.fileName.slice(0, 9)}…` : props.fileName
  k.fillText(txt, xLeft + 38, yTop + 20.5)
  k.restore()
}

function drawStrips(k: CanvasRenderingContext2D, u: number, ox: number, oy: number) {
  if (!shredding) return
  const { x: wx, y: wy, w: ww, h: wh, r } = WINB
  k.save()
  rr(k, wx + ox, wy + oy, ww, wh, r)
  k.clip()
  k.lineCap = 'round'
  k.lineJoin = 'round'
  const top = SHR.faceBot + oy

  for (const s of STRIPS) {
    const d = u - s.tb
    if (d <= 0 || d > EXT + FALL) continue
    const grow = clamp(d / EXT)
    const fall = Math.max(0, d - EXT)
    const L = s.len * eOut(grow)
    const y0 = top + 0.5 * 120 * fall * fall + 18 * fall
    const x0 = s.x + ox + s.drift * fall
    const bend = s.curl * (0.15 + 1.6 * fall)
    const a = 1 - P(fall, FALL * 0.55, FALL)
    if (a <= 0 || L < 1) continue

    const seg = 9
    const dl = L / seg
    let x = x0
    let y = y0
    let ang = Math.PI / 2
    const pts: Array<[number, number]> = [[x, y]]
    for (let j = 0; j < seg; j++) {
      ang += ((bend * dl) / 22) * (0.4 + j / seg)
      x += Math.cos(ang) * dl
      y += Math.sin(ang) * dl
      pts.push([x, y])
    }

    k.globalAlpha = a
    k.strokeStyle = 'rgba(150,160,180,0.9)'
    k.lineWidth = 3.2
    k.beginPath()
    pts.forEach((p, j) => (j ? k.lineTo(p[0] + 0.7, p[1] + 0.5) : k.moveTo(p[0] + 0.7, p[1] + 0.5)))
    k.stroke()

    k.strokeStyle = s.isTint ? props.accentColor : '#F6F8FC'
    k.lineWidth = 2.6
    k.beginPath()
    pts.forEach((p, j) => (j ? k.lineTo(p[0], p[1]) : k.moveTo(p[0], p[1])))
    k.stroke()
  }
  k.globalAlpha = 1
  k.restore()
}

function render(nowMs: number) {
  const canvas = canvasRef.value
  if (!canvas) {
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

  const u = shredding ? (nowMs - shredStartMs) / 1000 : 0
  const env = shredding ? P(u, 0, 0.1) * (1 - P(u, 1.05, 1.3)) : 0
  const ox = env * 1.1 * Math.sin(u * 95)
  const oy = env * 0.6 * Math.sin(u * 71 + 1.3)

  // 地面接触影
  k.save()
  k.translate(SHR.cx, SHR.binBot + 3)
  k.scale(1, 0.09)
  const sh = k.createRadialGradient(0, 0, 0, 0, 0, 96)
  sh.addColorStop(0, 'rgba(20,26,40,0.38)')
  sh.addColorStop(1, 'rgba(20,26,40,0)')
  k.fillStyle = sh
  k.beginPath()
  k.arc(0, 0, 96, 0, TAU)
  k.fill()
  k.restore()

  drawCard(k, u, nowMs / 1000)
  drawBin(k, ox, oy)
  drawStrips(k, u, ox, oy)
  drawGlass(k, ox, oy)
  drawHead(k, ox, oy, u)

  if (shredding && u >= 1.45 && !doneFired) {
    doneFired = true
    emit('done')
  }

  rafId = requestAnimationFrame(render)
}

function startShred() {
  shredding = true
  doneFired = false
  shredStartMs = performance.now()
}

function reset() {
  shredding = false
  doneFired = false
}

onMounted(() => {
  rafId = requestAnimationFrame(render)
})

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
})

defineExpose({ startShred, reset })
</script>

<template>
  <div class="flex flex-col items-center justify-center rounded-xl bg-paper/75 py-1.5 select-none">
    <canvas ref="canvasRef" :style="{ width: `${W}px`, height: `${H}px` }" class="block" />
  </div>
</template>
