<script setup lang="ts">
/**
 * 1:1 移植自「小程序-AIV3」components/sk-lanyard/sk-lanyard.js
 * 挂绳识别证（Lanyard Badge）Canvas 2D + Verlet 物理组件
 * - 5 节仅抗拉伸 Verlet 粒子链：拖拽时降低刚度 (0.28) 允许全视口弹性拉长，松手恢复 1.0 回弹并钟摆摆荡
 * - 零脱节连接：绳子末端粒子 = D 型金属扣环旋转枢轴，金属夹体严丝合缝咬合进卡片顶部挂孔
 * - 编织手账挂绳：投影 + 墨线外描边 + 主题强调色带 + 针脚虚线
 * - 翻面弹簧：水平甩动速度驱动垂直轴自转，scaleX = cos(flipAngle)，转过 90° 显背面大字「PASS」
 * - 全视口 Teleport Canvas（无边框限制），且拖拽松手不会误触发外层抽屉/弹窗关闭
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useThemeStore } from '@/stores/theme'

const props = withDefaults(
  defineProps<{
    name: string
    roles: string[]
    roleCode?: string
    tenantName?: string
  }>(),
  {
    roleCode: ''
  }
)

const themeStore = useThemeStore()

const SEG_COUNT = 5
const SEG_LEN = 7.2
const CARD_W = 108
const CARD_H = 130
const CLIP_DROP = 12
const HOLE_INSET = 7
const PIVOT_TO_CENTER = CLIP_DROP + CARD_H * 0.5
const BADGE_SPAN = 74
const GRAVITY = 0.42
const DAMPING = 0.945

interface Particle {
  x: number
  y: number
  ox: number
  oy: number
  pinned: boolean
}

const slotRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

let rafId = 0
let pts: Particle[] = []
let bars: Array<{ w: number; gap: number }> = []
let flipAngle = -0.45
let flipVel = 0.085
let dragging = false
let pointerId = -1
let dragOffsetX = 0
let dragOffsetY = 0
let lastPointerX = 0
let lastPointerY = 0
let dragVx = 0
let dragVy = 0
let breezePhase = Math.random() * Math.PI * 2
let nextNudgeAt = Date.now() + 3800
let suppressNextClickUntil = 0

function makeBarcode(seedStr: string) {
  const s = String(seedStr || 'SKPASS')
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  const out: Array<{ w: number; gap: number }> = []
  for (let i = 0; i < 24; i++) {
    h = Math.imul(h ^ (i * 37), 16777619)
    const w = (h >>> 0) % 3 === 0 ? 2.1 : 1.1
    const gap = ((h >>> 3) % 2) === 0 ? 1.5 : 2.3
    out.push({ w, gap })
  }
  return out
}

function drawRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.arcTo(x + w, y, x + w, y + rr, rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr)
  ctx.lineTo(x + rr, y + h)
  ctx.arcTo(x, y + h, x, y + h - rr, rr)
  ctx.lineTo(x, y + rr)
  ctx.arcTo(x, y, x + rr, y, rr)
  ctx.closePath()
}

function clipText(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const str = String(text || '')
  if (!str) return ''
  if (ctx.measureText(str).width <= maxW) return str
  let out = str
  while (out.length > 1 && ctx.measureText(out + '…').width > maxW) {
    out = out.slice(0, -1)
  }
  return out + '…'
}

/** 1:1 对齐小程序 utils/theme.js 的浅色/暗色手账色板 */
function buildPalette() {
  const dark = themeStore.isDark
  const t = dark
    ? {
        paper: '#16130f',
        card: '#211c16',
        ink: '#ebe3d5',
        ink2: '#a89c8a',
        ink3: '#7c7060',
        red: '#e07a5f',
        green: '#7fb08d',
        blue: '#7fa1cc',
        yellow: '#e8b64c'
      }
    : {
        paper: '#fbf6ea',
        card: '#fffdf7',
        ink: '#3a342c',
        ink2: '#70675b',
        ink3: '#9c9282',
        red: '#c7452a',
        green: '#517a5d',
        blue: '#55739c',
        yellow: '#e8b64c'
      }
  return {
    dark,
    paper: t.paper,
    card: t.card,
    ink: t.ink,
    ink2: t.ink2,
    ink3: t.ink3,
    red: t.red,
    green: t.green,
    blue: t.blue,
    yellow: t.yellow,
    onAccent: dark ? t.paper : t.card,
    warmBg: t.paper,
    metal: t.ink3,
    metalHi: t.card,
    metalDark: t.ink2
  }
}

function getRoleInfo() {
  const code = (props.roleCode || '').toUpperCase()
  const label = props.roles[0] || ''
  if (code.includes('PARENT') || label.includes('家长')) {
    return { pass: 'PARENT PASS', badge: label || '在册家长', accent: 'green' as const }
  }
  if (code.includes('STUDENT') || label.includes('学生') || label.includes('学员')) {
    return { pass: 'STUDENT PASS', badge: label || '在册学员', accent: 'blue' as const }
  }
  if (code.includes('ADMIN') || label.includes('管理')) {
    return { pass: 'ADMIN PASS', badge: label || '系统管理员', accent: 'red' as const }
  }
  return { pass: 'TEACHER PASS', badge: label || '在册教师', accent: 'red' as const }
}

function getAnchor() {
  const el = slotRef.value
  if (!el) return { ax: window.innerWidth - 220, ay: 84 }
  const rect = el.getBoundingClientRect()
  return {
    ax: rect.left + rect.width / 2,
    ay: rect.top + 10
  }
}

function initPhysics() {
  const { ax, ay } = getAnchor()
  const nextPts: Particle[] = []
  for (let i = 0; i <= SEG_COUNT; i++) {
    const x = ax - i * 4.2
    const y = ay + i * (SEG_LEN * 0.65)
    nextPts.push({
      x,
      y,
      ox: x - (i === 0 ? 0 : 2.4),
      oy: y + (i === 0 ? 0 : 1.0),
      pinned: i === 0
    })
  }
  const topP = nextPts[SEG_COUNT]
  nextPts.push({
    x: topP.x - 10,
    y: topP.y + BADGE_SPAN * 0.92,
    ox: topP.x - 15,
    oy: topP.y + BADGE_SPAN * 0.92,
    pinned: false
  })
  pts = nextPts
  flipAngle = -0.45
  flipVel = 0.085
  dragging = false
  dragVx = 0
  dragVy = 0
  breezePhase = Math.random() * Math.PI * 2
  nextNudgeAt = Date.now() + 3800
}

function getBadgePose() {
  const top = pts[SEG_COUNT]
  const bot = pts[SEG_COUNT + 1]
  const dx = bot.x - top.x
  const dy = bot.y - top.y
  const len = Math.sqrt(dx * dx + dy * dy) || 1
  const ux = dx / len
  const uy = dy / len
  return {
    pivotX: top.x,
    pivotY: top.y,
    cx: top.x + ux * PIVOT_TO_CENTER,
    cy: top.y + uy * PIVOT_TO_CENTER,
    tilt: Math.atan2(-ux, uy)
  }
}

function hitTestBadge(px: number, py: number) {
  if (pts.length < SEG_COUNT + 2) return false
  const pose = getBadgePose()
  const dx = px - pose.cx
  const dy = py - pose.cy
  const cos = Math.cos(-pose.tilt)
  const sin = Math.sin(-pose.tilt)
  const lx = dx * cos - dy * sin
  const ly = dx * sin + dy * cos
  return Math.abs(lx) <= CARD_W / 2 + 14 && Math.abs(ly) <= CARD_H / 2 + 18
}

function stepPhysics() {
  if (pts.length < SEG_COUNT + 2) return
  const { ax, ay } = getAnchor()
  const topIdx = SEG_COUNT
  const botIdx = SEG_COUNT + 1

  // 1. 静置状态微风呼吸 + 每 3.6~5.6s 一次轻拂侧转
  const now = Date.now()
  if (!dragging) {
    const tSec = now * 0.001 + breezePhase
    const breezeX = Math.sin(tSec * 1.35) * 0.052 + Math.sin(tSec * 2.25) * 0.024
    pts[botIdx].x += breezeX
    flipVel += Math.cos(tSec * 1.15) * 0.0022

    if (now >= nextNudgeAt) {
      const vxBot = pts[botIdx].x - pts[botIdx].ox
      if (Math.abs(vxBot) < 0.85) {
        const dir = Math.random() > 0.5 ? 1 : -1
        pts[botIdx].ox -= dir * (1.25 + Math.random() * 0.85)
        flipVel += dir * (0.055 + Math.random() * 0.03)
      }
      nextNudgeAt = now + 3600 + Math.random() * 2000
    }
  }

  // 2. Verlet 积分
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i]
    if (dragging && i === botIdx) continue
    const vx = (p.x - p.ox) * DAMPING
    const vy = (p.y - p.oy) * DAMPING
    p.ox = p.x
    p.oy = p.y
    p.x += vx
    p.y += vy + (i === botIdx ? GRAVITY * 1.1 : GRAVITY)
  }

  // 3. 距离约束求解（拖拽时柔性弹性拉长，松手后恢复完整抗拉伸刚度）
  const ropeStiff = dragging ? 0.28 : 1.0
  const iters = dragging ? 6 : 10

  for (let iter = 0; iter < iters; iter++) {
    pts[0].x = ax
    pts[0].y = ay

    for (let i = 0; i < SEG_COUNT; i++) {
      const a = pts[i]
      const b = pts[i + 1]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const dist = Math.sqrt(dx * dx + dy * dy) || 0.0001
      if (dist > SEG_LEN) {
        const diff = ((dist - SEG_LEN) / dist) * ropeStiff
        if (a.pinned) {
          b.x -= dx * diff
          b.y -= dy * diff
        } else {
          a.x += dx * diff * 0.5
          a.y += dy * diff * 0.5
          b.x -= dx * diff * 0.5
          b.y -= dy * diff * 0.5
        }
      }
    }

    // 证件刚体（topIdx ↔ botIdx 永远保持精确长度 BADGE_SPAN）
    const ta = pts[topIdx]
    const tb = pts[botIdx]
    const bdx = tb.x - ta.x
    const bdy = tb.y - ta.y
    const bdist = Math.sqrt(bdx * bdx + bdy * bdy) || 0.0001
    const bdiff = (bdist - BADGE_SPAN) / bdist
    if (dragging) {
      ta.x += bdx * bdiff
      ta.y += bdy * bdiff
    } else {
      ta.x += bdx * bdiff * 0.45
      ta.y += bdy * bdiff * 0.45
      tb.x -= bdx * bdiff * 0.55
      tb.y -= bdy * bdiff * 0.55
    }
  }

  // 4. 翻面弹簧（水平速度驱动垂直轴旋转，scaleX = cos(flipAngle)）
  const horizV = dragging ? dragVx * 0.34 : pts[botIdx].x - pts[botIdx].ox
  flipVel += horizV * 0.016
  const nearestFront = Math.round(flipAngle / (Math.PI * 2)) * Math.PI * 2
  const springForce = (nearestFront - flipAngle) * 0.026
  flipVel = (flipVel + springForce) * 0.92
  flipAngle += flipVel
  if (dragging) {
    dragVx *= 0.72
  }
}

function render() {
  const canvas = canvasRef.value
  if (!canvas || pts.length < SEG_COUNT + 2) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr)) {
    canvas.width = Math.round(vw * dpr)
    canvas.height = Math.round(vh * dpr)
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, vw, vh)

  const pal = buildPalette()
  const roleInfo = getRoleInfo()
  const accent = pal[roleInfo.accent] || pal.red
  const pose = getBadgePose()

  // ── 1. 绘制编织挂绳（二次贝塞尔平滑曲线直连扣环中心） ──
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const traceRope = (ox: number, oy: number) => {
    ctx.beginPath()
    ctx.moveTo(pts[0].x + ox, pts[0].y + oy)
    for (let i = 1; i < SEG_COUNT; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5 + ox
      const my = (pts[i].y + pts[i + 1].y) * 0.5 + oy
      ctx.quadraticCurveTo(pts[i].x + ox, pts[i].y + oy, mx, my)
    }
    ctx.lineTo(pts[SEG_COUNT].x + ox, pts[SEG_COUNT].y + oy)
  }

  // 挂绳投影
  ctx.save()
  ctx.globalAlpha = pal.dark ? 0.3 : 0.14
  traceRope(1.8, 1.5)
  ctx.strokeStyle = pal.ink
  ctx.lineWidth = 7.5
  ctx.stroke()
  ctx.restore()

  // 挂绳外描边
  traceRope(0, 0)
  ctx.strokeStyle = pal.ink
  ctx.lineWidth = 7.5
  ctx.stroke()

  // 挂绳主色带
  traceRope(0, 0)
  ctx.strokeStyle = accent
  ctx.lineWidth = 4.8
  ctx.stroke()

  // 挂绳针脚虚线
  ctx.save()
  ctx.setLineDash([2.5, 3])
  traceRope(0, 0)
  ctx.strokeStyle = pal.onAccent
  ctx.globalAlpha = 0.65
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()

  // 顶部质感黄铜金属钉（同小程序，将挂绳稳稳钉在墙面上）
  const pinX = pts[0].x
  const pinY = pts[0].y
  ctx.save()
  // 1) 钉帽柔和投影
  ctx.beginPath()
  ctx.arc(pinX + 1.4, pinY + 2.2, 8.2, 0, Math.PI * 2)
  ctx.fillStyle = pal.dark ? 'rgba(0,0,0,0.52)' : 'rgba(25,24,22,0.22)'
  ctx.fill()
  // 2) 外圈金属底托（拉丝黄铜渐变）
  const rimGrad = ctx.createRadialGradient(pinX - 2.4, pinY - 2.4, 1.2, pinX, pinY, 8.2)
  rimGrad.addColorStop(0, '#f8e6bd')
  rimGrad.addColorStop(0.42, '#cfa052')
  rimGrad.addColorStop(0.82, '#8b6226')
  rimGrad.addColorStop(1, '#5a3d14')
  ctx.beginPath()
  ctx.arc(pinX, pinY, 8.0, 0, Math.PI * 2)
  ctx.fillStyle = rimGrad
  ctx.fill()
  ctx.lineWidth = 1.1
  ctx.strokeStyle = pal.dark ? 'rgba(255,240,210,0.35)' : 'rgba(58,42,20,0.45)'
  ctx.stroke()
  // 3) 内圈抛光倒角高光环
  const capGrad = ctx.createRadialGradient(pinX - 1.8, pinY - 2.0, 0.6, pinX, pinY, 5.4)
  capGrad.addColorStop(0, '#fff7e0')
  capGrad.addColorStop(0.55, '#dfb56b')
  capGrad.addColorStop(1, '#9c7131')
  ctx.beginPath()
  ctx.arc(pinX, pinY, 5.2, 0, Math.PI * 2)
  ctx.fillStyle = capGrad
  ctx.fill()
  // 4) 顶部镜面点高光
  ctx.beginPath()
  ctx.ellipse(pinX - 2.1, pinY - 2.2, 2.0, 1.2, -0.55, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  ctx.fill()
  // 5) 中心微凹压痕
  ctx.beginPath()
  ctx.arc(pinX + 0.3, pinY + 0.4, 1.2, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(72,46,14,0.35)'
  ctx.fill()
  ctx.restore()
  ctx.restore()

  // ── 2. 以扣环中心为旋转原点绘制金属夹与卡片 ──
  const cosA = Math.cos(flipAngle)
  const isBack = cosA < 0
  const sx = Math.max(0.06, Math.abs(cosA))
  const hw = CARD_W / 2
  const cardTopY = CLIP_DROP

  ctx.save()
  ctx.translate(pose.pivotX, pose.pivotY)
  ctx.rotate(pose.tilt)

  // 卡片偏移硬投影
  ctx.save()
  ctx.scale(sx, 1)
  ctx.globalAlpha = pal.dark ? 0.34 : 0.16
  drawRoundRect(ctx, -hw + 3, cardTopY + 3.5, CARD_W, CARD_H, 9)
  ctx.fillStyle = pal.ink
  ctx.fill()
  ctx.restore()

  // 卡片翻转主体
  ctx.save()
  ctx.scale(sx, 1)

  drawRoundRect(ctx, -hw, cardTopY, CARD_W, CARD_H, 9)
  ctx.fillStyle = isBack ? pal.warmBg : pal.card
  ctx.fill()
  ctx.lineWidth = 1.8
  ctx.strokeStyle = pal.ink
  ctx.stroke()

  ctx.save()
  drawRoundRect(ctx, -hw + 1, cardTopY + 1, CARD_W - 2, CARD_H - 2, 8)
  ctx.clip()

  // 顶部身份色带
  ctx.fillStyle = accent
  ctx.fillRect(-hw, cardTopY, CARD_W, 28)
  ctx.fillStyle = pal.ink
  ctx.fillRect(-hw, cardTopY + 28, CARD_W, 1.4)

  if (!isBack) {
    // ═══ 正面 ═══
    ctx.fillStyle = pal.onAccent
    ctx.font = '800 7.5px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(roleInfo.pass, 0, cardTopY + 20)

    const avY = cardTopY + 54
    ctx.beginPath()
    ctx.arc(0, avY, 18, 0, Math.PI * 2)
    ctx.fillStyle = pal.warmBg
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.strokeStyle = pal.ink
    ctx.stroke()

    ctx.save()
    ctx.globalAlpha = 0.28
    ctx.beginPath()
    ctx.setLineDash([2, 2])
    ctx.arc(0, avY, 14.5, 0, Math.PI * 2)
    ctx.lineWidth = 1
    ctx.strokeStyle = pal.ink
    ctx.stroke()
    ctx.restore()

    ctx.fillStyle = pal.ink
    ctx.font = '800 17px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(props.name || '教').slice(0, 1), 0, avY + 1)

    ctx.fillStyle = pal.ink
    ctx.font = '800 12.5px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(clipText(ctx, props.name || '教师', CARD_W - 14), 0, cardTopY + 84)

    ctx.fillStyle = pal.ink2
    ctx.font = '700 8px sans-serif'
    ctx.fillText(clipText(ctx, roleInfo.badge, CARD_W - 14), 0, cardTopY + 97)

    ctx.save()
    ctx.globalAlpha = 0.25
    ctx.beginPath()
    ctx.setLineDash([2.5, 2.5])
    ctx.moveTo(-hw + 8, cardTopY + 106)
    ctx.lineTo(hw - 8, cardTopY + 106)
    ctx.strokeStyle = pal.ink
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.restore()

    let bx = -hw + 14
    const barTop = cardTopY + 111
    const barH = 13
    ctx.fillStyle = pal.ink
    for (let i = 0; i < bars.length; i++) {
      if (bx + bars[i].w > hw - 13) break
      ctx.fillRect(bx, barTop, bars[i].w, barH)
      bx += bars[i].w + bars[i].gap
    }
  } else {
    // ═══ 背面（大字 PASS） ═══
    ctx.fillStyle = pal.onAccent
    ctx.font = '800 7px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('ARCHIVE · VERIFIED', 0, cardTopY + 20)

    ctx.save()
    ctx.globalAlpha = 0.26
    ctx.setLineDash([3, 2.5])
    drawRoundRect(ctx, -hw + 8, cardTopY + 35, CARD_W - 16, CARD_H - 43, 6)
    ctx.strokeStyle = pal.ink
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.restore()

    ctx.fillStyle = pal.ink
    ctx.font = '900 28px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('PASS', 0, cardTopY + 74)

    ctx.fillStyle = accent
    ctx.fillRect(-26, cardTopY + 90, 52, 2.8)

    ctx.fillStyle = pal.ink2
    ctx.font = '700 8.5px sans-serif'
    ctx.fillText(clipText(ctx, roleInfo.badge, CARD_W - 16), 0, cardTopY + 105)
  }

  ctx.restore()

  // 顶部穿绳挂孔
  drawRoundRect(ctx, -10, cardTopY + HOLE_INSET - 2.5, 20, 5, 2.5)
  ctx.fillStyle = pal.paper
  ctx.fill()
  ctx.lineWidth = 1.3
  ctx.strokeStyle = pal.ink
  ctx.stroke()

  ctx.restore()

  // ── 3. 金属连接件（D 型扣环套住 y=0 → 金属夹体无缝咬进挂孔） ──
  drawRoundRect(ctx, -6, -4, 12, 8, 3)
  ctx.fillStyle = pal.metal
  ctx.fill()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = pal.ink
  ctx.stroke()

  drawRoundRect(ctx, -5, 2.5, 10, cardTopY + HOLE_INSET - 1.5, 2.5)
  ctx.fillStyle = pal.metal
  ctx.fill()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = pal.ink
  ctx.stroke()

  ctx.fillStyle = pal.metalHi
  ctx.fillRect(-2.5, 4.5, 2.2, cardTopY + HOLE_INSET - 5.5)

  ctx.beginPath()
  ctx.arc(0, cardTopY + HOLE_INSET, 2.1, 0, Math.PI * 2)
  ctx.fillStyle = pal.metalDark
  ctx.fill()

  ctx.restore()
}

function loop() {
  stepPhysics()
  render()
  rafId = requestAnimationFrame(loop)
}

function onWindowPointerDown(e: PointerEvent) {
  if (!hitTestBadge(e.clientX, e.clientY)) return
  e.preventDefault()
  e.stopPropagation()
  dragging = true
  pointerId = e.pointerId
  const bot = pts[SEG_COUNT + 1]
  dragOffsetX = bot.x - e.clientX
  dragOffsetY = bot.y - e.clientY
  lastPointerX = e.clientX
  lastPointerY = e.clientY
  dragVx = 0
  dragVy = 0
  document.body.style.cursor = 'grabbing'
  document.body.style.userSelect = 'none'
}

function onWindowPointerMove(e: PointerEvent) {
  if (!dragging) {
    if (slotRef.value) {
      slotRef.value.style.cursor = hitTestBadge(e.clientX, e.clientY) ? 'grab' : 'default'
    }
    return
  }
  if (e.pointerId !== pointerId || pts.length < SEG_COUNT + 2) return
  const vx = e.clientX - lastPointerX
  const vy = e.clientY - lastPointerY
  dragVx = dragVx * 0.45 + vx * 0.55
  dragVy = dragVy * 0.45 + vy * 0.55
  lastPointerX = e.clientX
  lastPointerY = e.clientY

  const bot = pts[SEG_COUNT + 1]
  bot.ox = bot.x
  bot.oy = bot.y
  bot.x = Math.max(16, Math.min(window.innerWidth - 16, e.clientX + dragOffsetX))
  bot.y = Math.max(24, Math.min(window.innerHeight - 48, e.clientY + dragOffsetY))
}

function onWindowPointerUp(e: PointerEvent) {
  if (!dragging || e.pointerId !== pointerId) return
  dragging = false
  pointerId = -1
  suppressNextClickUntil = performance.now() + 260
  document.body.style.cursor = ''
  document.body.style.userSelect = ''

  const bot = pts[SEG_COUNT + 1]
  const throwX = Math.max(-18, Math.min(18, dragVx * 0.85))
  const throwY = Math.max(-12, Math.min(12, dragVy * 0.65))
  bot.ox = bot.x - throwX
  bot.oy = bot.y - throwY
  flipVel += throwX * 0.05
  nextNudgeAt = Date.now() + 6400
}

/** 拦截拖拽松手后紧随的合成 click，彻底防止拖到抽屉外松手时误关闭抽屉 */
function onWindowClickCapture(e: MouseEvent) {
  if (performance.now() <= suppressNextClickUntil) {
    e.preventDefault()
    e.stopPropagation()
  }
}

watch(
  () => [props.name, props.roleCode],
  () => {
    bars = makeBarcode(props.name || props.roleCode)
  },
  { immediate: true }
)

onMounted(() => {
  initPhysics()
  window.addEventListener('pointerdown', onWindowPointerDown, true)
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUp)
  window.addEventListener('pointercancel', onWindowPointerUp)
  window.addEventListener('click', onWindowClickCapture, true)
  rafId = requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
  window.removeEventListener('pointerdown', onWindowPointerDown, true)
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUp)
  window.removeEventListener('pointercancel', onWindowPointerUp)
  window.removeEventListener('click', onWindowClickCapture, true)
})
</script>

<template>
  <!-- 占位槽位（绝不设 overflow-hidden！实际 Verlet 挂绳与识别证在全视口顶层自由甩动与翻面） -->
  <div
    ref="slotRef"
    class="relative flex h-[228px] w-full flex-col items-center justify-end rounded-2xl border border-dashed border-line-weak bg-paper/65 pb-3"
  >
    <span class="pointer-events-none rounded-full bg-card/90 px-2.5 py-0.5 text-[10px] font-semibold text-ink-3 shadow-xs">
      拖拽胸牌到画面外再甩手，可弹性拉长并翻转露出背面 PASS
    </span>
  </div>

  <!-- 全视口无边框裁剪 Canvas 层：冲出抽屉边界自由拉扯 -->
  <Teleport to="body">
    <canvas
      ref="canvasRef"
      class="pointer-events-none fixed inset-0 z-[140] h-screen w-screen"
    />
  </Teleport>
</template>
