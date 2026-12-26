/**
 * Physics —— 原生 2D 物理引擎（零第三方依赖）
 * 处理滚动阻尼、多轮迭代圆-圆弹性碰撞（雪球↔雪球、雪球↔雪人、雪人↔雪人）、
 * 边缘失重掉落、跨层承接、底边微弹溅雪消融，以及双球接触合成判定。
 */
import type { SnowConfig, SnowballPair } from './types'
import type { BottomSnowBank, SnowLayer } from './SnowLayer'
import type { Snowball } from './Snowball'
import type { Snowman } from './Snowman'
import type { Snowfall } from './Snowfall'

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

export class Physics {
  private readonly cfg: SnowConfig

  constructor(cfg: SnowConfig) {
    this.cfg = cfg
  }

  /**
   * 推进一帧物理模拟，自动回收完全消融的实体。
   */
  public step(
    dt: number,
    viewW: number,
    viewH: number,
    layers: SnowLayer[],
    snowballs: Snowball[],
    snowmen: Snowman[],
    snowfall: Snowfall,
    bottomSnow?: BottomSnowBank | null
  ): void {
    // 1. 更新雪球运动与支撑约束
    for (const b of snowballs) {
      // 弹性挤压形变快速复原
      b.squashX += (1 - b.squashX) * Math.min(1, dt * 13)
      b.squashY += (1 - b.squashY) * Math.min(1, dt * 13)

      if (b.beingDragged) {
        if (b.layer) {
          if (!b.layer.isWithinSupport(b.x, 4)) {
            b.layer = null
            b.falling = true
          } else {
            b.y = b.layer.getSurfaceY(b.x) - b.r * 0.88
          }
        }
        continue
      }

      if (b.grounded) {
        b.meltTimer += dt
        if (b.meltTimer > this.cfg.meltDelay) {
          const p = (b.meltTimer - this.cfg.meltDelay) / this.cfg.meltDuration
          b.opacity = Math.max(0, 1 - p)
        }
        b.vx *= Math.exp(-8 * dt)
        b.x += b.vx * dt
        b.angle += (b.vx * dt) / Math.max(4, b.r)
        continue
      }

      if (b.layer && !b.falling) {
        const damp = Math.exp(-this.cfg.rollDamping * dt)
        b.vx *= damp
        if (Math.abs(b.vx) < 2) b.vx = 0

        const prevX = b.x
        b.x += b.vx * dt
        b.angle += (b.x - prevX) / Math.max(4, b.r)

        if (!b.layer.isWithinSupport(b.x, 2)) {
          // 失去卡片顶边支撑：进入自由落体
          b.layer = null
          b.falling = true
          b.vy = Math.max(b.vy, 10)
        } else {
          // 贴合积雪表面起伏，并加上极轻的坡度滑落力
          const hLeft = b.layer.getHeightAt(b.x - 4)
          const hRight = b.layer.getHeightAt(b.x + 4)
          const slope = (hRight - hLeft) / 8
          b.vx -= slope * 130 * dt
          b.y = b.layer.getSurfaceY(b.x) - b.r * 0.88
          b.vy = 0
        }
      } else {
        // 自由落体或空中飞行
        const prevY = b.y
        b.vx *= Math.exp(-this.cfg.airDamping * dt)
        b.vy += this.cfg.gravity * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.angle += (b.vx * dt) / Math.max(4, b.r)

        // 尝试被下方其他目标元素的积雪层接住
        if (b.vy > 0) {
          for (const layer of layers) {
            if (!layer.isVisible(viewW, viewH)) continue
            if (!layer.isWithinSupport(b.x, 0)) continue
            const surfY = layer.getSurfaceY(b.x)
            if (prevY + b.r * 0.88 <= surfY + 12 && b.y + b.r * 0.88 >= surfY) {
              if (b.vy > 180) {
                snowfall.emitSplash(b.x, surfY, Math.min(10, Math.round(b.r * 0.4)), {
                  speedMin: 40,
                  speedMax: 140,
                  angleMin: -Math.PI * 0.9,
                  angleMax: -Math.PI * 0.1
                })
                b.squashX = 1.2
                b.squashY = 0.82
              }
              b.layer = layer
              b.falling = false
              b.y = surfY - b.r * 0.88
              b.vy = 0
              break
            }
          }
        }

        // 触及底部固定积雪雪面（若未启用则用视口底边）：轻弹 + 溅雪 + 随后静止消融
        const groundY = bottomSnow ? bottomSnow.getSurfaceY(b.x) + 4 : viewH
        const floorY = groundY - b.r * 0.88
        if (b.y >= floorY) {
          const impactVy = b.vy
          b.y = floorY
          if (impactVy > 95) {
            b.vy = -impactVy * this.cfg.floorBounce
            b.vx *= 0.78
            b.squashX = 1.22
            b.squashY = 0.78
            snowfall.emitSplash(b.x, groundY - 2, Math.min(14, Math.max(4, Math.round(impactVy * 0.02))), {
              speedMin: 55,
              speedMax: 180,
              angleMin: -Math.PI * 0.92,
              angleMax: -Math.PI * 0.08
            })
          } else {
            b.vy = 0
            b.grounded = true
          }
        }

        // 屏幕左右边界轻挡，防止完全飞出视野看不到反弹
        if (b.x - b.r < 0) {
          b.x = b.r
          b.vx = Math.abs(b.vx) * 0.45
        } else if (b.x + b.r > viewW) {
          b.x = viewW - b.r
          b.vx = -Math.abs(b.vx) * 0.45
        }
      }
    }

    // 2. 更新小雪人运动、待机弹簧与掉落翻滚
    for (const m of snowmen) {
      m.age += dt
      m.squashX += (1 - m.squashX) * Math.min(1, dt * 11)
      m.squashY += (1 - m.squashY) * Math.min(1, dt * 11)

      // 撞击摇摆弹簧复原
      const springAcc = -m.hitTilt * 42 - m.hitTiltVel * 6.5
      m.hitTiltVel += springAcc * dt
      m.hitTilt += m.hitTiltVel * dt

      if (m.beingDragged) {
        if (m.layer) {
          if (!m.layer.isWithinSupport(m.x, 4)) {
            m.layer = null
            m.falling = true
            m.vy = 12
            m.angularVel = (m.vx >= 0 ? 1 : -1) * clamp(Math.abs(m.vx) * 0.02 + 2.4, 2.2, 6.5)
            m.beingDragged = false
          } else {
            m.y = m.layer.getSurfaceY(m.x) - m.rBody * 0.9
          }
        }
        continue
      }

      if (m.grounded) {
        m.meltTimer += dt
        if (m.meltTimer > this.cfg.meltDelay + 0.6) {
          const p = (m.meltTimer - (this.cfg.meltDelay + 0.6)) / this.cfg.meltDuration
          m.opacity = Math.max(0, 1 - p)
        }
        m.vx *= Math.exp(-8 * dt)
        m.x += m.vx * dt
        continue
      }

      if (m.layer && !m.falling) {
        m.vx *= Math.exp(-(this.cfg.rollDamping * 1.15) * dt)
        if (Math.abs(m.vx) < 2) m.vx = 0
        m.x += m.vx * dt

        if (!m.layer.isWithinSupport(m.x, 3)) {
          m.layer = null
          m.falling = true
          m.vy = 12
          m.angularVel = (m.vx >= 0 ? 1 : -1) * clamp(Math.abs(m.vx) * 0.02 + 2.4, 2.2, 6.5)
        } else {
          m.y = m.layer.getSurfaceY(m.x) - m.rBody * 0.9
          m.vy = 0
          m.rotation = 0
        }
      } else {
        const prevY = m.y
        m.vx *= Math.exp(-this.cfg.airDamping * dt)
        m.vy += this.cfg.gravity * dt
        m.x += m.vx * dt
        m.y += m.vy * dt
        m.rotation += m.angularVel * dt

        if (m.vy > 0) {
          for (const layer of layers) {
            if (!layer.isVisible(viewW, viewH)) continue
            if (!layer.isWithinSupport(m.x, 0)) continue
            const surfY = layer.getSurfaceY(m.x)
            if (prevY + m.rBody * 0.9 <= surfY + 12 && m.y + m.rBody * 0.9 >= surfY) {
              m.layer = layer
              m.falling = false
              m.y = surfY - m.rBody * 0.9
              m.vy = 0
              m.rotation = 0
              m.angularVel = 0
              m.bump(m.vx * 0.4)
              snowfall.emitSplash(m.x, surfY, 8, { speedMin: 40, speedMax: 130 })
              break
            }
          }
        }

        const groundY = bottomSnow ? bottomSnow.getSurfaceY(m.x) + 4 : viewH
        const floorY = groundY - m.rBody * 0.9
        if (m.y >= floorY) {
          const impactVy = m.vy
          m.y = floorY
          if (impactVy > 110) {
            m.vy = -impactVy * (this.cfg.floorBounce * 0.85)
            m.vx *= 0.72
            m.angularVel *= 0.55
            m.squashX = 1.2
            m.squashY = 0.8
            snowfall.emitSplash(m.x, groundY - 2, Math.min(18, Math.round(impactVy * 0.024)), {
              speedMin: 60,
              speedMax: 190
            })
          } else {
            m.vy = 0
            m.angularVel *= 0.2
            m.grounded = true
          }
        }

        if (m.x - m.rBody < 0) {
          m.x = m.rBody
          m.vx = Math.abs(m.vx) * 0.4
        } else if (m.x + m.rBody > viewW) {
          m.x = viewW - m.rBody
          m.vx = -Math.abs(m.vx) * 0.4
        }
      }
    }

    // 3. 多轮圆-圆弹性碰撞解算（雪球↔雪球、雪球↔雪人、雪人↔雪人）
    const iterations = 3
    for (let it = 0; it < iterations; it++) {
      // 雪球 vs 雪球
      for (let i = 0; i < snowballs.length; i++) {
        for (let j = i + 1; j < snowballs.length; j++) {
          this.resolveBallBall(snowballs[i], snowballs[j], snowfall, it === 0)
        }
      }
      // 雪球 vs 雪人
      for (const b of snowballs) {
        for (const m of snowmen) {
          this.resolveBallMan(b, m, snowfall, it === 0)
        }
      }
      // 雪人 vs 雪人
      for (let i = 0; i < snowmen.length; i++) {
        for (let j = i + 1; j < snowmen.length; j++) {
          this.resolveManMan(snowmen[i], snowmen[j])
        }
      }
    }

    // 4. 清理完全消融的实体
    for (let i = snowballs.length - 1; i >= 0; i--) {
      if (snowballs[i].opacity <= 0.01) snowballs.splice(i, 1)
    }
    for (let i = snowmen.length - 1; i >= 0; i--) {
      if (snowmen[i].opacity <= 0.01) snowmen.splice(i, 1)
    }
  }

  private resolveBallBall(a: Snowball, b: Snowball, snowfall: Snowfall, emitFx: boolean): void {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const minDist = a.r + b.r
    const distSq = dx * dx + dy * dy
    if (distSq >= minDist * minDist) return

    const dist = Math.sqrt(distSq) || 0.001
    const nx = dx / dist
    const ny = dy / dist
    const overlap = minDist - dist

    const invA = a.beingDragged ? 0.08 : 1 / a.mass
    const invB = b.beingDragged ? 0.08 : 1 / b.mass
    const invSum = invA + invB

    // 位置分离
    const pushX = nx * overlap
    const pushY = ny * overlap
    a.x -= pushX * (invA / invSum)
    a.y -= pushY * (invA / invSum)
    b.x += pushX * (invB / invSum)
    b.y += pushY * (invB / invSum)

    // 同一顶部支撑层上的球碰撞主要传递横向滚动速度
    const rvx = b.vx - a.vx
    const rvy = b.vy - a.vy
    const velAlongNormal = rvx * nx + rvy * ny
    if (velAlongNormal > 0) return

    const e = this.cfg.restitution
    const j = (-(1 + e) * velAlongNormal) / invSum
    const impX = j * nx
    const impY = j * ny

    if (!a.beingDragged) {
      a.vx -= impX * invA
      if (a.falling) a.vy -= impY * invA
    }
    if (!b.beingDragged) {
      b.vx += impX * invB
      if (b.falling) b.vy += impY * invB
    }

    // 拖动推动雪球时给予稳定推进速度，确保能爽快把别人推下边缘
    if (a.beingDragged && !b.beingDragged) {
      b.vx += (a.vx - b.vx) * 0.42
      if (b.layer && !b.layer.isWithinSupport(b.x, 2)) {
        b.layer = null
        b.falling = true
      }
    } else if (b.beingDragged && !a.beingDragged) {
      a.vx += (b.vx - a.vx) * 0.42
      if (a.layer && !a.layer.isWithinSupport(a.x, 2)) {
        a.layer = null
        a.falling = true
      }
    }

    if (emitFx && Math.abs(velAlongNormal) > 55) {
      const cx = a.x + nx * a.r
      const cy = a.y + ny * a.r
      a.squashX = 0.9
      a.squashY = 1.1
      b.squashX = 0.9
      b.squashY = 1.1
      snowfall.emitSplash(cx, cy, Math.min(8, Math.max(2, Math.round(Math.abs(velAlongNormal) * 0.02))), {
        speedMin: 35,
        speedMax: 120
      })
    }
  }

  private resolveBallMan(b: Snowball, m: Snowman, snowfall: Snowfall, emitFx: boolean): void {
    const dx = m.x - b.x
    const dy = m.y - b.y
    const minDist = b.r + m.rBody
    const distSq = dx * dx + dy * dy
    if (distSq >= minDist * minDist) return

    const dist = Math.sqrt(distSq) || 0.001
    const nx = dx / dist
    const ny = dy / dist
    const overlap = minDist - dist

    const invB = b.beingDragged ? 0.08 : 1 / b.mass
    const invM = m.beingDragged ? 0.08 : 1 / m.mass
    const invSum = invB + invM

    b.x -= nx * overlap * (invB / invSum)
    b.y -= ny * overlap * (invB / invSum)
    m.x += nx * overlap * (invM / invSum)
    if (m.falling) m.y += ny * overlap * (invM / invSum)

    const rvx = m.vx - b.vx
    const rvy = m.vy - b.vy
    const velAlongNormal = rvx * nx + rvy * ny
    if (velAlongNormal > 0) return

    const e = this.cfg.restitution * 0.9
    const j = (-(1 + e) * velAlongNormal) / invSum
    const impX = j * nx
    const impY = j * ny

    if (!b.beingDragged) {
      b.vx -= impX * invB
      if (b.falling) b.vy -= impY * invB
    }
    if (!m.beingDragged) {
      m.vx += impX * invM
      if (m.falling) m.vy += impY * invM
    }

    if (b.beingDragged && !m.beingDragged) {
      m.vx += (b.vx - m.vx) * 0.45
    } else if (m.beingDragged && !b.beingDragged) {
      b.vx += (m.vx - b.vx) * 0.45
      if (b.layer && !b.layer.isWithinSupport(b.x, 2)) {
        b.layer = null
        b.falling = true
      }
    }

    if (m.layer && !m.layer.isWithinSupport(m.x, 3)) {
      m.layer = null
      m.falling = true
      m.vy = 10
      m.angularVel = (m.vx >= 0 ? 1 : -1) * clamp(Math.abs(m.vx) * 0.025 + 2.8, 2.4, 7)
    }

    if (emitFx && Math.abs(velAlongNormal) > 38) {
      m.bump(impX * invM)
      const cx = b.x + nx * b.r
      const cy = b.y + ny * b.r
      snowfall.emitSplash(cx, cy, 5, { speedMin: 35, speedMax: 110 })
    }
  }

  private resolveManMan(a: Snowman, b: Snowman): void {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const minDist = a.rBody + b.rBody
    const distSq = dx * dx + dy * dy
    if (distSq >= minDist * minDist) return

    const dist = Math.sqrt(distSq) || 0.001
    const nx = dx / dist
    const overlap = minDist - dist
    const invA = a.beingDragged ? 0.08 : 1 / a.mass
    const invB = b.beingDragged ? 0.08 : 1 / b.mass
    const invSum = invA + invB

    a.x -= nx * overlap * (invA / invSum)
    b.x += nx * overlap * (invB / invSum)

    const rvx = b.vx - a.vx
    const velAlongNormal = rvx * nx
    if (velAlongNormal > 0) return

    const j = (-(1 + 0.45) * velAlongNormal) / invSum
    if (!a.beingDragged) a.vx -= j * nx * invA
    if (!b.beingDragged) b.vx += j * nx * invB

    if (a.beingDragged && !b.beingDragged) {
      b.vx += (a.vx - b.vx) * 0.45
      if (Math.abs(velAlongNormal) > 25) b.bump(j * nx * invB)
      if (b.layer && !b.layer.isWithinSupport(b.x, 3)) {
        b.layer = null
        b.falling = true
        b.vy = 10
        b.angularVel = (b.vx >= 0 ? 1 : -1) * clamp(Math.abs(b.vx) * 0.025 + 2.8, 2.4, 7)
      }
    } else if (b.beingDragged && !a.beingDragged) {
      a.vx += (b.vx - a.vx) * 0.45
      if (Math.abs(velAlongNormal) > 25) a.bump(-j * nx * invA)
      if (a.layer && !a.layer.isWithinSupport(a.x, 3)) {
        a.layer = null
        a.falling = true
        a.vy = 10
        a.angularVel = (a.vx >= 0 ? 1 : -1) * clamp(Math.abs(a.vx) * 0.025 + 2.8, 2.4, 7)
      }
    }
  }

  /**
   * 实时检测处于接触/碰撞状态的雪球对（容差严格为 mergeTolerance = 6px）。
   * 只有未掉落、未接地、未在拖拽中的雪球才会进入可合成提示。
   */
  public findContactPairs(snowballs: Snowball[]): SnowballPair[] {
    for (const b of snowballs) {
      b.pairHighlight = false
    }

    const pairs: SnowballPair[] = []
    const tol = this.cfg.mergeTolerance

    for (let i = 0; i < snowballs.length; i++) {
      const a = snowballs[i]
      if (a.falling || a.grounded || a.beingDragged) continue
      for (let j = i + 1; j < snowballs.length; j++) {
        const b = snowballs[j]
        if (b.falling || b.grounded || b.beingDragged) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const maxDist = a.r + b.r + tol
        if (dx * dx + dy * dy <= maxDist * maxDist) {
          a.pairHighlight = true
          b.pairHighlight = true
          pairs.push({ aId: a.id, bId: b.id })
        }
      }
    }
    return pairs
  }
}
