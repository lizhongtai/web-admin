<script setup lang="ts">
/**
 * 1:1 复刻 Motion Prompt #2-136 长椅上的三花猫（Calico cat on a bench）
 * - 暖纸墨线手绘风：红面长椅 (#b3412d)、茶杯、三花橘斑 (#d08a4a) 与墨斑
 * - 原版 6.4s 完整姿势循环：坐 → 伸懒腰 → 坐回 → 抬爪舔三下 → 坐定
 * - 全程呼吸起伏 (2次/周期)、尾尖在 1.6s/5.3s 甩动衰减、左耳在 3.3s 抖动恢复
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useThemeStore } from '@/stores/theme'

const props = withDefaults(
  defineProps<{
    width?: number
    height?: number
  }>(),
  {
    width: 300,
    height: 118
  }
)

const themeStore = useThemeStore()
const canvasRef = ref<HTMLCanvasElement | null>(null)
let rafId = 0
let startAt = 0

const CYC = 6.4
const TAU = Math.PI * 2
const S = 3.6
const CW = 539
const CH = 208
const CX = 270
const GY = 186
const PX = 1.75 / 0.8 / S
const SP = 0.8 * PX
const CAT: [number, number] = [548, 330]
const RED = '#b3412d'
const CALICO = '#d08a4a'

type Vec2 = [number, number]
interface Pose {
  S: Vec2
  H: Vec2
  Bc: Vec2
  C: Vec2
  Bt: Vec2
  hd: Vec2
  tilt: number
  ear: number
  eye: number
  F1: Vec2
  F2: Vec2
  T0: Vec2
  T1: Vec2
  T2: Vec2
}

const POSES: Record<'sit' | 'stretch' | 'groom', Pose> = {
  sit: { S: [-4.4, -12.6], H: [4.6, -5.4], Bc: [2.2, -11.4], C: [-6.4, -1.4], Bt: [6.6, -0.2], hd: [-5.4, -17.6], tilt: 0, ear: 1, eye: 1, F1: [-5.6, 0], F2: [-3.4, 0], T0: [6.6, -1], T1: [13, 0.6], T2: [15.6, -4.4] },
  stretch: { S: [-9.4, -4.6], H: [5.4, -11.6], Bc: [-1, -8.6], C: [-11, -1], Bt: [7.4, -3.6], hd: [-15.6, -6.6], tilt: -6, ear: 0.7, eye: 0.3, F1: [-17.6, 0], F2: [-15, 0], T0: [7, -9.6], T1: [10, -17], T2: [8.6, -22] },
  groom: { S: [-4.4, -12.6], H: [4.6, -5.4], Bc: [2.2, -11.4], C: [-6.4, -1.4], Bt: [6.6, -0.2], hd: [-5.2, -16.4], tilt: 22, ear: 1, eye: 0, F1: [-5.6, 0], F2: [-6.6, -13.6], T0: [6.6, -1], T1: [13, 0.6], T2: [15.6, -3.4] }
}

const SEQ: Array<['sit' | 'stretch' | 'groom', number]> = [
  ['sit', 0.7],
  ['stretch', 1.5],
  ['sit', 0.6],
  ['groom', 0.45],
  ['sit', 0.35],
  ['groom', 0.45],
  ['sit', 0.35],
  ['groom', 0.45],
  ['sit', 1.55]
]
const START: number[] = []
SEQ.reduce((acc, s) => {
  START.push(acc)
  return acc + s[1]
}, 0)

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
const lerpP = (a: Vec2, b: Vec2, t: number): Vec2 => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
const pt = (p: Vec2) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`
const oval = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${2 * rx} 0 a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`
const rectPath = (x0: number, y0: number, x1: number, y1: number) =>
  `M${x0} ${y0} L${x1} ${y0} L${x1} ${y1} L${x0} ${y1}Z`

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    S: lerpP(a.S, b.S, t),
    H: lerpP(a.H, b.H, t),
    Bc: lerpP(a.Bc, b.Bc, t),
    C: lerpP(a.C, b.C, t),
    Bt: lerpP(a.Bt, b.Bt, t),
    hd: lerpP(a.hd, b.hd, t),
    tilt: mix(a.tilt, b.tilt, t),
    ear: mix(a.ear, b.ear, t),
    eye: mix(a.eye, b.eye, t),
    F1: lerpP(a.F1, b.F1, t),
    F2: lerpP(a.F2, b.F2, t),
    T0: lerpP(a.T0, b.T0, t),
    T1: lerpP(a.T1, b.T1, t),
    T2: lerpP(a.T2, b.T2, t)
  }
}

function poseAt(u: number): Pose {
  let i = SEQ.length - 1
  for (let j = 0; j < SEQ.length; j++) if (START[j] <= u) i = j
  const prev = SEQ[(i + SEQ.length - 1) % SEQ.length][0]
  const t = ease(Math.min(1, ((u - START[i]) / SEQ[i][1]) * 1.6))
  return lerpPose(POSES[prev], POSES[SEQ[i][0]], t)
}

function decay(list: number[], u: number, rate: number): [number, number] {
  for (const t0 of list) {
    const d = u - t0
    if (d >= 0 && d < 1 / rate) return [1 - d * rate, d]
  }
  return [0, 0]
}

function drawFrame(now: number) {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const u = ((now - startAt) / 1000) % CYC
  const isDark = themeStore.isDark
  const PAPER = isDark ? '#241f1a' : '#fdfcf8'
  const INK = isDark ? '#e8dfd1' : '#1c1c1c'

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const scaleX = (props.width * dpr) / CW
  const scaleY = (props.height * dpr) / CH

  ctx.save()
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0)
  ctx.clearRect(0, 0, CW, CH)

  const paint = (d: string, fill: string, lw: number) => {
    const p = new Path2D(d)
    ctx.fillStyle = fill
    ctx.fill(p)
    ctx.strokeStyle = INK
    ctx.lineWidth = lw
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke(p)
  }
  const shape = (d: string | Path2D, lw: number) => {
    const p = typeof d === 'string' ? new Path2D(d) : d
    ctx.fillStyle = PAPER
    ctx.fill(p)
    ctx.strokeStyle = INK
    ctx.lineWidth = lw
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke(p)
  }
  const pen = (d: string, lw: number) => {
    ctx.strokeStyle = INK
    ctx.lineWidth = lw
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke(new Path2D(d))
  }
  const blot = (d: string) => {
    ctx.fillStyle = INK
    ctx.fill(new Path2D(d))
  }

  // 地面墨线
  ctx.strokeStyle = isDark ? 'rgba(232,223,209,0.28)' : 'rgba(28,28,28,0.28)'
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.moveTo(40, GY)
  ctx.lineTo(CW - 40, GY)
  ctx.stroke()

  ctx.save()
  ctx.translate(CX, GY)
  ctx.scale(S, S)
  ctx.translate(-558, -352)

  // 长椅 + 茶杯
  paint(rectPath(516, 330, 600, 336), RED, SP * 0.8)
  shape(rectPath(514, 336, 602, 339), SP * 0.7)
  pen('M520 339 L520 352 M596 339 L596 352 M522 339 L522 352 M594 339 L594 352 M520 348 L596 348', SP * 0.7)
  shape('M584 330 L585 325 L591 325 L592 330Z', SP * 0.6)

  const pose = poseAt(u)
  const breathe = Math.sin((TAU * 2 * u) / CYC) * 0.35
  const [flick, fd] = decay([1.6, 5.3], u, 1.6)
  const [ear] = decay([3.3], u, 3)

  const X = (p: Vec2) => CAT[0] + p[0]
  const Y = (p: Vec2) => CAT[1] + p[1]
  const Sh: Vec2 = [X(pose.S), Y(pose.S) - breathe]
  const H: Vec2 = [X(pose.H), Y(pose.H) - breathe * 0.6]
  const Bc: Vec2 = [X(pose.Bc), Y(pose.Bc) - breathe * 1.2]
  const C: Vec2 = [X(pose.C), Y(pose.C)]
  const Bt: Vec2 = [X(pose.Bt), Y(pose.Bt)]

  // 尾巴
  const fl = Math.sin(14 * fd) * 2.5 * flick
  const T0: Vec2 = [X(pose.T0), Y(pose.T0)]
  const T1: Vec2 = [X(pose.T1), Y(pose.T1)]
  const T2: Vec2 = [X(pose.T2) + fl, Y(pose.T2) - fl * 0.4]
  const tail = new Path2D(`M${pt(T0)} Q${pt(T1)} ${pt(T2)}`)
  ctx.lineCap = 'round'
  ctx.lineWidth = 1.5 + 2 * SP
  ctx.strokeStyle = INK
  ctx.stroke(tail)
  ctx.lineWidth = 1.5
  ctx.strokeStyle = CALICO
  ctx.stroke(tail)

  // 前腿
  const sh: Vec2 = [Sh[0] + 1.4, Sh[1] + 4]
  const F1: Vec2 = [X(pose.F1), Y(pose.F1)]
  const F2: Vec2 = [X(pose.F2), Y(pose.F2)]
  pen(`M${pt(sh)} L${pt(F1)} M${(sh[0] + 1.6).toFixed(2)} ${sh[1].toFixed(2)} L${pt(F2)}`, SP * 1.6)

  // 身体
  shape(
    `M${pt(C)} Q${(C[0] - 2).toFixed(2)} ${((C[1] + Sh[1]) / 2).toFixed(2)} ${pt(Sh)} Q${pt(Bc)} ${pt(H)} Q${(H[0] + 4).toFixed(2)} ${((H[1] + Bt[1]) / 2).toFixed(2)} ${pt(Bt)} Q${((Bt[0] + C[0]) / 2).toFixed(2)} ${(Math.max(Bt[1], C[1]) + 1).toFixed(2)} ${pt(C)}Z`,
    SP
  )

  // 三花橘斑 + 臀墨斑 + 爪子
  const mid = lerpP(Sh, H, 0.55)
  ctx.fillStyle = CALICO
  ctx.fill(
    new Path2D(
      `M${mid[0] - 3.4} ${mid[1] + 0.6} Q${mid[0]} ${mid[1] - 3} ${mid[0] + 4} ${mid[1] + 0.2} Q${mid[0] + 1} ${mid[1] + 3.6} ${mid[0] - 3.4} ${mid[1] + 0.6}Z`
    )
  )
  const hb = lerpP(Sh, H, 0.85)
  blot(oval(hb[0], hb[1] + 1.4, 1.8, 1.2))
  shape(`${oval(F1[0] - 0.4, F1[1] - 0.6, 1.5, 0.9)} ${oval(F2[0] - 0.4, F2[1] - 0.6, 1.5, 0.9)}`, SP * 0.7)

  // 头 + 耳朵 + 墨斑 + 眼睛与胡须
  ctx.save()
  ctx.translate(X(pose.hd), Y(pose.hd) - breathe)
  ctx.rotate((pose.tilt * Math.PI) / 180)
  const e = pose.ear
  const tw = ear * 0.6
  ctx.lineJoin = 'round'
  shape(
    `M-4 -2 L${(-4.2 - (1 - e) * 1.4).toFixed(2)} ${(-7.4 + (1 - e) * 3 + tw).toFixed(2)} L-1 -3.6Z M1.4 -3.8 L${(3.6 + (1 - e) * 1.6).toFixed(2)} ${(-7.2 + (1 - e) * 3).toFixed(2)} L4.4 -1.8Z`,
    SP * 0.9
  )
  const head = new Path2D()
  head.ellipse(0, 0, 4.6, 4.1, 0, 0, TAU)
  shape(head, SP)
  blot('M-4.4 -1.2 Q-3.6 -3.8 -0.6 -4 Q-1.6 -1.6 -4.4 -1.2Z')
  pen(
    (pose.eye > 0.5
      ? 'M-2.6 -0.4 a0.6 0.8 0 1 0 0.1 0 M1 -0.4 a0.6 0.8 0 1 0 0.1 0'
      : 'M-3.2 -0.2 q0.7 0.7 1.4 0 M0.6 -0.2 q0.7 0.7 1.4 0') +
      ' M-1.2 1.4 l0.6 0.5 l0.6 -0.5 M-4.4 1.6 l-3.6 -0.4 M-4.4 2.4 l-3.4 0.8 M2.6 1.8 l3.4 -0.2',
    SP * 0.6
  )
  ctx.restore()

  ctx.restore()
  ctx.restore()
  rafId = requestAnimationFrame(drawFrame)
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(props.width * dpr)
  canvas.height = Math.round(props.height * dpr)
  canvas.style.width = `${props.width}px`
  canvas.style.height = `${props.height}px`
  startAt = performance.now()
  rafId = requestAnimationFrame(drawFrame)
})

onBeforeUnmount(() => {
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<template>
  <canvas ref="canvasRef" class="block mx-auto select-none" />
</template>
