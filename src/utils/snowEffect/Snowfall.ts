/**
 * Snowfall —— 全局飘雪粒子与交互飞溅粒子系统
 * 负责全屏正弦摆动飘雪、命中积雪层时的堆积触发，以及铲雪/碰撞/落地/合成庆祝粒子。
 */
import type { SnowConfig, SnowFlake, SplashOptions, SplashParticle } from './types'
import type { BottomSnowBank, SnowLayer } from './SnowLayer'

const MAX_SPLASH_PARTICLES = 260

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min)
}

export class Snowfall {
  public flakes: SnowFlake[] = []
  public splashes: SplashParticle[] = []
  private readonly cfg: SnowConfig
  private width = 0
  private height = 0

  constructor(cfg: SnowConfig) {
    this.cfg = cfg
  }

  public init(width: number, height: number): void {
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    this.flakes = []
    for (let i = 0; i < this.cfg.flakeCount; i++) {
      this.flakes.push(this.createFlake(true))
    }
  }

  public resize(width: number, height: number): void {
    const prevW = this.width || width
    const prevH = this.height || height
    this.width = Math.max(1, width)
    this.height = Math.max(1, height)
    const sx = prevW > 0 ? this.width / prevW : 1
    const sy = prevH > 0 ? this.height / prevH : 1
    for (const f of this.flakes) {
      f.x *= sx
      f.y *= sy
    }
  }

  private createFlake(scatterY: boolean): SnowFlake {
    // 景深分层：小雪慢飘淡薄、中雪柔和、少量近景大雪微光立体
    const depth = Math.random()
    const r = depth < 0.55 ? rand(1.1, 2.0) : depth < 0.88 ? rand(2.0, 3.2) : rand(3.2, 4.4)
    const speedY = depth < 0.55 ? rand(26, 48) : depth < 0.88 ? rand(44, 72) : rand(64, 96)
    return {
      x: rand(-20, this.width + 20),
      y: scatterY ? rand(-20, this.height) : rand(-60, -8),
      r,
      speedY,
      driftAmp: rand(12, 34),
      driftFreq: rand(0.6, 1.55),
      phase: rand(0, Math.PI * 2),
      opacity: depth < 0.55 ? rand(0.45, 0.72) : rand(0.7, 0.94),
      wobble: rand(0, Math.PI * 2),
      twinkle: rand(0.8, 2.1),
      soft: depth > 0.72
    }
  }

  private respawnFlake(f: SnowFlake): void {
    const fresh = this.createFlake(false)
    f.x = fresh.x
    f.y = fresh.y
    f.r = fresh.r
    f.speedY = fresh.speedY
    f.driftAmp = fresh.driftAmp
    f.driftFreq = fresh.driftFreq
    f.phase = fresh.phase
    f.opacity = fresh.opacity
    f.wobble = fresh.wobble
    f.twinkle = fresh.twinkle
    f.soft = fresh.soft
  }

  public emitSplash(x: number, y: number, count: number, options?: SplashOptions): void {
    const speedMin = options?.speedMin ?? 45
    const speedMax = options?.speedMax ?? 160
    const angleMin = options?.angleMin ?? -Math.PI
    const angleMax = options?.angleMax ?? 0
    const radiusMin = options?.radiusMin ?? 1.4
    const radiusMax = options?.radiusMax ?? 3.4
    const lifeMin = options?.lifeMin ?? 0.35
    const lifeMax = options?.lifeMax ?? 0.78
    const gravityScale = options?.gravityScale ?? 0.52
    const kind = options?.kind ?? 'snow'
    const colors = options?.colors

    for (let i = 0; i < count; i++) {
      if (this.splashes.length >= MAX_SPLASH_PARTICLES) {
        this.splashes.shift()
      }
      const angle = rand(angleMin, angleMax)
      const speed = rand(speedMin, speedMax)
      const maxLife = rand(lifeMin, lifeMax)
      const color = colors && colors.length > 0 ? colors[i % colors.length] : '#f4f9ff'
      this.splashes.push({
        x: x + rand(-4, 4),
        y: y + rand(-3, 3),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: rand(radiusMin, radiusMax),
        life: 0,
        maxLife,
        gravityScale,
        kind,
        color
      })
    }
  }

  public update(
    dt: number,
    width: number,
    height: number,
    layers: SnowLayer[],
    time: number,
    bottomSnow?: BottomSnowBank | null
  ): void {
    this.width = width
    this.height = height

    // 1. 更新飘雪粒子并检测命中积雪层表面
    for (const f of this.flakes) {
      const prevY = f.y
      f.y += f.speedY * dt
      f.x += Math.sin(time * f.driftFreq + f.phase) * f.driftAmp * dt

      // 横向循环
      if (f.x < -30) f.x = width + 24
      else if (f.x > width + 30) f.x = -24

      // 检测是否落到某个目标元素的顶部积雪上
      let landed = false
      for (const layer of layers) {
        if (!layer.isVisible(width, height)) continue
        if (f.x < layer.left + 4 || f.x > layer.right - 4) continue
        const surfaceY = layer.getSurfaceY(f.x)
        if (prevY <= surfaceY + 4 && f.y >= surfaceY) {
          layer.deposit(f.x, this.cfg.depositAmount * (0.55 + f.r * 0.25))
          // 偶尔迸出一颗极小的落雪微光
          if (f.r > 2.6 && Math.random() < 0.22) {
            this.emitSplash(f.x, surfaceY, 1, {
              speedMin: 16,
              speedMax: 42,
              angleMin: -Math.PI * 0.85,
              angleMax: -Math.PI * 0.15,
              radiusMin: 0.9,
              radiusMax: 1.6,
              lifeMin: 0.2,
              lifeMax: 0.4,
              gravityScale: 0.35
            })
          }
          landed = true
          break
        }
      }

      const bottomLimitY = bottomSnow ? bottomSnow.getSurfaceY(f.x) + 4 : height + 18
      if (landed || f.y > bottomLimitY) {
        if (!landed && bottomSnow && Math.random() < 0.18) {
          const surfaceY = bottomSnow.getSurfaceY(f.x)
          this.emitSplash(f.x, surfaceY, 1, {
            speedMin: 8,
            speedMax: 24,
            angleMin: -Math.PI * 0.85,
            angleMax: -Math.PI * 0.15,
            radiusMin: 0.7,
            radiusMax: 1.4,
            lifeMin: 0.2,
            lifeMax: 0.38,
            gravityScale: 0.25
          })
        }
        this.respawnFlake(f)
      }
    }

    // 2. 更新交互飞溅粒子
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const p = this.splashes[i]
      p.life += dt
      if (p.life >= p.maxLife) {
        this.splashes.splice(i, 1)
        continue
      }
      p.vy += this.cfg.gravity * p.gravityScale * dt
      p.vx *= Math.exp(-1.15 * dt)
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
  }

  public draw(ctx: CanvasRenderingContext2D, time: number): void {
    // 飘雪：柔白芯光 + 极浅冷冰蓝描边晕，浅底深底均清晰可见
    ctx.save()
    for (const f of this.flakes) {
      const alpha = f.opacity * (0.86 + 0.14 * Math.sin(time * f.twinkle + f.wobble))
      ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha))

      if (f.soft) {
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 1.45)
        g.addColorStop(0, 'rgba(255, 255, 255, 0.98)')
        g.addColorStop(0.55, 'rgba(232, 243, 255, 0.72)')
        g.addColorStop(1, 'rgba(205, 224, 245, 0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r * 1.45, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillStyle = 'rgba(250, 253, 255, 0.95)'
        ctx.beginPath()
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
        ctx.fill()
        // 浅色纸面下增强一丁点冰蓝轮廓感
        ctx.strokeStyle = 'rgba(148, 178, 210, 0.34)'
        ctx.lineWidth = 0.6
        ctx.stroke()
      }
    }

    // 交互飞溅与庆祝雪花粒子
    for (const p of this.splashes) {
      const t = p.life / p.maxLife
      const alpha = Math.max(0, 1 - t * t)
      ctx.globalAlpha = alpha

      if (p.kind === 'sparkle') {
        const sr = p.r * (1.1 - t * 0.45)
        ctx.strokeStyle = p.color
        ctx.lineWidth = 1.4
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(p.x - sr, p.y)
        ctx.lineTo(p.x + sr, p.y)
        ctx.moveTo(p.x, p.y - sr)
        ctx.lineTo(p.x, p.y + sr)
        ctx.stroke()
      } else if (p.kind === 'confetti') {
        const r = Math.max(0.8, p.r * (1 - t * 0.35))
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
        ctx.fill()
      } else {
        const r = Math.max(0.6, p.r * (1 - t * 0.4))
        ctx.fillStyle = 'rgba(255, 255, 255, 0.98)'
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = 'rgba(140, 170, 206, 0.42)'
        ctx.lineWidth = 0.5
        ctx.stroke()
      }
    }
    ctx.restore()
  }
}
