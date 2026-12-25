/**
 * Snowball —— 立体雪球实体
 * 半径严格遵循面积守恒：r = sqrt(r² + Δsnow * areaGain)，
 * 支持旋转雪质纹理、立体明暗层次、悬停/双球接触合成高亮与边缘掉落消融。
 */
import type { SnowLayer } from './SnowLayer'

export class Snowball {
  public readonly id: number
  public x: number
  public y: number
  public vx = 0
  public vy = 0
  public r: number
  public angle = 0
  public layer: SnowLayer | null
  public falling = false
  public grounded = false
  public meltTimer = 0
  public opacity = 1
  public beingDragged = false
  public squashX = 1
  public squashY = 1
  public pairHighlight = false
  public hovered = false

  constructor(id: number, x: number, y: number, r: number, layer: SnowLayer | null) {
    this.id = id
    this.x = x
    this.y = y
    this.r = r
    this.layer = layer
  }

  /** 按面积守恒公式增大半径（受 maxR 上限约束） */
  public growByArea(deltaArea: number, areaGain: number, maxR: number): number {
    if (deltaArea <= 0 || this.r >= maxR) return 0
    const prevR = this.r
    const nextR = Math.min(maxR, Math.sqrt(this.r * this.r + deltaArea * areaGain))
    this.r = nextR
    return nextR - prevR
  }

  public get mass(): number {
    return Math.max(1, this.r * this.r)
  }

  public hitTest(px: number, py: number, padding = 6): boolean {
    const dx = px - this.x
    const dy = py - this.y
    const rr = this.r + padding
    return dx * dx + dy * dy <= rr * rr
  }

  public draw(ctx: CanvasRenderingContext2D, time: number, emphasizeMerge: boolean): void {
    if (this.opacity <= 0.01) return
    const r = this.r

    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, this.opacity))

    // 双球接触并悬停时的微动脉冲提示
    const pulse = emphasizeMerge ? 1 + Math.sin(time * 8.5 + this.id) * 0.045 : 1
    const drawSx = this.squashX * pulse
    const drawSy = this.squashY * (emphasizeMerge ? 1 - Math.sin(time * 8.5 + this.id) * 0.03 : 1)

    // 1. 支撑面接触椭圆阴影（位于雪球底部）
    if (this.layer || this.grounded) {
      const shadowY = this.y + r * 0.88
      const shadowRx = r * 0.84 * drawSx
      const shadowRy = Math.max(2.2, r * 0.24)
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(this.x, shadowY, shadowRx, shadowRy, 0, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(35, 52, 78, 0.24)'
      ctx.fill()
      ctx.restore()
    }

    // 2. 双球可合成高亮光环（仅悬停到任意一颗相邻雪球时点亮整对）
    if (emphasizeMerge) {
      ctx.save()
      const haloR = r + 5 + Math.sin(time * 7) * 1.4
      ctx.beginPath()
      ctx.arc(this.x, this.y, haloR, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(201, 169, 110, 0.92)'
      ctx.lineWidth = 2
      ctx.setLineDash([4, 3])
      ctx.lineDashOffset = -time * 16
      ctx.stroke()
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(this.x, this.y, haloR - 1.5, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(223, 195, 141, 0.16)'
      ctx.fill()
      ctx.restore()
    } else if (this.pairHighlight) {
      // 未悬停但处于接触态时给予极淡柔金呼吸提示
      ctx.save()
      ctx.beginPath()
      ctx.arc(this.x, this.y, r + 2.5, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(201, 169, 110, ${0.22 + 0.12 * Math.sin(time * 3.5)})`
      ctx.lineWidth = 1.2
      ctx.stroke()
      ctx.restore()
    }

    // 3. 雪球主体（支持挤压形变与滚动旋转）
    ctx.translate(this.x, this.y)
    ctx.scale(drawSx, drawSy)

    // 离轴 3D 径向渐变：左上高光亮白 → 右下冷冰蓝灰，重叠时层次分明
    const grad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.08, r * 0.08, r * 0.1, r * 1.12)
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(0.44, '#f3f8fe')
    grad.addColorStop(0.78, '#d4e2f2')
    grad.addColorStop(1, '#a9bfd9')

    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fillStyle = grad
    ctx.fill()

    // 清晰细腻的冷灰蓝轮廓线，避免多球重叠糊成一团
    ctx.strokeStyle = emphasizeMerge ? 'rgba(196, 158, 92, 0.85)' : 'rgba(118, 146, 180, 0.45)'
    ctx.lineWidth = emphasizeMerge ? 1.5 : 1.0
    ctx.stroke()

    // 4. 随 angle 旋转的微妙雪质斑点与反光弧，滚动手感真实可见
    ctx.save()
    ctx.beginPath()
    ctx.arc(0, 0, Math.max(1, r - 0.8), 0, Math.PI * 2)
    ctx.clip()
    ctx.rotate(this.angle)

    const specks: Array<[number, number, number]> = [
      [-0.36, 0.22, 0.16],
      [0.34, -0.18, 0.13],
      [0.18, 0.42, 0.14],
      [-0.12, -0.45, 0.1]
    ]
    for (const [sx, sy, sr] of specks) {
      ctx.beginPath()
      ctx.arc(sx * r, sy * r, Math.max(0.8, sr * r), 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(155, 182, 214, 0.2)'
      ctx.fill()
    }
    ctx.restore()

    // 5. 顶左侧柔亮镜面高光点
    ctx.beginPath()
    ctx.ellipse(-r * 0.3, -r * 0.34, r * 0.26, r * 0.15, -Math.PI * 0.22, 0, Math.PI * 2)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)'
    ctx.fill()

    ctx.restore()
  }
}
