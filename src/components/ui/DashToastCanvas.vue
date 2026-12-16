<script setup lang="ts">
// Motion Prompt #1-271 · MIT License (c) 2026 Justin Finkelman · https://github.com/finktheartist/sakuga-vfx
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { ToastItem, ToastType } from '@/composables/useToast'

const props = defineProps<{
  item: ToastItem
}>()

const emit = defineEmits<{
  dismiss: [id: number]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)

interface ThemeSpec {
  iconBg: string
  shadow: string
  sfxText: string
  sfxFill: string
  accent: string
  shardColor: string
}

const THEME_MAP: Record<ToastType, ThemeSpec> = {
  success: {
    iconBg: '#16a34a',
    shadow: 'rgba(139, 124, 214, 0.34)',
    sfxText: '嗖！',
    sfxFill: '#16a34a',
    accent: '#22c55e',
    shardColor: '#4ade80'
  },
  error: {
    iconBg: '#dc2626',
    shadow: 'rgba(220, 38, 38, 0.28)',
    sfxText: '铛！',
    sfxFill: '#dc2626',
    accent: '#ef4444',
    shardColor: '#f87171'
  },
  warning: {
    iconBg: '#d97706',
    shadow: 'rgba(217, 119, 6, 0.28)',
    sfxText: '叮！',
    sfxFill: '#d97706',
    accent: '#f59e0b',
    shardColor: '#fbbf24'
  },
  info: {
    iconBg: '#2563eb',
    shadow: 'rgba(139, 124, 214, 0.36)',
    sfxText: '咻！',
    sfxFill: '#2563eb',
    accent: '#3b82f6',
    shardColor: '#60a5fa'
  }
}

const theme = computed(() => THEME_MAP[props.item.type] ?? THEME_MAP.info)

// 布局几何尺寸（紧贴 Toast 与特效所需最小外接矩形）
const TH = 50
const CORNER_R = 15
const ICON_R = 14
const PAD_LEFT = 86
const PAD_RIGHT = 136
const PAD_TOP = 54
const PAD_BOTTOM = 28

const FONT_MSG = '700 13.5px "Inter", "PingFang SC", "Microsoft YaHei", sans-serif'

// 模块级复用离屏测量上下文，避免重复 createElement('canvas')
let sharedMeasureCtx: CanvasRenderingContext2D | null = null
function getMeasureCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null
  if (!sharedMeasureCtx) {
    sharedMeasureCtx = document.createElement('canvas').getContext('2d')
  }
  return sharedMeasureCtx
}

function measureToastLayout(message: string): { cardW: number; displayText: string } {
  const minW = 236
  const maxW = 420
  const horizontalOverhead = 96
  const maxTextW = maxW - horizontalOverhead

  const probe = getMeasureCtx()
  if (!probe) {
    const est = Math.min(maxW, Math.max(minW, message.length * 13 + horizontalOverhead))
    return { cardW: est, displayText: message }
  }
  probe.font = FONT_MSG
  const clean = (message || '').replace(/\s+/g, ' ').trim()
  const fullW = probe.measureText(clean).width

  if (fullW <= maxTextW) {
    return {
      cardW: Math.max(minW, Math.ceil(fullW + horizontalOverhead)),
      displayText: clean
    }
  }

  let lo = 0
  let hi = clean.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    const candidate = `${clean.slice(0, mid)}…`
    if (probe.measureText(candidate).width <= maxTextW) {
      lo = mid
    } else {
      hi = mid - 1
    }
  }
  return {
    cardW: maxW,
    displayText: `${clean.slice(0, Math.max(1, lo))}…`
  }
}

const layout = computed(() => measureToastLayout(props.item.message))
const cardW = computed(() => layout.value.cardW)
const canvasW = computed(() => cardW.value + PAD_LEFT + PAD_RIGHT)
const canvasH = TH + PAD_TOP + PAD_BOTTOM

// 停留时长 STAY（默认 ~2.6s，按文案长度增至 3.2s）
const staySeconds = computed(() => {
  if (props.item.duration && props.item.duration > 0) {
    return Math.max(1.8, Math.min(5.0, props.item.duration / 1000))
  }
  const len = (props.item.message || '').length
  return Math.min(3.2, 2.6 + Math.max(0, len - 12) * 0.03)
})

// ============================================================================
// 预计算弹簧轨迹表（启动/模块初始化时一次性采样，每帧 O(1) 线性插值零积分）
// ============================================================================

const TRACK_STEP = 1 / 240

interface PrecomputedTrack {
  xs: Float32Array
  vs: Float32Array
  count: number
  settleTime: number
}

interface TrackSample {
  x: number
  v: number
}

function buildSpringTrack(
  x0: number,
  v0: number,
  target: number,
  k: number,
  d: number,
  maxTime: number,
  minClamp?: number
): PrecomputedTrack {
  const count = Math.ceil(maxTime / TRACK_STEP) + 1
  const xs = new Float32Array(count)
  const vs = new Float32Array(count)
  let x = x0
  let v = v0
  let crossed = false
  let settleTime = maxTime

  for (let i = 0; i < count; i++) {
    const clampedX = minClamp !== undefined ? Math.max(minClamp, x) : x
    xs[i] = clampedX
    vs[i] = v
    if (!crossed && i > 0 && xs[i - 1] > target && xs[i] <= target) {
      crossed = true
    }
    if (crossed && settleTime === maxTime && Math.abs(x - target) < 0.6 && Math.abs(v) < 8) {
      settleTime = i * TRACK_STEP
    }
    const a = (target - x) * k - v * d
    v += a * TRACK_STEP
    x += v * TRACK_STEP
  }

  return { xs, vs, count, settleTime }
}

// 从右侧 +280px 以 -1000px/s 向左冲向 0（向左过冲最多 -38px 后回弹到位）
const ENTER_TRACK = buildSpringTrack(280, -1000, 0, 280, 18.2, 1.4, -38)
// 退出时缩放弹簧（1 -> 0）
const EXIT_SCALE_TRACK = buildSpringTrack(1, 0, 0, 500, 26, 0.8)

function sampleTrack(trackData: PrecomputedTrack, t: number, out: TrackSample) {
  if (t <= 0) {
    out.x = trackData.xs[0]
    out.v = trackData.vs[0]
    return
  }
  const f = t / TRACK_STEP
  const idx = Math.floor(f)
  if (idx >= trackData.count - 1) {
    out.x = trackData.xs[trackData.count - 1]
    out.v = trackData.vs[trackData.count - 1]
    return
  }
  const frac = f - idx
  out.x = trackData.xs[idx] + (trackData.xs[idx + 1] - trackData.xs[idx]) * frac
  out.v = trackData.vs[idx] + (trackData.vs[idx + 1] - trackData.vs[idx]) * frac
}

// ============================================================================
// 模块级缓存网点 Tile（绝不每帧 createElement / createPattern）
// ============================================================================

const halftoneTileCache = new Map<string, HTMLCanvasElement>()

function getHalftoneTile(color: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const cached = halftoneTileCache.get(color)
  if (cached) return cached
  const tile = document.createElement('canvas')
  tile.width = 6
  tile.height = 6
  const tc = tile.getContext('2d')
  if (!tc) return null
  tc.fillStyle = color
  tc.fillRect(0, 0, 6, 6)
  tc.fillStyle = 'rgba(255, 255, 255, 0.34)'
  tc.beginPath()
  tc.arc(1.8, 1.8, 1.15, 0, Math.PI * 2)
  tc.arc(4.8, 4.8, 0.95, 0, Math.PI * 2)
  tc.fill()
  halftoneTileCache.set(color, tile)
  return tile
}

// ============================================================================
// 作画特效粒子系统（镜像为从右往左冲）
// ============================================================================

interface EffectItem {
  age: number
  life: number
  draw: (ctx: CanvasRenderingContext2D, t: number, dt: number) => void
}

function createEffectTrack() {
  const list: EffectItem[] = []
  return {
    add(life: number, draw: (ctx: CanvasRenderingContext2D, t: number, dt: number) => void) {
      list.push({ age: 0, life, draw })
    },
    step(ctx: CanvasRenderingContext2D, dt: number) {
      for (let i = list.length - 1; i >= 0; i--) {
        const ef = list[i]
        ef.age += dt
        if (ef.age >= ef.life) {
          list.splice(i, 1)
          continue
        }
        const t = Math.min(1, ef.age / ef.life)
        ef.draw(ctx, t, dt)
      }
    },
    get activeCount() {
      return list.length
    }
  }
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
}

function createEmitter(fx: ReturnType<typeof createEffectTrack>, getSfxFill: () => CanvasPattern | string) {
  function lines(
    x: number,
    y: number,
    opts: {
      count: number
      /** 0 表示向右 (+x) 射出，-1 表示向左 (-x) 射出 */
      dir?: number
      spreadY?: number
      minLen?: number
      maxLen?: number
      speed?: number
      color?: string
      lineWidth?: number
      life?: number
    }
  ) {
    const signX = opts.dir === -1 ? -1 : 1
    const spreadY = opts.spreadY ?? 36
    const minLen = opts.minLen ?? 18
    const maxLen = opts.maxLen ?? 48
    const speed = opts.speed ?? 210
    const color = opts.color ?? '#191816'
    const lw = opts.lineWidth ?? 2.2
    const life = opts.life ?? 0.24

    for (let i = 0; i < opts.count; i++) {
      const oy = (Math.random() - 0.5) * spreadY
      const ox = (Math.random() - 0.5) * 14
      const len = minLen + Math.random() * (maxLen - minLen)
      const spd = speed * (0.75 + Math.random() * 0.55)
      const w = lw * (0.7 + Math.random() * 0.5)
      let px = x + ox
      const py = y + oy
      fx.add(life * (0.8 + Math.random() * 0.4), (ctx, t, dt) => {
        px += signX * spd * dt
        const curLen = len * (1 - t * 0.72)
        ctx.save()
        ctx.globalAlpha = Math.max(0, 1 - t)
        ctx.strokeStyle = color
        ctx.lineWidth = w * (1 - t * 0.4)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.lineTo(px + signX * curLen, py)
        ctx.stroke()
        ctx.restore()
      })
    }
  }

  function puff(
    x: number,
    y: number,
    opts: {
      count?: number
      radius?: number
      vx?: number
      vy?: number
      spread?: number
      color?: string
      stroke?: string
      life?: number
    } = {}
  ) {
    const count = opts.count ?? 3
    const baseR = opts.radius ?? 9
    const color = opts.color ?? '#f5f1e8'
    const stroke = opts.stroke ?? '#191816'
    const life = opts.life ?? 0.42
    const spread = opts.spread ?? 24

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.9
      const vx = (opts.vx ?? 0) + Math.cos(angle) * (18 + Math.random() * 28)
      const vy = (opts.vy ?? -18) + Math.sin(angle) * (14 + Math.random() * 22)
      let px = x + (Math.random() - 0.5) * spread
      let py = y + (Math.random() - 0.5) * (spread * 0.4)
      const r0 = baseR * (0.75 + Math.random() * 0.55)

      fx.add(life * (0.85 + Math.random() * 0.3), (ctx, t, dt) => {
        px += vx * dt * (1 - t * 0.6)
        py += vy * dt * (1 - t * 0.6)
        const rad = r0 * (0.55 + Math.sin(t * Math.PI * 0.75) * 0.85) * (1 - t * 0.35)
        if (rad <= 0.4) return
        ctx.save()
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.92)
        ctx.fillStyle = color
        ctx.strokeStyle = stroke
        ctx.lineWidth = 1.8
        ctx.beginPath()
        ctx.arc(px, py, rad, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      })
    }
  }

  function shards(
    x: number,
    y: number,
    opts: {
      count?: number
      dir?: number
      color?: string
      stroke?: string
      life?: number
    } = {}
  ) {
    const count = opts.count ?? 4
    const dir = opts.dir ?? 1
    const color = opts.color ?? '#4ade80'
    const stroke = opts.stroke ?? '#191816'
    const life = opts.life ?? 0.46

    for (let i = 0; i < count; i++) {
      let px = x + (Math.random() - 0.5) * 20
      let py = y + (Math.random() - 0.5) * 14
      const vx = dir * (42 + Math.random() * 125)
      let vy = -65 - Math.random() * 90
      let rot = Math.random() * Math.PI * 2
      const vrot = (Math.random() - 0.5) * 16
      const sz = 4.2 + Math.random() * 3.4

      fx.add(life * (0.85 + Math.random() * 0.3), (ctx, t, dt) => {
        vy += 320 * dt
        px += vx * dt
        py += vy * dt
        rot += vrot * dt
        const sc = 1 - t * 0.6
        ctx.save()
        ctx.translate(px, py)
        ctx.rotate(rot)
        ctx.scale(sc, sc)
        ctx.globalAlpha = Math.max(0, 1 - t)
        ctx.fillStyle = color
        ctx.strokeStyle = stroke
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.moveTo(0, -sz)
        ctx.lineTo(sz * 0.82, sz * 0.25)
        ctx.lineTo(-sz * 0.72, sz * 0.85)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      })
    }
  }

  function ticks(
    x: number,
    y: number,
    opts: {
      count?: number
      dir?: number
      color?: string
      life?: number
    } = {}
  ) {
    const count = opts.count ?? 2
    const dir = opts.dir ?? -1
    const color = opts.color ?? '#191816'
    const life = opts.life ?? 0.28

    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const baseAngle = dir < 0 ? Math.PI + (side < 0 ? 0.52 : -0.46) : side < 0 ? -0.55 : 0.45
      const ox = x + dir * 4
      const oy = y + side * 12

      fx.add(life, (ctx, t) => {
        const dist = 6 + 18 * (1 - Math.pow(1 - t, 3))
        const len = 10 * (1 - t * 0.55)
        ctx.save()
        ctx.translate(ox + Math.cos(baseAngle) * dist, oy + Math.sin(baseAngle) * dist)
        ctx.rotate(baseAngle)
        ctx.globalAlpha = Math.max(0, 1 - t)
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.moveTo(len, 0)
        ctx.lineTo(-len * 0.4, -3.2 * (1 - t * 0.5))
        ctx.lineTo(-len * 0.4, 3.2 * (1 - t * 0.5))
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      })
    }
  }

  function wob(
    x: number,
    y: number,
    opts: {
      r?: number
      dir?: number
      color?: string
      life?: number
    } = {}
  ) {
    const r = opts.r ?? 20
    const dir = opts.dir ?? -1
    const color = opts.color ?? '#191816'
    const life = opts.life ?? 0.34
    const startAng = dir < 0 ? Math.PI - 0.58 : -0.58
    const endAng = dir < 0 ? Math.PI + 0.58 : 0.58

    fx.add(life, (ctx, t) => {
      const wave = Math.sin(t * Math.PI * 5) * 2.5 * (1 - t) * dir
      ctx.save()
      ctx.translate(x + wave, y)
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.85)
      ctx.strokeStyle = color
      ctx.lineWidth = 2.2 * (1 - t * 0.35)
      ctx.lineCap = 'round'
      for (let i = 0; i < 2; i++) {
        const rrArc = r + i * 7 + t * 5
        ctx.beginPath()
        ctx.arc(0, 0, rrArc, startAng, endAng)
        ctx.stroke()
      }
      ctx.restore()
    })
  }

  function sfx(
    text: string,
    x: number,
    y: number,
    opts: {
      width?: number
      rot?: number
      dotted?: boolean
      color?: string
      stroke?: string
      life?: number
    } = {}
  ) {
    const width = opts.width ?? 110
    const rot = opts.rot ?? -0.08
    const dotted = opts.dotted ?? true
    const color = opts.color ?? '#16a34a'
    const stroke = opts.stroke ?? '#191816'
    const life = opts.life ?? 0.82

    fx.add(life, (ctx, t) => {
      const drop = t < 0.22 ? 1 - Math.pow(1 - t / 0.22, 3) : 1
      const yOffset = -20 * (1 - drop) - (t > 0.62 ? ((t - 0.62) / 0.38) * 6 : 0)
      const sc =
        t < 0.16
          ? 0.55 + (t / 0.16) * 0.62
          : t < 0.32
            ? 1.17 - ((t - 0.16) / 0.16) * 0.17
            : 1
      const alpha = t > 0.68 ? Math.max(0, 1 - (t - 0.68) / 0.32) : 1

      ctx.save()
      ctx.translate(x, y + yOffset)
      ctx.rotate(rot)
      ctx.scale(sc, sc)
      ctx.globalAlpha = alpha
      ctx.font = '900 24px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'

      ctx.lineJoin = 'round'
      ctx.lineWidth = 6.5
      ctx.strokeStyle = '#ffffff'
      ctx.strokeText(text, 0, 0, width)

      ctx.lineWidth = 3.2
      ctx.strokeStyle = stroke
      ctx.strokeText(text, 0, 0, width)

      ctx.fillStyle = dotted ? getSfxFill() : color
      ctx.fillText(text, 0, 0, width)
      ctx.restore()
    })
  }

  return { lines, puff, shards, ticks, wob, sfx }
}

// ============================================================================
// 状态机与主循环（60fps 零每帧 DOM/Pattern 分配，静止阶段跳过重绘）
// ============================================================================

type Phase = 'enter' | 'stay' | 'exit' | 'done'

let rafId = 0
let lastTs = 0
let phase: Phase = 'enter'
let landed = false
let enterElapsed = 0
let stayElapsed = 0
let exitElapsed = 0
let exitSmokeFired = false
let hovering = false
let staticFrameDrawn = false

// 在 onMounted 时一次性缓存主题色、Canvas 上下文、dpr 与网点 Pattern
let cachedCtx: CanvasRenderingContext2D | null = null
let cachedDpr = 1
let cachedSfxPattern: CanvasPattern | string = '#16a34a'
let palette = {
  isDark: false,
  cardBg: '#fffdf9',
  strokeCol: '#191816',
  textCol: '#191816',
  closeCol: 'rgba(25, 24, 22, 0.48)',
  highlightCol: 'rgba(255,255,255,0.9)',
  inkCol: '#191816',
  dustCol: '#efe9dc',
  smokeCol: '#fffdf8'
}

const posSample: TrackSample = { x: 280, v: -1000 }
const scaleSample: TrackSample = { x: 1, v: 0 }

const fx = createEffectTrack()
const emits = createEmitter(fx, () => cachedSfxPattern)

function setHovering(val: boolean) {
  hovering = val
}

function triggerEarlyClose() {
  if (phase === 'exit' || phase === 'done') return
  phase = 'exit'
  exitElapsed = 0
  exitSmokeFired = false
  staticFrameDrawn = false
}

function drawStatusIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, type: ToastType) {
  const spec = theme.value
  ctx.save()
  ctx.fillStyle = spec.iconBg
  ctx.strokeStyle = '#191816'
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.arc(cx, cy, ICON_R, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()

  ctx.strokeStyle = '#ffffff'
  ctx.fillStyle = '#ffffff'
  ctx.lineWidth = 2.6
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (type === 'success') {
    ctx.beginPath()
    ctx.moveTo(cx - 5.5, cy + 0.4)
    ctx.lineTo(cx - 1.4, cy + 4.4)
    ctx.lineTo(cx + 6.0, cy - 4.2)
    ctx.stroke()
  } else if (type === 'error') {
    ctx.beginPath()
    ctx.moveTo(cx - 4.8, cy - 4.8)
    ctx.lineTo(cx + 4.8, cy + 4.8)
    ctx.moveTo(cx + 4.8, cy - 4.8)
    ctx.lineTo(cx - 4.8, cy + 4.8)
    ctx.stroke()
  } else if (type === 'warning') {
    ctx.beginPath()
    ctx.moveTo(cx, cy - 5.6)
    ctx.lineTo(cx, cy + 1.4)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cx, cy + 5.2, 1.45, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.arc(cx, cy - 4.8, 1.45, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(cx, cy - 1.2)
    ctx.lineTo(cx, cy + 5.4)
    ctx.stroke()
  }
  ctx.restore()
}

function drawToastCard(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const x = -w / 2
  const y = -h / 2
  const spec = theme.value

  ctx.save()
  rr(ctx, x + 5, y + 6, w, h, CORNER_R)
  ctx.fillStyle = spec.shadow
  ctx.fill()
  ctx.restore()

  ctx.save()
  rr(ctx, x, y, w, h, CORNER_R)
  ctx.fillStyle = palette.cardBg
  ctx.fill()
  ctx.lineWidth = 3.2
  ctx.strokeStyle = palette.strokeCol
  ctx.stroke()

  ctx.strokeStyle = palette.highlightCol
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x + CORNER_R, y + 3)
  ctx.lineTo(x + w - CORNER_R, y + 3)
  ctx.stroke()

  drawStatusIcon(ctx, x + 14 + ICON_R, 0, props.item.type)

  ctx.fillStyle = palette.textCol
  ctx.font = FONT_MSG
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(layout.value.displayText, x + 14 + ICON_R * 2 + 11, 0.5)

  const closeCx = x + w - 20
  ctx.strokeStyle = palette.closeCol
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(closeCx - 4, -4)
  ctx.lineTo(closeCx + 4, 4)
  ctx.moveTo(closeCx + 4, -4)
  ctx.lineTo(closeCx - 4, 4)
  ctx.stroke()
  ctx.restore()
}

function tick(now: number) {
  const ctx = cachedCtx
  if (!ctx) return
  const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 1 / 60
  lastTs = now

  const w = canvasW.value
  const h = canvasH
  const tw = cardW.value
  const restCx = PAD_LEFT + tw / 2
  const restCy = PAD_TOP + TH / 2
  const spec = theme.value

  if (phase === 'enter') {
    const prevX = posSample.x
    enterElapsed += dt
    sampleTrack(ENTER_TRACK, enterElapsed, posSample)

    // 飞行中从右边缘向右拖出速度线（dir: 0）
    if (!landed && Math.abs(posSample.v) > 120 && Math.random() < 0.8) {
      const rightEdgeX = restCx + posSample.x + tw / 2
      emits.lines(rightEdgeX, restCy, {
        count: 1,
        dir: 0,
        spreadY: TH - 10,
        minLen: 20,
        maxLen: 52,
        speed: 260,
        color: palette.inkCol,
        lineWidth: 2,
        life: 0.18
      })
    }

    // 首次越过目标点 prevX > 0 && x <= 0 触发落地爆发全套镜像特效
    if (!landed && prevX > 0 && posSample.x <= 0) {
      landed = true
      const rightEdgeX = restCx + tw / 2
      const leftEdgeX = restCx - tw / 2
      const bottomY = restCy + TH / 2

      // 1) 9 道速度线从右边缘向右射出（dir: 0）
      emits.lines(rightEdgeX - 12, restCy, {
        count: 9,
        dir: 0,
        spreadY: TH + 6,
        minLen: 24,
        maxLen: 64,
        speed: 280,
        color: palette.inkCol,
        lineWidth: 2.2,
        life: 0.26
      })
      // 2) 底部 3 团尘土沿 +x 向右扬起
      emits.puff(restCx + tw * 0.15, bottomY + 2, {
        count: 3,
        radius: 8,
        vx: 28,
        vy: -22,
        spread: tw * 0.45,
        color: palette.dustCol,
        stroke: palette.inkCol,
        life: 0.44
      })
      // 3) 4 片碎片从右边缘向右飞出
      emits.shards(rightEdgeX + 4, restCy - 4, {
        count: 4,
        dir: 1,
        color: spec.shardColor,
        stroke: palette.inkCol,
        life: 0.48
      })
      // 4) 左侧 2 道小楔
      emits.ticks(leftEdgeX - 6, restCy, {
        count: 2,
        dir: -1,
        color: palette.inkCol,
        life: 0.28
      })
      // 5) 左侧颤动弧（dir: -1）
      emits.wob(leftEdgeX - 4, restCy, {
        r: 20,
        dir: -1,
        color: palette.inkCol,
        life: 0.34
      })
      // 6) 左侧小烟团
      emits.puff(leftEdgeX - 10, restCy + 4, {
        count: 2,
        radius: 6.5,
        vx: -26,
        vy: -14,
        spread: 8,
        color: palette.smokeCol,
        stroke: palette.inkCol,
        life: 0.38
      })
      // 7) Toast 左上方/正上方网点拟声字
      emits.sfx(spec.sfxText, restCx - tw * 0.16, restCy - TH / 2 - 20, {
        width: 110,
        rot: -0.08,
        dotted: true,
        color: spec.sfxFill,
        stroke: palette.inkCol,
        life: 0.85
      })
    }

    if (landed && enterElapsed >= ENTER_TRACK.settleTime) {
      posSample.x = 0
      posSample.v = 0
      phase = 'stay'
      stayElapsed = 0
      staticFrameDrawn = false
    }
  } else if (phase === 'stay') {
    if (!hovering) {
      stayElapsed += dt
    }
    if (stayElapsed >= staySeconds.value) {
      phase = 'exit'
      exitElapsed = 0
      exitSmokeFired = false
      staticFrameDrawn = false
    } else if (fx.activeCount === 0 && staticFrameDrawn) {
      // 入场与全部粒子已结束且静止帧已绘制：跳过 clearRect 与重绘，零绘制开销
      rafId = requestAnimationFrame(tick)
      return
    }
  } else if (phase === 'exit') {
    exitElapsed += dt
    sampleTrack(EXIT_SCALE_TRACK, exitElapsed, scaleSample)
    if (!exitSmokeFired && scaleSample.x < 0.38) {
      exitSmokeFired = true
      emits.puff(restCx, restCy, {
        count: 4,
        radius: 8.5,
        vx: 0,
        vy: -12,
        spread: 18,
        color: palette.smokeCol,
        stroke: palette.inkCol,
        life: 0.36
      })
    }
    if ((exitElapsed > 0.45 && scaleSample.x < 0.02 && fx.activeCount === 0) || exitElapsed > 0.72) {
      phase = 'done'
      emit('dismiss', props.item.id)
      return
    }
  }

  ctx.setTransform(cachedDpr, 0, 0, cachedDpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  const sc = phase === 'exit' ? Math.max(0, scaleSample.x) : 1
  if (sc > 0.015) {
    const st = 1 + Math.min(1.5, Math.abs(posSample.v) * 0.0017)
    const sx = st * sc
    const sy = (1 / Math.sqrt(st)) * sc

    ctx.save()
    ctx.translate(restCx + posSample.x, restCy)
    ctx.scale(sx, sy)
    drawToastCard(ctx, tw, TH)
    ctx.restore()
  }

  fx.step(ctx, dt)

  if (phase === 'stay' && fx.activeCount === 0) {
    staticFrameDrawn = true
  }

  rafId = requestAnimationFrame(tick)
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return

  // 启动时一次性读取主题色并缓存，绝不在高频帧里查询 DOM/样式
  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  palette = {
    isDark,
    cardBg: isDark ? '#211f1b' : '#fffdf9',
    strokeCol: isDark ? '#e8dfd1' : '#191816',
    textCol: isDark ? '#f5efe4' : '#191816',
    closeCol: isDark ? 'rgba(245, 239, 228, 0.58)' : 'rgba(25, 24, 22, 0.48)',
    highlightCol: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.9)',
    inkCol: isDark ? '#e8dfd1' : '#191816',
    dustCol: isDark ? '#3a342c' : '#efe9dc',
    smokeCol: isDark ? '#3a342c' : '#fffdf8'
  }

  cachedDpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(canvasW.value * cachedDpr)
  canvas.height = Math.round(canvasH * cachedDpr)
  cachedCtx = canvas.getContext('2d')

  if (cachedCtx) {
    const tile = getHalftoneTile(theme.value.sfxFill)
    cachedSfxPattern = (tile && cachedCtx.createPattern(tile, 'repeat')) || theme.value.sfxFill
  }

  lastTs = 0
  rafId = requestAnimationFrame(tick)
})

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
  cachedCtx = null
})
</script>

<template>
  <div
    class="pointer-events-none relative shrink-0 select-none"
    :style="{ width: `${cardW}px`, height: `${TH + 8}px` }"
  >
    <!-- 透明高分屏 Canvas 2D 画布，紧贴 Toast 与特效所需最小外接矩形 -->
    <canvas
      ref="canvasRef"
      class="pointer-events-none absolute block"
      :style="{
        left: `${-PAD_LEFT}px`,
        top: `${-PAD_TOP}px`,
        width: `${canvasW}px`,
        height: `${canvasH}px`
      }"
    />

    <!-- 与卡片本体对齐的透明交互热区：悬停暂停、点击卡片或 ✕ 立即触发收起冒烟 -->
    <button
      type="button"
      class="pointer-events-auto absolute top-0 left-0 cursor-pointer rounded-[15px] bg-transparent focus:outline-none"
      :style="{ width: `${cardW}px`, height: `${TH}px` }"
      :title="item.message"
      :aria-label="`关闭通知：${item.message}`"
      @mouseenter="setHovering(true)"
      @mouseleave="setHovering(false)"
      @click="triggerEarlyClose"
    />
  </div>
</template>
