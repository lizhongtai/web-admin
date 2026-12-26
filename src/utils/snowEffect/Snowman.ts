/**
 * Snowman —— 5 款绘本风可爱小雪人实体（Web 管理端 1:1 同步版）
 * 轮换 5 套冬日手账装扮：
 *   0. santa   圣诞弯尖小红帽（毛绒白边 + 摇摆毛球）+ 红白围巾 + 金色小铃铛
 *   1. beanie  松烟绿条纹针织毛线帽 + 卷边 + 大毛球 + 流苏围巾 + 焦糖木扣
 *   2. earmuff 发箍 + 软绵绵毛绒大耳包 + 绯红小蝴蝶结领结 + 黑豆纽扣
 *   3. tophat  复古炭黑呢绒小礼帽 + 酒红帽箍 + 冬青叶小红果 + 金纹围巾
 *   4. beret   文艺焦糖小贝雷帽 + 细金边复古圆眼镜 + 雾霾蓝围巾 + 暖木纽扣
 */
import type { SnowLayer } from './SnowLayer'
import type { Snowball } from './Snowball'

export type SnowmanVariant = 'santa' | 'beanie' | 'earmuff' | 'tophat' | 'beret'

const VARIANTS: SnowmanVariant[] = ['santa', 'beanie', 'earmuff', 'tophat', 'beret']

function easeOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

export class Snowman {
  public readonly id: number
  public x: number
  /** 身体中心 Y 坐标（与物理碰撞圆保持一致） */
  public y: number
  public vx = 0
  public vy = 0
  public readonly rBody: number
  public readonly rHead: number
  public readonly variant: SnowmanVariant
  public layer: SnowLayer | null
  public falling = false
  public grounded = false
  public meltTimer = 0
  public opacity = 1
  public beingDragged = false
  public rotation = 0
  public angularVel = 0
  public squashX = 1
  public squashY = 1
  public age = 0
  public hitTilt = 0
  public hitTiltVel = 0
  private readonly swayPhase: number

  private readonly mergeAnimDuration = 0.5
  private readonly startBodyOffsetX: number
  private readonly startBodyOffsetY: number
  private readonly startHeadOffsetX: number
  private readonly startHeadOffsetY: number

  constructor(id: number, a: Snowball, b: Snowball, layer: SnowLayer | null) {
    this.id = id
    const big = a.r >= b.r ? a : b
    const small = a.r >= b.r ? b : a
    this.rBody = Math.max(11, big.r)
    this.rHead = Math.max(8, Math.min(this.rBody * 0.88, small.r * 1.04))
    this.layer = layer
    this.variant = VARIANTS[Math.abs(id) % VARIANTS.length]

    const cx = (a.x + b.x) * 0.5
    this.x = cx
    const surfaceY = layer ? layer.getSurfaceY(cx) : Math.max(a.y + a.r, b.y + b.r)
    this.y = surfaceY - this.rBody * 0.88

    const finalHeadY = this.y - this.rBody * 0.72 - this.rHead * 0.74
    this.startBodyOffsetX = big.x - this.x
    this.startBodyOffsetY = big.y - this.y
    this.startHeadOffsetX = small.x - this.x
    this.startHeadOffsetY = small.y - finalHeadY

    this.swayPhase = Math.random() * Math.PI * 2
  }

  public get r(): number {
    return this.rBody
  }

  public get mass(): number {
    return Math.max(2, this.rBody * this.rBody + this.rHead * this.rHead)
  }

  public bump(impulseX: number): void {
    this.hitTiltVel += Math.max(-5.5, Math.min(5.5, impulseX * 0.03))
    this.squashX = 1.12
    this.squashY = 0.88
  }

  /** 同时判定身体圆与头部圆，点雪人任意部位都能抓稳 */
  public hitTest(px: number, py: number, padding = 8): boolean {
    const rb = this.rBody + padding
    const dxB = px - this.x
    const dyB = py - this.y
    if (dxB * dxB + dyB * dyB <= rb * rb) return true

    const headY = this.y - this.rBody * 0.72 - this.rHead * 0.74
    const rh = this.rHead + padding
    const dxH = px - this.x
    const dyH = py - headY
    return dxH * dxH + dyH * dyH <= rh * rh
  }

  public draw(ctx: CanvasRenderingContext2D, time: number): void {
    if (this.opacity <= 0.01) return

    const mergeT = Math.min(1, this.age / this.mergeAnimDuration)
    const mergeMove = easeOutBack(mergeT)
    const detailsAlpha = Math.max(0, Math.min(1, (this.age - 0.14) / 0.28))
    const rb = this.rBody
    const rh = this.rHead
    const v = this.variant

    const swayAngle = this.falling
      ? 0
      : Math.sin(time * 2.0 + this.swayPhase) * 0.042 + this.hitTilt

    const bodyOx = this.startBodyOffsetX * (1 - Math.min(1.06, mergeMove))
    const bodyOy = this.startBodyOffsetY * (1 - Math.min(1.06, mergeMove))
    const headBaseY = -rb * 0.72 - rh * 0.74
    const headOx = this.startHeadOffsetX * (1 - Math.min(1.08, mergeMove))
    const headOy = this.startHeadOffsetY * (1 - Math.min(1.08, mergeMove))

    const popBounce = mergeT < 1 ? 1 + Math.sin(easeOutCubic(mergeT) * Math.PI) * 0.15 : 1

    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, this.opacity))

    if (this.layer || this.grounded) {
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(this.x, this.y + rb * 0.86, rb * 1.04, Math.max(2.6, rb * 0.24), 0, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(42, 62, 92, 0.2)'
      ctx.fill()
      ctx.restore()
    }

    const pivotY = this.falling ? this.y : this.y + rb * 0.84
    ctx.translate(this.x, pivotY)
    ctx.rotate(this.falling ? this.rotation : swayAngle)
    ctx.scale(this.squashX * popBounce, this.squashY * (2 - popBounce))
    ctx.translate(0, this.falling ? 0 : -rb * 0.84)

    if (detailsAlpha > 0.02) {
      ctx.save()
      ctx.globalAlpha *= detailsAlpha
      const armWave = Math.sin(time * 2.5 + this.swayPhase) * 0.08
      this.drawCuteTwigArm(ctx, bodyOx - rb * 0.84, bodyOy - rb * 0.14, -1, rb * 0.8, -0.34 - armWave)
      this.drawCuteTwigArm(ctx, bodyOx + rb * 0.84, bodyOy - rb * 0.14, 1, rb * 0.8, 0.34 + armWave)
      ctx.restore()
    }

    this.drawSoftSnowBall(ctx, bodyOx, bodyOy, rb * 1.06, rb * 0.97)

    if (detailsAlpha > 0.02) {
      ctx.save()
      ctx.globalAlpha *= detailsAlpha
      this.drawButtons(ctx, bodyOx, bodyOy, rb, v)
      ctx.restore()
    }

    const hx = headOx
    const hy = headBaseY + headOy
    this.drawSoftSnowBall(ctx, hx, hy, rh * 1.04, rh * 0.98)

    if (detailsAlpha > 0.02) {
      ctx.save()
      ctx.globalAlpha *= detailsAlpha
      this.drawNeckwear(ctx, hx, hy, rb, rh, v, time)
      ctx.restore()
    }

    if (detailsAlpha > 0.02) {
      ctx.save()
      ctx.globalAlpha *= detailsAlpha
      this.drawCuteFace(ctx, hx, hy, rh, v, time)
      ctx.restore()
    }

    if (detailsAlpha > 0.02) {
      ctx.save()
      ctx.globalAlpha *= detailsAlpha
      this.drawHeadgear(ctx, hx, hy, rh, v, time)
      ctx.restore()
    }

    ctx.restore()
  }

  private drawSoftSnowBall(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number
  ): void {
    const rMax = Math.max(rx, ry)
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(rx, ry)
    const grad = ctx.createRadialGradient(-0.32, -0.34, 0.06, 0.08, 0.12, 1.14)
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(0.5, '#f9fcff')
    grad.addColorStop(0.82, '#e2edf9')
    grad.addColorStop(1, '#c3d5ea')
    ctx.beginPath()
    ctx.arc(0, 0, 1, 0, Math.PI * 2)
    ctx.fillStyle = grad
    ctx.fill()
    ctx.restore()

    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(130, 158, 192, 0.36)'
    ctx.lineWidth = Math.max(0.75, rMax * 0.055)
    ctx.stroke()

    ctx.beginPath()
    ctx.ellipse(cx - rx * 0.3, cy - ry * 0.32, rx * 0.25, ry * 0.15, -Math.PI * 0.22, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
    ctx.fill()
  }

  private drawButtons(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    rb: number,
    v: SnowmanVariant
  ): void {
    const btnR = Math.max(1.5, rb * 0.105)
    const ys = [oy - rb * 0.24, oy + rb * 0.15]
    let fill = '#3b332d'
    let shine = 'rgba(255,255,255,0.45)'
    if (v === 'beanie' || v === 'beret') {
      fill = '#8d5b34'
      shine = 'rgba(255,235,205,0.5)'
    } else if (v === 'tophat') {
      fill = '#b6833c'
      shine = 'rgba(255,244,205,0.7)'
    } else if (v === 'santa') {
      fill = '#4a3d35'
    }
    for (const y of ys) {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.arc(ox, y, btnR, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = shine
      ctx.beginPath()
      ctx.arc(ox - btnR * 0.28, y - btnR * 0.28, btnR * 0.32, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  private drawNeckwear(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    rb: number,
    rh: number,
    v: SnowmanVariant,
    time: number
  ): void {
    const neckY = hy + rh * 0.78
    if (v === 'earmuff') {
      const bx = hx
      const by = neckY + 0.5
      const wing = rh * 0.44
      const h = rh * 0.26
      ctx.fillStyle = '#cf4a47'
      ctx.strokeStyle = 'rgba(92, 26, 26, 0.35)'
      ctx.lineWidth = 0.7

      ctx.beginPath()
      ctx.moveTo(bx, by)
      ctx.quadraticCurveTo(bx - wing * 0.65, by - h * 1.15, bx - wing, by - h * 0.35)
      ctx.quadraticCurveTo(bx - wing * 1.05, by + h * 0.75, bx, by + h * 0.2)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(bx, by)
      ctx.quadraticCurveTo(bx + wing * 0.65, by - h * 1.15, bx + wing, by - h * 0.35)
      ctx.quadraticCurveTo(bx + wing * 1.05, by + h * 0.75, bx, by + h * 0.2)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.strokeStyle = '#b93b38'
      ctx.lineWidth = Math.max(1.8, rh * 0.14)
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(bx - 1, by + h * 0.2)
      ctx.lineTo(bx - wing * 0.36, by + h * 1.35)
      ctx.moveTo(bx + 1, by + h * 0.2)
      ctx.lineTo(bx + wing * 0.36, by + h * 1.35)
      ctx.stroke()

      ctx.fillStyle = '#e5625e'
      ctx.beginPath()
      ctx.arc(bx, by, Math.max(1.8, rh * 0.14), 0, Math.PI * 2)
      ctx.fill()
      return
    }

    let mainColor = '#c84539'
    let stripeColor = '#fff7e8'
    if (v === 'beanie') {
      mainColor = '#3f6e5b'
      stripeColor = '#f2e0b4'
    } else if (v === 'tophat') {
      mainColor = '#8f2e33'
      stripeColor = '#ebd08e'
    } else if (v === 'beret') {
      mainColor = '#5d82a8'
      stripeColor = '#edf4fc'
    }

    const neckW = rh * 0.9
    const scarfH = Math.max(4.4, rh * 0.4)
    const tailWave = Math.sin(time * 3.0 + this.swayPhase) * 2.0

    const tx0 = hx + neckW * 0.38
    const ty0 = neckY + scarfH * 0.15
    const tx1 = hx + neckW * 0.56 + tailWave
    const ty1 = neckY + scarfH + rb * 0.52
    ctx.beginPath()
    ctx.moveTo(tx0, ty0)
    ctx.quadraticCurveTo(tx0 + neckW * 0.22 + tailWave * 0.5, neckY + scarfH + rb * 0.24, tx1, ty1)
    ctx.lineWidth = Math.max(4.2, rh * 0.36)
    ctx.lineCap = 'round'
    ctx.strokeStyle = mainColor
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(tx0 + (tx1 - tx0) * 0.72, ty0 + (ty1 - ty0) * 0.72)
    ctx.lineTo(tx0 + (tx1 - tx0) * 0.88, ty0 + (ty1 - ty0) * 0.88)
    ctx.lineWidth = Math.max(3.6, rh * 0.3)
    ctx.strokeStyle = stripeColor
    ctx.stroke()

    if (v === 'beanie' || v === 'beret') {
      ctx.strokeStyle = stripeColor
      ctx.lineWidth = 1.1
      for (let f = -1; f <= 1; f++) {
        ctx.beginPath()
        ctx.moveTo(tx1 + f * 1.4, ty1 + 1)
        ctx.lineTo(tx1 + f * 2.0 + tailWave * 0.18, ty1 + 4.2)
        ctx.stroke()
      }
    }

    ctx.beginPath()
    ctx.roundRect(hx - neckW, neckY - scarfH * 0.48, neckW * 2, scarfH, scarfH * 0.5)
    ctx.fillStyle = mainColor
    ctx.fill()
    ctx.strokeStyle = 'rgba(30, 22, 18, 0.22)'
    ctx.lineWidth = 0.75
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(hx - neckW * 0.68, neckY + scarfH * 0.02)
    ctx.lineTo(hx + neckW * 0.68, neckY + scarfH * 0.02)
    ctx.strokeStyle = stripeColor
    ctx.lineWidth = Math.max(1.2, scarfH * 0.24)
    ctx.lineCap = 'round'
    ctx.stroke()

    if (v === 'santa') {
      const bellX = hx - neckW * 0.12
      const bellY = neckY + scarfH * 0.46
      const bellR = Math.max(2.0, rh * 0.19)
      const bg = ctx.createRadialGradient(bellX - bellR * 0.3, bellY - bellR * 0.3, 0.2, bellX, bellY, bellR)
      bg.addColorStop(0, '#fff4be')
      bg.addColorStop(0.55, '#ecc154')
      bg.addColorStop(1, '#b88224')
      ctx.fillStyle = bg
      ctx.beginPath()
      ctx.arc(bellX, bellY, bellR, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(110, 74, 18, 0.4)'
      ctx.lineWidth = 0.6
      ctx.stroke()
      ctx.fillStyle = '#754c12'
      ctx.beginPath()
      ctx.arc(bellX, bellY + bellR * 0.25, bellR * 0.26, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  private drawCuteFace(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    rh: number,
    v: SnowmanVariant,
    time: number
  ): void {
    const blinkCycle = (time + this.swayPhase * 1.4) % 4.4
    const blinking = blinkCycle > 4.24
    const eyeOffsetX = rh * 0.36
    const eyeY = hy - rh * 0.04
    const eyeR = Math.max(1.55, rh * 0.155)

    for (const side of [-1, 1]) {
      const ex = hx + side * eyeOffsetX
      if (blinking || (v === 'earmuff' && Math.sin(time * 0.8 + this.swayPhase) > 0.72)) {
        ctx.beginPath()
        ctx.arc(ex, eyeY + eyeR * 0.25, eyeR * 0.88, Math.PI * 1.15, Math.PI * 1.85)
        ctx.strokeStyle = '#2d241f'
        ctx.lineWidth = Math.max(1.3, rh * 0.11)
        ctx.lineCap = 'round'
        ctx.stroke()
      } else {
        ctx.fillStyle = '#2a221d'
        ctx.beginPath()
        ctx.arc(ex, eyeY, eyeR, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(ex - eyeR * 0.32, eyeY - eyeR * 0.3, eyeR * 0.38, 0, Math.PI * 2)
        ctx.fill()
        ctx.beginPath()
        ctx.arc(ex + eyeR * 0.28, eyeY + eyeR * 0.28, eyeR * 0.18, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    ctx.fillStyle = 'rgba(244, 146, 138, 0.38)'
    ctx.beginPath()
    ctx.ellipse(hx - rh * 0.52, hy + rh * 0.2, rh * 0.19, rh * 0.115, 0, 0, Math.PI * 2)
    ctx.ellipse(hx + rh * 0.52, hy + rh * 0.2, rh * 0.19, rh * 0.115, 0, 0, Math.PI * 2)
    ctx.fill()

    const noseX = hx
    const noseY = hy + rh * 0.14
    const noseLen = rh * 0.38
    const noseBase = Math.max(1.9, rh * 0.155)
    ctx.beginPath()
    ctx.moveTo(noseX - noseBase * 0.25, noseY - noseBase * 0.9)
    ctx.quadraticCurveTo(noseX + noseLen * 0.85, noseY - noseBase * 0.45, noseX + noseLen, noseY - noseBase * 0.05)
    ctx.quadraticCurveTo(noseX + noseLen * 0.85, noseY + noseBase * 0.65, noseX - noseBase * 0.25, noseY + noseBase * 0.85)
    ctx.quadraticCurveTo(noseX - noseBase * 0.9, noseY, noseX - noseBase * 0.25, noseY - noseBase * 0.9)
    ctx.closePath()
    const ng = ctx.createLinearGradient(noseX, noseY - noseBase, noseX + noseLen, noseY + noseBase)
    ng.addColorStop(0, '#ffa14e')
    ng.addColorStop(1, '#e6652c')
    ctx.fillStyle = ng
    ctx.fill()

    ctx.beginPath()
    ctx.arc(hx, hy + rh * 0.28, rh * 0.26, Math.PI * 0.18, Math.PI * 0.82)
    ctx.strokeStyle = '#3b2e28'
    ctx.lineWidth = Math.max(1.05, rh * 0.09)
    ctx.lineCap = 'round'
    ctx.stroke()
  }

  private drawHeadgear(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    rh: number,
    v: SnowmanVariant,
    time: number
  ): void {
    if (v === 'santa') {
      const topY = hy - rh * 0.72
      const tipWave = Math.sin(time * 2.8 + this.swayPhase) * 2.0
      ctx.beginPath()
      ctx.moveTo(hx - rh * 0.92, topY + rh * 0.14)
      ctx.quadraticCurveTo(hx - rh * 0.35, topY - rh * 1.18, hx + rh * 0.48, topY - rh * 0.86)
      ctx.quadraticCurveTo(hx + rh * 1.05, topY - rh * 0.6, hx + rh * 1.08 + tipWave, topY + rh * 0.02)
      ctx.quadraticCurveTo(hx + rh * 0.6, topY - rh * 0.18, hx + rh * 0.88, topY + rh * 0.14)
      ctx.closePath()
      const hg = ctx.createLinearGradient(hx - rh, topY - rh, hx + rh, topY + rh * 0.2)
      hg.addColorStop(0, '#e35547')
      hg.addColorStop(1, '#b52f28')
      ctx.fillStyle = hg
      ctx.fill()

      ctx.beginPath()
      ctx.roundRect(hx - rh * 0.98, topY - rh * 0.04, rh * 1.96, Math.max(4.5, rh * 0.38), rh * 0.22)
      ctx.fillStyle = '#fffdf9'
      ctx.fill()
      ctx.strokeStyle = 'rgba(130, 152, 180, 0.3)'
      ctx.lineWidth = 0.7
      ctx.stroke()

      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(hx + rh * 1.06 + tipWave, topY + rh * 0.06, Math.max(2.6, rh * 0.28), 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(130, 152, 180, 0.28)'
      ctx.lineWidth = 0.65
      ctx.stroke()
      return
    }

    if (v === 'beanie') {
      const topY = hy - rh * 0.68
      ctx.beginPath()
      ctx.arc(hx, topY + rh * 0.08, rh * 0.9, Math.PI, 0)
      ctx.closePath()
      const bg = ctx.createLinearGradient(hx - rh, topY - rh, hx + rh, topY)
      bg.addColorStop(0, '#4f856f')
      bg.addColorStop(1, '#335a4a')
      ctx.fillStyle = bg
      ctx.fill()

      ctx.strokeStyle = '#f2e2b8'
      ctx.lineWidth = Math.max(1.5, rh * 0.14)
      ctx.beginPath()
      ctx.moveTo(hx - rh * 0.78, topY - rh * 0.28)
      ctx.quadraticCurveTo(hx, topY - rh * 0.42, hx + rh * 0.78, topY - rh * 0.28)
      ctx.stroke()

      ctx.beginPath()
      ctx.roundRect(hx - rh * 0.98, topY - rh * 0.08, rh * 1.96, Math.max(4.8, rh * 0.38), rh * 0.19)
      ctx.fillStyle = '#3f6e5b'
      ctx.fill()
      ctx.strokeStyle = 'rgba(26, 46, 38, 0.28)'
      ctx.lineWidth = 0.7
      ctx.stroke()

      ctx.strokeStyle = 'rgba(255, 250, 232, 0.28)'
      ctx.lineWidth = 0.9
      for (let i = -3; i <= 3; i++) {
        const sx = hx + i * rh * 0.24
        ctx.beginPath()
        ctx.moveTo(sx, topY - rh * 0.03)
        ctx.lineTo(sx, topY + rh * 0.24)
        ctx.stroke()
      }

      ctx.fillStyle = '#fbf1d8'
      ctx.beginPath()
      ctx.arc(hx, topY - rh * 0.9, Math.max(3.0, rh * 0.32), 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = 'rgba(130, 110, 74, 0.26)'
      ctx.lineWidth = 0.65
      ctx.stroke()
      return
    }

    if (v === 'earmuff') {
      ctx.beginPath()
      ctx.arc(hx, hy - rh * 0.05, rh * 1.02, Math.PI * 1.08, Math.PI * 1.92)
      ctx.strokeStyle = '#cf4a47'
      ctx.lineWidth = Math.max(2.2, rh * 0.22)
      ctx.lineCap = 'round'
      ctx.stroke()

      for (const side of [-1, 1]) {
        const ex = hx + side * rh * 1.0
        const ey = hy - rh * 0.02
        ctx.beginPath()
        ctx.ellipse(ex, ey, rh * 0.34, rh * 0.44, side * 0.14, 0, Math.PI * 2)
        ctx.fillStyle = '#e87a77'
        ctx.fill()
        ctx.strokeStyle = 'rgba(120, 42, 40, 0.22)'
        ctx.lineWidth = 0.7
        ctx.stroke()
        ctx.beginPath()
        ctx.ellipse(ex - side * rh * 0.05, ey - rh * 0.1, rh * 0.14, rh * 0.2, side * 0.14, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(255, 240, 238, 0.5)'
        ctx.fill()
      }
      return
    }

    if (v === 'tophat') {
      const brimY = hy - rh * 0.72
      ctx.save()
      ctx.translate(hx, brimY)
      ctx.rotate(-0.08)

      const cw = rh * 1.18
      const ch = rh * 0.92
      ctx.beginPath()
      ctx.roundRect(-cw * 0.5, -ch, cw, ch + 1, rh * 0.14)
      const tg = ctx.createLinearGradient(-cw * 0.5, -ch, cw * 0.5, 0)
      tg.addColorStop(0, '#44413e')
      tg.addColorStop(0.55, '#2b2826')
      tg.addColorStop(1, '#1e1c1a')
      ctx.fillStyle = tg
      ctx.fill()

      ctx.fillStyle = '#993238'
      ctx.fillRect(-cw * 0.5, -rh * 0.28, cw, rh * 0.24)

      ctx.beginPath()
      ctx.roundRect(-rh * 1.05, -rh * 0.08, rh * 2.1, Math.max(3.6, rh * 0.24), rh * 0.12)
      ctx.fillStyle = '#252220'
      ctx.fill()

      const fx = rh * 0.42
      const fy = -rh * 0.16
      ctx.fillStyle = '#487956'
      ctx.beginPath()
      ctx.ellipse(fx - rh * 0.18, fy - rh * 0.06, rh * 0.2, rh * 0.09, -0.45, 0, Math.PI * 2)
      ctx.ellipse(fx + rh * 0.18, fy - rh * 0.08, rh * 0.2, rh * 0.09, 0.45, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#d84539'
      ctx.beginPath()
      ctx.arc(fx - rh * 0.06, fy, Math.max(1.2, rh * 0.1), 0, Math.PI * 2)
      ctx.arc(fx + rh * 0.08, fy + rh * 0.02, Math.max(1.1, rh * 0.09), 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      return
    }

    // beret
    const eyeY = hy - rh * 0.04
    const eyeOffsetX = rh * 0.36
    const glassR = Math.max(2.6, rh * 0.25)
    ctx.strokeStyle = '#c5994d'
    ctx.lineWidth = Math.max(0.95, rh * 0.075)
    ctx.beginPath()
    ctx.arc(hx - eyeOffsetX, eyeY, glassR, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(hx + eyeOffsetX, eyeY, glassR, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(hx - eyeOffsetX + glassR, eyeY)
    ctx.lineTo(hx + eyeOffsetX - glassR, eyeY)
    ctx.stroke()

    ctx.save()
    ctx.translate(hx + rh * 0.04, hy - rh * 0.72)
    ctx.rotate(0.14)
    ctx.beginPath()
    ctx.ellipse(0, 0, rh * 1.02, rh * 0.42, 0, 0, Math.PI * 2)
    const brg = ctx.createRadialGradient(-rh * 0.25, -rh * 0.14, 0.5, 0, 0, rh * 1.05)
    brg.addColorStop(0, '#c68a52')
    brg.addColorStop(0.65, '#9d6233')
    brg.addColorStop(1, '#784822')
    ctx.fillStyle = brg
    ctx.fill()
    ctx.strokeStyle = 'rgba(66, 36, 14, 0.28)'
    ctx.lineWidth = 0.7
    ctx.stroke()
    ctx.strokeStyle = '#784822'
    ctx.lineWidth = Math.max(1.5, rh * 0.13)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(0, -rh * 0.36)
    ctx.lineTo(rh * 0.05, -rh * 0.54)
    ctx.stroke()
    ctx.restore()
  }

  private drawCuteTwigArm(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    dir: 1 | -1,
    len: number,
    angle: number
  ): void {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.strokeStyle = '#7b563a'
    ctx.lineWidth = Math.max(2.0, len * 0.105)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(dir * len * 0.45, -len * 0.1, dir * len, -len * 0.3)
    ctx.stroke()

    ctx.lineWidth = Math.max(1.4, len * 0.075)
    ctx.beginPath()
    ctx.moveTo(dir * len * 0.62, -len * 0.18)
    ctx.lineTo(dir * len * 0.82, -len * 0.52)
    ctx.moveTo(dir * len * 0.7, -len * 0.2)
    ctx.lineTo(dir * len * 0.96, -len * 0.06)
    ctx.stroke()
    ctx.restore()
  }
}
