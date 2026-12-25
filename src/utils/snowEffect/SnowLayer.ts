/**
 * SnowLayer —— 目标 DOM 元素顶部 1D 高度场动态积雪
 * 使用一维 Heightmap 数组记录横向各点厚度，通过二次贝塞尔曲线平滑连接，
 * 支持自然初始化、飘雪堆积与高斯平滑滤波、以及鼠标拖拽铲雪面积精确结算。
 */
import type { SnowConfig, SnowRect } from './types'

export class SnowLayer {
  public readonly id: number
  public readonly el: HTMLElement
  public left = 0
  public top = 0
  public width = 0
  public height = 0
  public right = 0
  public bottom = 0
  public cornerRadius = 18
  public heights: Float32Array = new Float32Array(0)
  public step: number
  private readonly cfg: SnowConfig
  private lastSampleCount = 0
  private smoothedTmp: Float32Array = new Float32Array(0)
  private needsSmooth = false

  constructor(id: number, el: HTMLElement, cfg: SnowConfig) {
    this.id = id
    this.el = el
    this.cfg = cfg
    this.step = cfg.sampleStep
    this.syncRect(true)
  }

  /**
   * 同步元素实时位置与宽度，返回本帧相对上一帧的位移 (dx, dy)，
   * 供引擎同步平移站立在顶部的小雪球与小雪人。
   */
  public syncRect(forceReset = false): { dx: number; dy: number; resized: boolean } {
    const r = this.el.getBoundingClientRect()
    const prevLeft = this.left
    const prevTop = this.top
    const prevWidth = this.width

    this.left = r.left
    this.top = r.top
    this.width = r.width
    this.height = r.height
    this.right = r.right
    this.bottom = r.bottom

    const dx = forceReset ? 0 : this.left - prevLeft
    const dy = forceReset ? 0 : this.top - prevTop
    const widthChanged = Math.abs(this.width - prevWidth) > 1.5

    if (forceReset || this.heights.length === 0 || widthChanged) {
      this.cornerRadius = this.readTopRadius()
      this.rebuildHeightmap(!forceReset && prevWidth > 0 && this.heights.length > 0)
    }

    return { dx, dy, resized: widthChanged }
  }

  public getRect(): SnowRect {
    return {
      left: this.left,
      top: this.top,
      width: this.width,
      height: this.height,
      right: this.right,
      bottom: this.bottom
    }
  }

  public isVisible(viewW: number, viewH: number): boolean {
    if (this.width < 12 || this.height < 12) return false
    if (this.right < 0 || this.left > viewW) return false
    if (this.bottom < -40 || this.top > viewH + 40) return false
    return true
  }

  private readTopRadius(): number {
    try {
      const cs = window.getComputedStyle(this.el)
      const tl = parseFloat(cs.borderTopLeftRadius) || 0
      const tr = parseFloat(cs.borderTopRightRadius) || 0
      const avg = (tl + tr) * 0.5
      return Math.min(28, Math.max(8, avg || 16))
    } catch {
      return 16
    }
  }

  private rebuildHeightmap(preserveShape: boolean): void {
    const count = Math.max(4, Math.floor(this.width / this.step) + 1)
    const old = this.heights
    const next = new Float32Array(count)

    if (preserveShape && old.length > 1) {
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1)
        const src = u * (old.length - 1)
        const i0 = Math.floor(src)
        const i1 = Math.min(old.length - 1, i0 + 1)
        const frac = src - i0
        next[i] = old[i0] * (1 - frac) + old[i1] * frac
      }
      this.heights = next
      this.smoothedTmp = new Float32Array(count)
      this.lastSampleCount = count
      return
    }

    this.heights = next
    this.smoothedTmp = new Float32Array(count)
    this.lastSampleCount = count
    this.seedNaturalSnow()
  }

  /** 生成两端自然贴合圆角、中间轻微起伏的初始积雪 */
  public seedNaturalSnow(): void {
    const n = this.heights.length
    if (n < 2) return
    const p1 = Math.random() * Math.PI * 2
    const p2 = Math.random() * Math.PI * 2
    const base = (this.cfg.initialSnowMin + this.cfg.initialSnowMax) * 0.5
    const amp = (this.cfg.initialSnowMax - this.cfg.initialSnowMin) * 0.52

    for (let i = 0; i < n; i++) {
      const u = i / (n - 1)
      // 两端使用 smoothstep 包络自然归零贴合卡片边缘
      const env = this.edgeEnvelope(u)
      const wave =
        Math.sin(u * Math.PI * 3.1 + p1) * 0.55 +
        Math.sin(u * Math.PI * 7.3 + p2) * 0.3 +
        Math.cos(u * Math.PI * 1.6 + p1 * 0.5) * 0.25
      const h = Math.max(0, (base + wave * amp) * env)
      this.heights[i] = Math.min(this.cfg.maxSnowHeight, h)
    }
    this.smoothPass(2)
  }

  /** 左右边缘包络：确保积雪两端平滑落到元素顶边 */
  private edgeEnvelope(u: number): number {
    const edgeSpan = Math.min(0.16, Math.max(0.05, (this.cornerRadius + 10) / Math.max(100, this.width)))
    const d = Math.min(u, 1 - u)
    if (d <= 0) return 0
    if (d >= edgeSpan) return 1
    const t = d / edgeSpan
    return t * t * (3 - 2 * t)
  }

  /** 轻微一维平滑滤波，使雪堆圆润自然 */
  public smoothPass(iterations = 1): void {
    const h = this.heights
    const n = h.length
    if (n < 3) return
    if (this.smoothedTmp.length !== n) {
      this.smoothedTmp = new Float32Array(n)
    }
    const tmp = this.smoothedTmp
    for (let it = 0; it < iterations; it++) {
      tmp[0] = 0
      tmp[n - 1] = 0
      for (let i = 1; i < n - 1; i++) {
        const u = i / (n - 1)
        const maxAtEdge = this.cfg.maxSnowHeight * this.edgeEnvelope(u)
        const val = h[i - 1] * 0.22 + h[i] * 0.56 + h[i + 1] * 0.22
        tmp[i] = Math.min(maxAtEdge, Math.max(0, val))
      }
      h.set(tmp)
    }
  }

  /** 供主循环每帧按需执行轻度平滑 */
  public tickSmooth(): void {
    if (this.needsSmooth) {
      this.smoothPass(1)
      this.needsSmooth = false
    }
  }

  /** 飘雪落点堆积：高斯分布小范围加厚，并限制在最大厚度上限内 */
  public deposit(worldX: number, amount: number): void {
    const n = this.heights.length
    if (n < 3 || this.width <= 0) return
    const center = ((worldX - this.left) / this.width) * (n - 1)
    const span = 5
    const iStart = Math.max(1, Math.floor(center - span))
    const iEnd = Math.min(n - 2, Math.ceil(center + span))

    for (let i = iStart; i <= iEnd; i++) {
      const dist = i - center
      const w = Math.exp(-(dist * dist) / 7.5)
      const u = i / (n - 1)
      const cap = this.cfg.maxSnowHeight * this.edgeEnvelope(u)
      this.heights[i] = Math.min(cap, this.heights[i] + amount * w)
    }
    this.needsSmooth = true
  }

  /**
   * 铲雪：扣减经过区域的积雪厚度，返回精确铲起的雪量面积（px²）。
   * 拖过中心几乎清零，边缘柔和过渡，视觉手感干脆自然。
   */
  public scoop(worldX: number, scoopRadius: number, strength = 1): number {
    const n = this.heights.length
    if (n < 3 || this.width <= 0) return 0
    const center = ((worldX - this.left) / this.width) * (n - 1)
    const radiusIdx = Math.max(1.5, scoopRadius / this.step)
    const iStart = Math.max(1, Math.floor(center - radiusIdx))
    const iEnd = Math.min(n - 2, Math.ceil(center + radiusIdx))

    let removedArea = 0
    for (let i = iStart; i <= iEnd; i++) {
      const d = Math.abs(i - center) / radiusIdx
      if (d >= 1) continue
      const cur = this.heights[i]
      if (cur <= 0.05) continue
      // 柔和余弦铲刀剖面：中心铲得最干净，边缘保留微微雪痕
      const profile = Math.cos(d * Math.PI * 0.5)
      const take = cur * Math.min(1, profile * 0.92 * strength)
      const next = Math.max(0, cur - take)
      const actualTake = cur - next
      this.heights[i] = next < 0.25 ? 0 : next
      removedArea += actualTake * this.step
    }
    if (removedArea > 0.2) {
      this.needsSmooth = true
    }
    return removedArea
  }

  /** 线性插值获取任意横坐标的积雪厚度 */
  public getHeightAt(worldX: number): number {
    const n = this.heights.length
    if (n < 2 || this.width <= 0) return 0
    const localX = worldX - this.left
    if (localX <= 0 || localX >= this.width) return 0
    const idx = (localX / this.width) * (n - 1)
    const i0 = Math.floor(idx)
    const i1 = Math.min(n - 1, i0 + 1)
    const t = idx - i0
    return this.heights[i0] * (1 - t) + this.heights[i1] * t
  }

  /** 获取任意横坐标的积雪顶面世界 Y 坐标 */
  public getSurfaceY(worldX: number): number {
    return this.top - this.getHeightAt(worldX)
  }

  /** 判断某横坐标是否仍在元素顶部支撑范围内 */
  public isWithinSupport(worldX: number, margin = 4): boolean {
    return worldX >= this.left - margin && worldX <= this.right + margin
  }

  /** 判断指针是否落在可铲雪的顶部积雪带中 */
  public hitTestSnowBand(x: number, y: number): boolean {
    if (x < this.left + 2 || x > this.right - 2) return false
    const h = this.getHeightAt(x)
    const topBound = this.top - Math.max(h + 14, 24)
    const bottomBound = this.top + 18
    return y >= topBound && y <= bottomBound
  }

  /** 检查局部是否仍有可铲的积雪 */
  public hasSnowNear(worldX: number, radius = 16): boolean {
    const samples = 5
    for (let i = 0; i < samples; i++) {
      const sx = worldX - radius + (i / (samples - 1)) * radius * 2
      if (this.getHeightAt(sx) > 0.6) return true
    }
    return false
  }

  public getSampleCount(): number {
    return this.lastSampleCount
  }

  /** 绘制平滑贝塞尔积雪层（兼顾深色黑曜石与浅色象牙白卡片） */
  public draw(ctx: CanvasRenderingContext2D): void {
    const n = this.heights.length
    if (n < 3 || this.width <= 0) return

    let maxH = 0
    for (let i = 0; i < n; i++) {
      if (this.heights[i] > maxH) maxH = this.heights[i]
    }
    if (maxH < 0.25) return

    const dx = this.width / (n - 1)
    const inset = Math.min(this.cornerRadius * 0.45, 8)
    const startX = this.left + inset
    const endX = this.right - inset
    const usableW = Math.max(1, endX - startX)
    const scaleX = usableW / this.width
    const baseY = this.top + 2.2

    const px = (i: number) => startX + i * dx * scaleX
    const py = (i: number) => this.top - this.heights[i]

    // 构造顶部平滑二次贝塞尔曲线路径
    const buildSnowPath = (yOffset = 0, extraDrop = 0) => {
      ctx.beginPath()
      ctx.moveTo(startX, baseY + extraDrop + yOffset)
      ctx.lineTo(px(0), py(0) + yOffset)
      for (let i = 0; i < n - 1; i++) {
        const x0 = px(i)
        const y0 = py(i) + yOffset
        const x1 = px(i + 1)
        const y1 = py(i + 1) + yOffset
        const mx = (x0 + x1) * 0.5
        const my = (y0 + y1) * 0.5
        ctx.quadraticCurveTo(x0, y0, mx, my)
      }
      ctx.lineTo(px(n - 1), py(n - 1) + yOffset)
      ctx.lineTo(endX, baseY + extraDrop + yOffset)
      // 底边自然贴合，带柔和起伏小垂唇
      const lipSteps = Math.max(4, Math.floor(usableW / 44))
      for (let i = lipSteps; i >= 0; i--) {
        const u = i / lipSteps
        const lx = startX + u * usableW
        const env = Math.sin(u * Math.PI)
        const hHere = this.getHeightAt(lx)
        const drip = Math.min(3.4, hHere * 0.16) * (0.45 + 0.55 * Math.sin(u * Math.PI * 5 + this.id * 1.7)) * env
        ctx.lineTo(lx, baseY + Math.max(0, drip) + yOffset)
      }
      ctx.closePath()
    }

    ctx.save()

    // 1. 卡片顶边柔和接触阴影（让积雪真正“压”在卡片上）
    buildSnowPath(1.5, 1.8)
    ctx.fillStyle = 'rgba(42, 62, 92, 0.16)'
    ctx.fill()

    // 2. 积雪主体立体渐变（亮冰白 → 柔雾冰蓝）
    buildSnowPath(0, 0)
    const grad = ctx.createLinearGradient(0, this.top - maxH, 0, baseY + 3)
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(0.42, '#f5faff')
    grad.addColorStop(0.82, '#dfebf7')
    grad.addColorStop(1, '#cedef0')
    ctx.fillStyle = grad
    ctx.fill()

    // 3. 极浅冷冰蓝边线，保证在浅象牙白卡片上同样边界利落
    ctx.strokeStyle = 'rgba(132, 162, 198, 0.34)'
    ctx.lineWidth = 0.9
    ctx.stroke()

    // 4. 顶部雪脊高光丝线
    ctx.beginPath()
    for (let i = 0; i < n - 1; i++) {
      const x0 = px(i)
      const y0 = py(i) + 1.1
      const x1 = px(i + 1)
      const y1 = py(i + 1) + 1.1
      if (this.heights[i] < 1.2 && this.heights[i + 1] < 1.2) continue
      const mx = (x0 + x1) * 0.5
      const my = (y0 + y1) * 0.5
      ctx.moveTo(x0, y0)
      ctx.quadraticCurveTo(x0, y0, mx, my)
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)'
    ctx.lineWidth = 1.6
    ctx.lineCap = 'round'
    ctx.stroke()

    ctx.restore()
  }
}

interface SnowTextureBlob {
  x: number
  depth: number
  rx: number
  ry: number
  light: boolean
  alpha: number
  rot: number
}

interface SnowSparkle {
  x: number
  depth: number
  size: number
  phase: number
  speed: number
}

/** 确定性伪随机生成器（Mulberry32），确保相同宽度下雪丘形态自然且稳定 */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 非对称高斯雪丘函数：左坡与右坡宽度不同，模拟风吹堆积的自然坡形 */
function asymGaussian(u: number, center: number, leftWidth: number, rightWidth: number): number {
  const d = u - center
  const w = d < 0 ? leftWidth : rightWidth
  const norm = d / Math.max(0.015, w)
  return Math.exp(-(norm * norm))
}

/**
 * BottomSnowBank —— 屏幕最底部固定积雪层（写实级光学体积渲染）
 * 厚度始终固定不变（不随飘雪越堆越高、不可被铲空），
 * 采用非对称自然雪丘 + 坡向明暗体面着色 + 粉雪微纹理 + 冰晶微闪，
 * 仅在视口尺寸变化时按固定种子重建地形，并提供精准雪面高度供掉落雪球/雪人轻弹消融。
 */
export class BottomSnowBank {
  private readonly cfg: SnowConfig
  private viewW = 0
  private viewH = 0
  private heights: Float32Array = new Float32Array(0)
  private backHeights: Float32Array = new Float32Array(0)
  private textures: SnowTextureBlob[] = []
  private sparkles: SnowSparkle[] = []
  private readonly step = 10

  constructor(cfg: SnowConfig) {
    this.cfg = cfg
  }

  public resize(viewW: number, viewH: number): void {
    this.viewW = Math.max(1, viewW)
    this.viewH = Math.max(1, viewH)
    const count = Math.max(16, Math.ceil(this.viewW / this.step) + 1)
    this.heights = new Float32Array(count)
    this.backHeights = new Float32Array(count)

    const minH = Math.max(6, this.cfg.bottomSnowMinHeight)
    const maxH = Math.max(minH + 4, this.cfg.bottomSnowMaxHeight)
    const span = maxH - minH
    const rng = createSeededRandom(20261225)

    // 前景主雪丘：4-5 座宽窄偏斜各异的非对称高斯雪丘 + 左右边角略厚自然承托
    const frontMounds: Array<{ c: number; lw: number; rw: number; h: number }> = [
      { c: 0.0, lw: 0.1, rw: 0.13, h: 0.62 + rng() * 0.24 },
      { c: 0.16 + rng() * 0.06, lw: 0.08 + rng() * 0.04, rw: 0.12 + rng() * 0.05, h: 0.48 + rng() * 0.34 },
      { c: 0.37 + rng() * 0.07, lw: 0.11 + rng() * 0.05, rw: 0.07 + rng() * 0.04, h: 0.66 + rng() * 0.32 },
      { c: 0.58 + rng() * 0.07, lw: 0.07 + rng() * 0.04, rw: 0.13 + rng() * 0.05, h: 0.44 + rng() * 0.36 },
      { c: 0.78 + rng() * 0.06, lw: 0.12 + rng() * 0.05, rw: 0.08 + rng() * 0.04, h: 0.68 + rng() * 0.3 },
      { c: 1.0, lw: 0.14, rw: 0.1, h: 0.58 + rng() * 0.28 }
    ]

    // 后景远雪坡：与前景错峰分布，营造真实前后景深遮挡
    const backMounds: Array<{ c: number; lw: number; rw: number; h: number }> = [
      { c: 0.05, lw: 0.12, rw: 0.16, h: 0.5 + rng() * 0.25 },
      { c: 0.28 + rng() * 0.05, lw: 0.13 + rng() * 0.05, rw: 0.1 + rng() * 0.05, h: 0.72 + rng() * 0.35 },
      { c: 0.51 + rng() * 0.06, lw: 0.1 + rng() * 0.05, rw: 0.14 + rng() * 0.05, h: 0.6 + rng() * 0.38 },
      { c: 0.72 + rng() * 0.05, lw: 0.12 + rng() * 0.05, rw: 0.1 + rng() * 0.05, h: 0.52 + rng() * 0.32 },
      { c: 0.92 + rng() * 0.04, lw: 0.14, rw: 0.11, h: 0.68 + rng() * 0.3 }
    ]

    const pFront1 = rng() * Math.PI * 2
    const pFront2 = rng() * Math.PI * 2
    const pBack1 = rng() * Math.PI * 2

    for (let i = 0; i < count; i++) {
      const u = i / (count - 1)

      // 取平滑最大值 + 叠加部分融合能量，保留饱满山脊与自然谷底
      let fSum = 0
      let fMax = 0
      for (const m of frontMounds) {
        const v = asymGaussian(u, m.c, m.lw, m.rw) * m.h
        fSum += v * 0.42
        if (v > fMax) fMax = v
      }
      const microFront =
        Math.sin(u * Math.PI * 11.4 + pFront1) * 0.055 +
        Math.sin(u * Math.PI * 23.7 + pFront2) * 0.025 +
        (rng() - 0.5) * 0.022
      const fNorm = Math.max(0, Math.min(1, fMax * 0.76 + Math.min(0.32, fSum * 0.55) + microFront))
      this.heights[i] = minH + span * fNorm

      let bSum = 0
      let bMax = 0
      for (const m of backMounds) {
        const v = asymGaussian(u, m.c, m.lw, m.rw) * m.h
        bSum += v * 0.38
        if (v > bMax) bMax = v
      }
      const microBack = Math.sin(u * Math.PI * 9.2 + pBack1) * 0.045
      const bNorm = Math.max(0, Math.min(1.15, bMax * 0.72 + Math.min(0.35, bSum * 0.5) + microBack))
      this.backHeights[i] = minH + 4 + (span + 7) * bNorm
    }

    // 3 轮柔和滤波消除锯齿并保持自然圆润山脊，同时严格钳制前景在 [minH, maxH]
    this.smoothArray(this.heights, 3, minH, maxH)
    this.smoothArray(this.backHeights, 4, minH + 2, maxH + 13)

    // 预生成雪面内部柔和粉雪肌理斑点
    const blobCount = Math.min(110, Math.max(36, Math.round(this.viewW / 18)))
    this.textures = []
    for (let i = 0; i < blobCount; i++) {
      this.textures.push({
        x: rng() * this.viewW,
        depth: 0.14 + rng() * 0.74,
        rx: 10 + rng() * 28,
        ry: 2.2 + rng() * 4.8,
        light: rng() > 0.44,
        alpha: 0.08 + rng() * 0.16,
        rot: (rng() - 0.5) * 0.24
      })
    }

    // 预生成零星冰晶反光微闪点
    const sparkleCount = Math.min(40, Math.max(16, Math.round(this.viewW / 48)))
    this.sparkles = []
    for (let i = 0; i < sparkleCount; i++) {
      this.sparkles.push({
        x: rng() * this.viewW,
        depth: 0.08 + rng() * 0.62,
        size: 1.5 + rng() * 2.2,
        phase: rng() * Math.PI * 2,
        speed: 0.9 + rng() * 1.9
      })
    }
  }

  private smoothArray(arr: Float32Array, iterations: number, minVal: number, maxVal: number): void {
    const n = arr.length
    if (n < 3) return
    const tmp = new Float32Array(n)
    for (let it = 0; it < iterations; it++) {
      tmp[0] = Math.min(maxVal, Math.max(minVal, arr[0] * 0.7 + arr[1] * 0.3))
      tmp[n - 1] = Math.min(maxVal, Math.max(minVal, arr[n - 1] * 0.7 + arr[n - 2] * 0.3))
      for (let i = 1; i < n - 1; i++) {
        const val = arr[i - 1] * 0.23 + arr[i] * 0.54 + arr[i + 1] * 0.23
        tmp[i] = Math.min(maxVal, Math.max(minVal, val))
      }
      arr.set(tmp)
    }
  }

  /** 线性插值获取任意 X 处的固定积雪厚度 */
  public getHeightAt(x: number): number {
    const n = this.heights.length
    if (n < 2 || this.viewW <= 0) return this.cfg.bottomSnowMinHeight
    const clamped = Math.max(0, Math.min(this.viewW, x))
    const idx = (clamped / this.viewW) * (n - 1)
    const i0 = Math.floor(idx)
    const i1 = Math.min(n - 1, i0 + 1)
    const t = idx - i0
    return this.heights[i0] * (1 - t) + this.heights[i1] * t
  }

  /** 获取任意 X 处的固定雪面世界 Y 坐标 */
  public getSurfaceY(x: number): number {
    return this.viewH - this.getHeightAt(x)
  }

  public draw(ctx: CanvasRenderingContext2D, time = 0): void {
    const n = this.heights.length
    if (n < 3 || this.viewW <= 0 || this.viewH <= 0) return

    const dx = this.viewW / (n - 1)
    const buildCurve = (arr: Float32Array, yShift = 0) => {
      ctx.beginPath()
      ctx.moveTo(-2, this.viewH + 3)
      ctx.lineTo(-2, this.viewH - arr[0] + yShift)
      for (let i = 0; i < n - 1; i++) {
        const x0 = i * dx
        const y0 = this.viewH - arr[i] + yShift
        const x1 = (i + 1) * dx
        const y1 = this.viewH - arr[i + 1] + yShift
        const mx = (x0 + x1) * 0.5
        const my = (y0 + y1) * 0.5
        ctx.quadraticCurveTo(x0, y0, mx, my)
      }
      ctx.lineTo(this.viewW + 2, this.viewH - arr[n - 1] + yShift)
      ctx.lineTo(this.viewW + 2, this.viewH + 3)
      ctx.closePath()
    }

    const traceRidge = (arr: Float32Array, yShift = 0) => {
      ctx.beginPath()
      ctx.moveTo(0, this.viewH - arr[0] + yShift)
      for (let i = 0; i < n - 1; i++) {
        const x0 = i * dx
        const y0 = this.viewH - arr[i] + yShift
        const x1 = (i + 1) * dx
        const y1 = this.viewH - arr[i + 1] + yShift
        ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5)
      }
      ctx.lineTo(this.viewW, this.viewH - arr[n - 1] + yShift)
    }

    let maxFront = this.cfg.bottomSnowMaxHeight
    for (let i = 0; i < n; i++) {
      if (this.heights[i] > maxFront) maxFront = this.heights[i]
    }
    let maxBack = maxFront + 10
    for (let i = 0; i < n; i++) {
      if (this.backHeights[i] > maxBack) maxBack = this.backHeights[i]
    }

    ctx.save()

    // 1. 后景冷雾远雪坡（空气透视，无生硬描边）
    buildCurve(this.backHeights, -2.2)
    ctx.fillStyle = 'rgba(130, 158, 192, 0.06)'
    ctx.fill()

    buildCurve(this.backHeights, 0)
    const backGrad = ctx.createLinearGradient(0, this.viewH - maxBack, 0, this.viewH)
    backGrad.addColorStop(0, 'rgba(248, 252, 255, 0.86)')
    backGrad.addColorStop(0.55, 'rgba(229, 239, 251, 0.72)')
    backGrad.addColorStop(1, 'rgba(206, 222, 242, 0.56)')
    ctx.fillStyle = backGrad
    ctx.fill()

    // 后景坡背光柔和雾面暗示
    ctx.save()
    buildCurve(this.backHeights, 0)
    ctx.clip()
    for (let i = 1; i < n - 1; i++) {
      const slope = (this.backHeights[i + 1] - this.backHeights[i - 1]) / (2 * dx)
      if (slope >= -0.025) continue
      const shade = Math.min(1, (-slope - 0.025) * 4.8)
      const x = i * dx
      const topY = this.viewH - this.backHeights[i]
      const g = ctx.createLinearGradient(x, topY, x, this.viewH)
      g.addColorStop(0, `rgba(170, 194, 224, ${(shade * 0.2).toFixed(3)})`)
      g.addColorStop(1, 'rgba(170, 194, 224, 0)')
      ctx.fillStyle = g
      ctx.fillRect(x - dx * 0.55, topY - 1, dx * 1.15, this.viewH - topY + 2)
    }
    ctx.restore()

    // 2. 前景主雪丘外缘柔和环境晕（代替硬投影）
    buildCurve(this.heights, -2.0)
    ctx.fillStyle = 'rgba(54, 78, 112, 0.075)'
    ctx.fill()
    buildCurve(this.heights, -0.7)
    ctx.fillStyle = 'rgba(84, 114, 152, 0.08)'
    ctx.fill()

    // 3. 前景主雪丘立体主渐变（左上受光暖白 → 中层纯净乳白 → 底层冷雾冰蓝）
    buildCurve(this.heights, 0)
    const frontGrad = ctx.createLinearGradient(0, this.viewH - maxFront, 0, this.viewH)
    frontGrad.addColorStop(0, '#ffffff')
    frontGrad.addColorStop(0.28, '#f8fbff')
    frontGrad.addColorStop(0.68, '#e8f1fa')
    frontGrad.addColorStop(1, '#d3e3f4')
    ctx.fillStyle = frontGrad
    ctx.fill()

    // 4. 裁剪到前景雪面内部：坡向体面阴影 + 凹谷 AO + 粉雪肌理 + 迎光雪脊 + 冰晶微闪
    ctx.save()
    buildCurve(this.heights, 0)
    ctx.clip()

    // 4a. 坡向明暗体面着色（主光来自左上方：右倾下坡面落入柔冷冰蓝阴影）
    const minH = Math.max(6, this.cfg.bottomSnowMinHeight)
    const hSpan = Math.max(4, maxFront - minH)
    for (let i = 1; i < n - 1; i++) {
      const h = this.heights[i]
      const slope = (this.heights[i + 1] - this.heights[i - 1]) / (2 * dx)
      const x = i * dx
      const topY = this.viewH - h
      const depthH = this.viewH - topY + 2

      // 背光坡冷冰蓝体面暗影
      if (slope < -0.015) {
        const strength = Math.min(1, (-slope - 0.015) * 4.4)
        const sg = ctx.createLinearGradient(x, topY, x + 6, topY + depthH * 0.92)
        sg.addColorStop(0, `rgba(164, 190, 224, ${(strength * 0.34).toFixed(3)})`)
        sg.addColorStop(0.55, `rgba(176, 200, 230, ${(strength * 0.16).toFixed(3)})`)
        sg.addColorStop(1, 'rgba(176, 200, 230, 0)')
        ctx.fillStyle = sg
        ctx.fillRect(x - dx * 0.56, topY - 1, dx * 1.16, depthH)
      }

      // 迎光坡与峰顶柔和暖白亮面
      if (slope > 0.02) {
        const lit = Math.min(1, (slope - 0.02) * 3.6)
        const lg = ctx.createLinearGradient(x, topY, x, topY + Math.min(depthH, 16))
        lg.addColorStop(0, `rgba(255, 255, 255, ${(lit * 0.55).toFixed(3)})`)
        lg.addColorStop(1, 'rgba(255, 255, 255, 0)')
        ctx.fillStyle = lg
        ctx.fillRect(x - dx * 0.55, topY - 1, dx * 1.12, Math.min(depthH, 16))
      }

      // 凹谷环境遮蔽（越低洼处底部微暗，凸显起伏）
      const valley = Math.max(0, 1 - (h - minH) / hSpan)
      if (valley > 0.35) {
        const ao = (valley - 0.35) * 0.22
        ctx.fillStyle = `rgba(154, 182, 216, ${ao.toFixed(3)})`
        ctx.fillRect(x - dx * 0.55, topY + depthH * 0.18, dx * 1.12, depthH * 0.85)
      }
    }

    // 4b. 粉雪蓬松微肌理斑点（打破塑料感平滑渐变）
    for (const b of this.textures) {
      const hHere = this.getHeightAt(b.x)
      const cy = this.viewH - hHere * (1 - b.depth)
      ctx.save()
      ctx.translate(b.x, cy)
      ctx.rotate(b.rot)
      ctx.scale(b.rx, b.ry)
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
      if (b.light) {
        rg.addColorStop(0, `rgba(255, 255, 255, ${b.alpha.toFixed(3)})`)
        rg.addColorStop(1, 'rgba(255, 255, 255, 0)')
      } else {
        rg.addColorStop(0, `rgba(176, 200, 230, ${(b.alpha * 0.72).toFixed(3)})`)
        rg.addColorStop(1, 'rgba(176, 200, 230, 0)')
      }
      ctx.fillStyle = rg
      ctx.beginPath()
      ctx.arc(0, 0, 1, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    // 4c. 随光向强弱变化的雪脊柔和亮带（峰亮谷淡，告别等粗硬白线）
    ctx.lineCap = 'round'
    for (let i = 1; i < n - 1; i++) {
      const slope = (this.heights[i + 1] - this.heights[i - 1]) / (2 * dx)
      const hNorm = Math.max(0, Math.min(1, (this.heights[i] - minH) / hSpan))
      // 左坡与峰顶最亮，右倾陡背光坡自然隐退
      const litFactor = Math.max(0.14, Math.min(1, 0.56 + slope * 2.4 + hNorm * 0.28))
      const x0 = i * dx
      const y0 = this.viewH - this.heights[i] + 1.15
      const x1 = (i + 1) * dx
      const y1 = this.viewH - this.heights[i + 1] + 1.15
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.strokeStyle = `rgba(255, 255, 255, ${(litFactor * 0.92).toFixed(3)})`
      ctx.lineWidth = 1.0 + litFactor * 1.4
      ctx.stroke()
    }

    // 4d. 零星冰晶呼吸微闪
    for (const sp of this.sparkles) {
      const twinkle = Math.sin(time * sp.speed + sp.phase)
      if (twinkle <= 0.35) continue
      const alpha = ((twinkle - 0.35) / 0.65) * 0.85
      const hHere = this.getHeightAt(sp.x)
      const sy = this.viewH - hHere * (1 - sp.depth)
      const r = sp.size * (0.7 + 0.45 * alpha)
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 1.05
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(sp.x - r, sy)
      ctx.lineTo(sp.x + r, sy)
      ctx.moveTo(sp.x, sy - r)
      ctx.lineTo(sp.x, sy + r)
      ctx.stroke()
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
      ctx.beginPath()
      ctx.arc(sp.x, sy, r * 0.28, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    ctx.restore()

    // 5. 极柔和浅冰蓝上缘微定界（确保在浅象牙白背景上自然分离而不显生硬）
    traceRidge(this.heights, 0)
    ctx.strokeStyle = 'rgba(132, 162, 198, 0.2)'
    ctx.lineWidth = 0.75
    ctx.stroke()

    ctx.restore()
  }
}
