<script setup lang="ts">
/**
 * Motion Prompt #2-137 · MIT License (c) 2026 JDhruv14 · https://github.com/JDhruv14/line-art-animation
 *
 * 电线上的麻雀 / Sparrows on the wire
 * 动画演示: https://motion.sadjjk.cn/?lang=zh-Hans#2-137
 * 依赖公共代码: https://motion.sadjjk.cn/api/v1/kit/lineart.js
 *
 * 100% 逐行对齐官方 #2-137 参考实现：
 * - 完全采用官方 S=2.2、SP=0.8、Y0=36、POLE_L=26、POLE_R=219、SAG=26*L/482、DIP=1.2、PERCH=0.8；
 * - 完全采用官方 wireY 弦集中力公式、load 蹬线冲击函数、k=40/d=6 三周期预热弹簧、
 *   7 只麻雀的 BIRDS 时间表与贝塞尔飞离/飞回轨迹、perched 动作公式及 houses.ts 电线杆与变压器路径。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    /** 为 true 时画布底色透明，无缝融入页面暖纸底色 */
    transparent?: boolean
  }>(),
  {
    transparent: true
  }
)

const canvasRef = ref<HTMLCanvasElement | null>(null)

// === 公共库 lineart.js 逐行对齐 ===
const CW = 539
const CH = 208
const CYC = 6.4
const TAU = Math.PI * 2
const SIM_DT = 1 / 120
const SIM_WARM = 3

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}
const ease = (t: number) => smooth(0, 1, t)
const hash = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}
const rnd = (i: number, j = 0) => hash(i * 127.1 + j * 311.7)
const wrap = (u: number, p = CYC) => ((u % p) + p) % p
const toPath = (d: string | Path2D) => (typeof d === 'string' ? new Path2D(d) : d)

interface SpringUnit {
  type: 'spring'
  k: number
  d: number
}

function sim(units: SpringUnit[], input: (u: number) => number[]) {
  const N = Math.round(CYC / SIM_DT)
  const M = units.length
  let table: Float64Array | null = null
  const build = () => {
    const x = units.map(() => 0)
    const v = units.map(() => 0)
    table = new Float64Array(N * M)
    for (let c = 0; c < SIM_WARM; c++) {
      for (let n = 0; n < N; n++) {
        if (c === SIM_WARM - 1) {
          for (let m = 0; m < M; m++) table[n * M + m] = x[m]
        }
        const tg = input(n * SIM_DT)
        units.forEach((s, m) => {
          v[m] += (s.k * (tg[m] - x[m]) - s.d * v[m]) * SIM_DT
          x[m] += v[m] * SIM_DT
        })
      }
    }
  }
  return (u: number) => {
    if (!table) build()
    const f = wrap(u) / SIM_DT
    const i = Math.floor(f) % N
    const t = f - Math.floor(f)
    const j = (i + 1) % N
    const out: number[] = []
    for (let m = 0; m < M; m++) {
      out.push(table![i * M + m] * (1 - t) + table![j * M + m] * t)
    }
    return out
  }
}

// === 官方 #2-137 原作参数与路径（100% 逐行一致） ===
const S = 2.2
const SP = 0.8
const Y0 = 36
const DY = 112 - Y0
const POLE_L = 26
const POLE_R = 219
const XA = POLE_L + 20
const XB = POLE_R - 20
const L = XB - XA
const SAG = (26 * L) / 482
const DIP = 1.2
const PERCH = 0.8
const WIRE: SpringUnit = { type: 'spring', k: 40, d: 6 }
const HOP = 0.22
const HOP_UP = 3.2
const FLAP = Math.round((34 * CYC) / TAU)
const SPOTS = [540, 575, 610, 660, 720, 790, 850].map(
  (s) => XA + 16 + ((s - 540) / 310) * (L - 32)
)

type BirdAct = [number, 'peck' | 'turn' | 'tail'] | [number, 'hop', number]
interface BirdFly {
  off: number
  durA: number
  a: { c1: [number, number]; c2: [number, number]; p1: [number, number] }
  back: number
  durB: number
  b: { p0: [number, number]; c1: [number, number]; c2dx: number }
}
interface BirdSpec {
  dir: number
  acts: BirdAct[]
  fly?: BirdFly
  x: number
}

const BIRDS: BirdSpec[] = [
  { dir: 1, acts: [[0.8, 'peck'], [2.4, 'turn'], [3.4, 'hop', 6], [4.9, 'turn'], [5.9, 'hop', 6]], x: 0 },
  { dir: -1, acts: [[1.2, 'tail'], [2.9, 'turn'], [4.6, 'peck'], [5.8, 'turn']], x: 0 },
  {
    dir: 1,
    acts: [[0.7, 'peck']],
    fly: {
      off: 1.56,
      durA: 1.8,
      a: { c1: [12, -32], c2: [20, -28], p1: [-18, -4] },
      back: 3.7,
      durB: 2.25,
      b: { p0: [-18, 18], c1: [40, 6], c2dx: -16 }
    },
    x: 0
  },
  // 中段这只最先被惊起
  {
    dir: -1,
    acts: [[0.6, 'peck'], [6.05, 'tail']],
    fly: {
      off: 1.3,
      durA: 1.85,
      a: { c1: [20, -30], c2: [200, -27], p1: [262, -8] },
      back: 3.3,
      durB: 2.2,
      b: { p0: [262, 4], c1: [150, 8], c2dx: 18 }
    },
    x: 0
  },
  {
    dir: 1,
    acts: [[0.25, 'tail'], [1.05, 'turn']],
    fly: {
      off: 1.42,
      durA: 1.8,
      a: { c1: [-15, -26], c2: [215, -26], p1: [262, -6] },
      back: 3.5,
      durB: 2.2,
      b: { p0: [-18, 10], c1: [70, 2], c2dx: -20 }
    },
    x: 0
  },
  {
    dir: -1,
    acts: [[0.2, 'hop', 5], [1.0, 'peck']],
    fly: {
      off: 1.72,
      durA: 1.9,
      a: { c1: [-10, -28], c2: [230, -30], p1: [262, 8] },
      back: 3.85,
      durB: 2.25,
      b: { p0: [262, -6], c1: [200, 12], c2dx: 18 }
    },
    x: 0
  },
  {
    dir: -1,
    acts: [[0.4, 'hop', 5], [1.9, 'turn'], [3.0, 'hop', 5], [4.6, 'peck'], [5.6, 'turn']],
    x: 0
  }
]
BIRDS.forEach((b, i) => {
  b.x = SPOTS[i]
})

const baseY = (x: number) => {
  const v = (x - XA) / L
  return Y0 + SAG * 4 * v * (1 - v)
}

// 官方原版 wireY：一只鸟在 a 处的重量让整跨弯成两段直线（张紧的弦受集中力），跨中最深 1.2 单位、靠杆处几乎不动
const wireY = (x: number, s: number[], ax: number[]) => {
  let y = baseY(x)
  if (x <= XA || x >= XB) return y
  for (let i = 0; i < s.length; i++) {
    const a = clamp(ax[i], XA + 0.1, XB - 0.1)
    const dx = x - XA
    const da = a - XA
    y += (DIP * s[i] * (4 / L) * (dx < da ? dx * (L - da) : da * (L - dx))) / L
  }
  return y
}

// 官方原版 perched：按动作开始时刻直接计算位置与姿态
const perched = (b: BirdSpec, u: number, from: number) => {
  let x = b.x
  let dir = b.dir
  let lift = 0
  let pk = 0
  let tf = 0
  for (const act of b.acts) {
    const t = act[0]
    const kind = act[1]
    if (t < from || t > u) continue
    const e = u - t
    if (kind === 'turn') {
      dir = -dir
    } else if (kind === 'hop') {
      const dist = act[2]
      const h = e / HOP
      if (h >= 1) x += dir * dist
      else {
        x += dir * dist * ease(h)
        lift = Math.sin(Math.PI * h) * HOP_UP
      }
    } else if (kind === 'peck' && e < 0.5) {
      pk = Math.sin(Math.PI * (1 - 2 * e)) * 1.6
    } else if (kind === 'tail' && e < 1 / 3) {
      const tl = 1 - 3 * e
      tf = Math.sin(tl * 20) * 1.6 * tl
    }
  }
  return { x, dir, lift, pk, tf }
}

const bez = (p0: number[], c1: number[], c2: number[], p1: number[], s: number): [number, number] => {
  const a = 1 - s
  return [
    a * a * a * p0[0] + 3 * a * a * s * c1[0] + 3 * a * s * s * c2[0] + s * s * s * p1[0],
    a * a * a * p0[1] + 3 * a * a * s * c1[1] + 3 * a * s * s * c2[1] + s * s * s * p1[1]
  ]
}

const bezDir = (p0: number[], c1: number[], c2: number[], p1: number[], s: number) => {
  const a = 1 - s
  const dx =
    3 * a * a * (c1[0] - p0[0]) + 6 * a * s * (c2[0] - c1[0]) + 3 * s * s * (p1[0] - c2[0])
  return dx >= 0 ? 1 : -1
}

// 官方原版 load：停着为 1，飞着为 0；起跳前一瞬和落下后一瞬蹬一下，弹簧产生自然回弹
const load = (b: BirdSpec, u: number) => {
  const f = b.fly
  if (f) {
    const land = f.back + f.durB
    if (u >= f.off - 0.06 && u < f.off) return 2.5
    if (u >= f.off && u < land) return 0
    if (u >= land && u < land + 0.06) return 2.5
  }
  for (const act of b.acts) {
    if (act[1] !== 'hop') continue
    const t = act[0]
    if (u >= t - 0.04 && u < t) return 2
    if (u >= t && u < t + HOP) return 0
    if (u >= t + HOP && u < t + HOP + 0.05) return 2
  }
  return 1
}

const wire = sim(
  BIRDS.map(() => WIRE),
  (u) => BIRDS.map((b) => load(b, u))
)

// 官方原版 houses.ts 电线杆（杆身、箍、横担、四个瓷瓶，右杆挂圆角变压器）
function buildPoles() {
  const y = (v: number) => v - DY
  const out: Array<['shape' | 'pen', string, number]> = []
  for (const cx of [POLE_L, POLE_R]) {
    const o = cx - 468
    const X = (v: number) => v + o
    out.push(['shape', `M${X(465)} ${y(352)} L${X(466.5)} ${y(98)} L${X(470.5)} ${y(98)} L${X(472)} ${y(352)}Z`, SP * 0.9])
    out.push(['pen', `M${X(466)} ${y(140)} L${X(471)} ${y(140)} M${X(466)} ${y(200)} L${X(471)} ${y(200)}`, SP * 0.5])
    out.push(['shape', `M${X(446)} ${y(110)} L${X(490)} ${y(110)} L${X(490)} ${y(114)} L${X(446)} ${y(114)}Z`, SP * 0.8])
    for (const ix of [450, 458, 478, 486]) {
      out.push([
        'shape',
        `M${X(ix) - 1.6} ${y(110)} L${X(ix) + 1.6} ${y(110)} L${X(ix) + 1.2} ${y(105)} L${X(ix) - 1.2} ${y(105)}Z`,
        SP * 0.5
      ])
    }
    if (cx === POLE_R) {
      out.push([
        'shape',
        `M${X(472)} ${y(140)} Q${X(480)} ${y(140)} ${X(480)} ${y(146)} L${X(480)} ${y(170)} Q${X(480)} ${y(176)} ${X(472)} ${y(176)}Z`,
        SP * 0.8
      ])
      out.push(['pen', `M${X(472)} ${y(150)} L${X(479)} ${y(150)} M${X(472)} ${y(160)} L${X(479)} ${y(160)}`, SP * 0.45])
    }
  }
  return out.map(([kind, d, w]): ['shape' | 'pen', Path2D, number] => [kind, new Path2D(d), w])
}

const wirePath = (fy: (x: number) => number, x1: number, x2: number, n: number, seed: number) => {
  let d = ''
  for (let j = 0; j <= n; j++) {
    const x = mix(x1, x2, j / n)
    const o = j === 0 || j === n ? 0 : (rnd(j, seed) - 0.5) * 0.24
    d += (j ? 'L' : 'M') + x + ' ' + (fy(x) + o)
  }
  return d
}

const oval = (cx: number, cy: number, rx: number, ry: number) => {
  const p = new Path2D()
  p.ellipse(cx, cy, rx, ry, 0, 0, TAU)
  return p
}

let rafId = 0

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const k = canvas.getContext('2d')
  if (!k) return

  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.round(CW * dpr)
  canvas.height = Math.round(CH * dpr)

  let poles: Array<['shape' | 'pen', Path2D, number]> | null = null
  const t0 = performance.now()
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const drawFrame = (u: number) => {
    const isDark = document.documentElement.classList.contains('dark')
    const cssCard = getComputedStyle(document.documentElement).getPropertyValue('--card').trim()
    const paperCol = props.transparent
      ? (cssCard || (isDark ? '#1c1b18' : '#fffdf9'))
      : (isDark ? '#1a1916' : '#fdfcf8')
    const inkCol = isDark ? '#ece5d5' : '#1c1c1c'
    const capCol = isDark ? '#b88b5a' : '#7a5a3c'

    const pen = (d: string | Path2D, lw: number) => {
      k.lineWidth = lw
      k.strokeStyle = inkCol
      k.lineCap = 'round'
      k.lineJoin = 'round'
      k.stroke(toPath(d))
    }
    const shape = (d: string | Path2D, lw: number) => {
      const p = toPath(d)
      k.fillStyle = paperCol
      k.fill(p)
      pen(p, lw)
    }
    const blot = (d: string | Path2D) => {
      k.fillStyle = inkCol
      k.fill(toPath(d))
    }

    k.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (props.transparent) {
      k.clearRect(0, 0, CW, CH)
    } else {
      k.fillStyle = paperCol
      k.fillRect(0, 0, CW, CH)
    }

    if (!poles) poles = buildPoles()
    const s = wire(u)

    const st = BIRDS.map((b) => {
      const f = b.fly
      if (!f) return { ...perched(b, u, -1), mode: 'perch' as const, t: 0 }
      const land = f.back + f.durB
      if (u < f.off) return { ...perched(b, u, -1), mode: 'perch' as const, t: 0 }
      if (u >= land) return { ...perched(b, u, land), mode: 'perch' as const, t: 0 }
      const pre = perched(b, f.off, -1)
      if (u < f.off + f.durA) {
        return { ...pre, mode: 'away' as const, t: (u - f.off) / f.durA, lift: 0, pk: 0, tf: 0 }
      }
      if (u < f.back) return { mode: 'gone' as const, x: b.x, dir: b.dir, lift: 0, pk: 0, tf: 0, t: 0 }
      return { mode: 'back' as const, t: (u - f.back) / f.durB, x: b.x, dir: b.dir, lift: 0, pk: 0, tf: 0 }
    })

    const ax = st.map((q) => q.x)
    const wy = (x: number) => wireY(x, s, ax)

    k.save()
    k.scale(S, S)

    pen(wirePath(wy, XA, XB, 40, 1), SP * 0.5)
    pen(
      wirePath((x) => baseY(x) + 7 * (1 + 0.3 * Math.sin((Math.PI * (x - XA)) / L)), XA, XB, 40, 2),
      SP * 0.5
    )
    for (const off of [0, 7]) {
      pen(`M${POLE_L - 20} ${Y0 + off} L${POLE_L - 40} ${Y0 + off + 3.4}`, SP * 0.5)
      pen(`M${POLE_R + 20} ${Y0 + off} L${POLE_R + 40} ${Y0 + off + 4.1}`, SP * 0.5)
    }
    for (const [kind, p, lw] of poles) {
      if (kind === 'shape') shape(p, lw)
      else pen(p, lw)
    }

    BIRDS.forEach((b, i) => {
      const q = st[i]
      if (q.mode === 'gone') return
      let x = 0
      let y = 0
      let d = 1
      let flying = false

      if (q.mode === 'perch') {
        x = q.x
        y = wy(x) - PERCH - q.lift
        d = q.dir
      } else {
        const f = b.fly!
        let p0: number[]
        let c1: number[]
        let c2: number[]
        let p1: number[]
        if (q.mode === 'away') {
          const s0 = wire(f.off)
          const ax0 = ax.slice()
          ax0[i] = q.x
          p0 = [q.x, wireY(q.x, s0, ax0) - PERCH]
          c1 = [q.x + f.a.c1[0], p0[1] + f.a.c1[1]]
          c2 = [f.a.c2[0], p0[1] + f.a.c2[1]]
          p1 = f.a.p1
        } else {
          p0 = f.b.p0
          c1 = f.b.c1
          c2 = [b.x + f.b.c2dx, baseY(b.x) - 22]
          p1 = [b.x, wy(b.x) - PERCH]
        }
        const e = ease(q.t)
        ;[x, y] = bez(p0, c1, c2, p1, e)
        d = bezDir(p0, c1, c2, p1, e)
        flying = q.t < 0.97
      }

      const pk = q.pk
      const X = (dx: number) => x + dx * d
      pen(`M${X(-2.4)} ${y - 2.6} L${X(-6)} ${y - 0.6 - q.tf}`, SP * 0.9)
      shape(oval(x, y - 2.8, 3.1, 2.4), SP * 0.7)
      k.fillStyle = capCol
      k.fill(new Path2D(`M${X(0.8)} ${y - 5.6 + pk} a2 1.8 0 0 ${d > 0 ? 1 : 0} ${3.6 * d} 0Z`))
      blot(oval(x + 2.6 * d, y - 4.4 + pk, 0.6, 0.6))
      blot(`M${X(4.4)} ${y - 5.2 + pk} L${X(6)} ${y - 4.8 + pk} L${X(4.4)} ${y - 4.3 + pk}Z`)

      if (flying) {
        const fl = Math.sin((TAU * FLAP * u) / CYC + i) * 4
        pen(
          `M${X(0)} ${y - 3.4} L${X(-2)} ${y - 3.4 - fl} M${X(0.6)} ${y - 3} L${X(2.4)} ${y - 3 - fl * 0.8}`,
          SP * 0.8
        )
      } else {
        pen(`M${X(-1.6)} ${y - 3.6} Q${X(0.6)} ${y - 2.2} ${X(-2.2)} ${y - 1.4}`, SP * 0.5)
        pen(
          `M${X(-0.4)} ${y - 0.6} L${X(-0.4)} ${y + 0.6} M${X(0.8)} ${y - 0.6} L${X(0.8)} ${y + 0.6}`,
          SP * 0.4
        )
      }
    })

    k.restore()
  }

  if (reducedMotion) {
    drawFrame(0.6)
    return
  }

  const loop = (now: number) => {
    const u = ((now - t0) / 1000) % CYC
    drawFrame(u)
    rafId = window.requestAnimationFrame(loop)
  }
  rafId = window.requestAnimationFrame(loop)
})

onBeforeUnmount(() => {
  if (rafId) window.cancelAnimationFrame(rafId)
})
</script>

<template>
  <canvas
    ref="canvasRef"
    aria-label="电线上的麻雀水墨动画"
    class="block h-auto w-full select-none"
    style="aspect-ratio: 539 / 208"
  />
</template>
