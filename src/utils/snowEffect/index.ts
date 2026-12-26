/**
 * 独立、可复用的全屏透明 Canvas 飘雪与滚雪球物理特效
 * ──────────────────────────────────────────────────────────
 * 重要前提：绝不修改页面背景色，Canvas 保持完全透明覆盖在页面之上，
 * 仅负责绘制雪花、顶部积雪、立体雪球与小雪人特效，不干扰原有交互。
 */
import {
  DEFAULT_SNOW_CONFIG,
  type SnowConfig,
  type SnowEffectHandle,
  type SnowEffectOptions,
  type SnowballPair
} from './types'
import { Snowfall } from './Snowfall'
import { BottomSnowBank, SnowLayer } from './SnowLayer'
import { Snowball } from './Snowball'
import { Snowman } from './Snowman'
import { Physics } from './Physics'

export { Snowfall, SnowLayer, BottomSnowBank, Snowball, Snowman, Physics, DEFAULT_SNOW_CONFIG }
export type { SnowConfig, SnowEffectOptions, SnowEffectHandle, SnowballPair }

type TargetInput =
  | HTMLElement
  | string
  | null
  | undefined
  | Array<HTMLElement | string | null | undefined>

function resolveElements(input: TargetInput): HTMLElement[] {
  const arr = Array.isArray(input) ? input : [input]
  const out: HTMLElement[] = []
  for (const item of arr) {
    if (!item) continue
    if (typeof item === 'string') {
      document.querySelectorAll<HTMLElement>(item).forEach((el) => {
        if (!out.includes(el)) out.push(el)
      })
    } else if (item instanceof HTMLElement) {
      if (!out.includes(item)) out.push(item)
    }
  }
  return out
}

export class SnowEffectEngine implements SnowEffectHandle {
  private readonly cfg: SnowConfig
  private readonly opts: SnowEffectOptions
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly snowfall: Snowfall
  private readonly physics: Physics
  private readonly layers: SnowLayer[] = []
  private readonly bottomSnow: BottomSnowBank | null
  private readonly snowballs: Snowball[] = []
  private readonly snowmen: Snowman[] = []

  private viewW = 0
  private viewH = 0
  private dpr = 1
  private rafId: number | null = null
  private lastTs = 0
  private elapsed = 0
  private nextId = 1
  private destroyed = false

  // 交互状态
  private contactPairs: SnowballPair[] = []
  private hoveredPairIds: Set<number> = new Set()
  private readonly seededLayerIds: Set<number> = new Set()
  private appliedCursor = ''
  private prevBodyCursor = ''
  private activeDrag: {
    pointerId: number
    ball: Snowball | null
    snowman: Snowman | null
    layer: SnowLayer | null
    startX: number
    startY: number
    lastX: number
    lastY: number
    lastTime: number
    vxEst: number
    moved: boolean
    mergePair: SnowballPair | null
    scoopAccum: number
    dragOffsetX: number
  } | null = null

  private readonly onResizeBound: () => void
  private readonly onPointerDownBound: (e: PointerEvent) => void
  private readonly onPointerMoveBound: (e: PointerEvent) => void
  private readonly onPointerUpBound: (e: PointerEvent) => void

  constructor(targets: HTMLElement[], options: SnowEffectOptions = {}) {
    this.opts = options
    this.cfg = { ...DEFAULT_SNOW_CONFIG, ...options }

    const canvas = document.createElement('canvas')
    canvas.setAttribute('data-snow-effect', 'true')
    canvas.style.position = 'fixed'
    canvas.style.inset = '0'
    canvas.style.width = '100vw'
    canvas.style.height = '100vh'
    canvas.style.pointerEvents = 'none'
    canvas.style.background = 'transparent'
    canvas.style.zIndex = String(this.cfg.zIndex)
    canvas.style.userSelect = 'none'

    const container = options.container ?? document.body
    container.appendChild(canvas)
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      canvas.remove()
      throw new Error('无法创建 2D Canvas 上下文')
    }

    this.canvas = canvas
    this.ctx = ctx
    this.snowfall = new Snowfall(this.cfg)
    this.physics = new Physics(this.cfg)
    this.bottomSnow = this.cfg.enableBottomSnow ? new BottomSnowBank(this.cfg) : null

    this.updateCanvasSize(true)
    for (const el of targets) {
      const layer = new SnowLayer(this.nextId++, el, this.cfg)
      this.layers.push(layer)
      if (layer.width >= 140) {
        this.seedStarterBallsForLayer(layer)
        this.seededLayerIds.add(layer.id)
      }
    }

    this.onResizeBound = () => this.updateCanvasSize(false)
    this.onPointerDownBound = (e) => this.handlePointerDown(e)
    this.onPointerMoveBound = (e) => this.handlePointerMove(e)
    this.onPointerUpBound = (e) => this.handlePointerUp(e)

    window.addEventListener('resize', this.onResizeBound, { passive: true })
    window.addEventListener('pointerdown', this.onPointerDownBound, { passive: false })
    window.addEventListener('pointermove', this.onPointerMoveBound, { passive: false })
    window.addEventListener('pointerup', this.onPointerUpBound, { passive: true })
    window.addEventListener('pointercancel', this.onPointerUpBound, { passive: true })

    this.lastTs = performance.now()
    this.loop(this.lastTs)
  }

  public addTarget(el: HTMLElement): void {
    if (this.destroyed) return
    if (this.layers.some((l) => l.el === el)) return
    const layer = new SnowLayer(this.nextId++, el, this.cfg)
    this.layers.push(layer)
    if (layer.width >= 140) {
      this.seedStarterBallsForLayer(layer)
      this.seededLayerIds.add(layer.id)
    }
  }

  /** 在目标卡片最右侧预置 2~3 颗大小不一的小雪球（引导用户滚雪球与合成雪人） */
  private seedStarterBallsForLayer(layer: SnowLayer): void {
    if (layer.width < 140) return
    const presets = layer.width >= 260 ? [11.5, 15.5, 9.5] : [13.5, 9.5]
    let cursorRight = layer.right - Math.max(layer.cornerRadius, presets[0]) - 10

    for (let i = 0; i < presets.length; i++) {
      const r = Math.max(8.5, Math.min(16.8, presets[i] + (Math.random() - 0.5) * 1.4))
      const x = i === 0 ? Math.min(layer.right - Math.max(layer.cornerRadius, r) - 10, cursorRight) : cursorRight - r
      const minX = layer.left + Math.max(layer.cornerRadius, r) + 8
      if (x < minX) break

      // 避开卡片上已站立的小雪人
      let blocked = false
      for (const m of this.snowmen) {
        if (!m.falling && m.layer === layer && Math.abs(x - m.x) < m.rBody + r + 8) {
          blocked = true
          break
        }
      }

      if (!blocked) {
        layer.scoop(x, r * 0.65, 0.22)
        const surfaceY = layer.getSurfaceY(x)
        const ball = new Snowball(this.nextId++, x, surfaceY - r * 0.88, r, layer)
        ball.angle = (Math.random() - 0.5) * 1.2
        this.snowballs.push(ball)
      }

      cursorRight = x - r - 12
    }
  }

  public syncLayout(): void {
    for (const layer of this.layers) {
      const { dx, dy } = layer.syncRect(false)
      if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) {
        for (const b of this.snowballs) {
          if (b.layer === layer && !b.falling) {
            b.x += dx
            b.y += dy
          }
        }
        for (const m of this.snowmen) {
          if (m.layer === layer && !m.falling) {
            m.x += dx
            m.y += dy
          }
        }
      }
      if (!this.seededLayerIds.has(layer.id) && layer.width >= 140) {
        this.seedStarterBallsForLayer(layer)
        this.seededLayerIds.add(layer.id)
      }
    }
  }

  public resetSnow(): void {
    for (let i = this.snowballs.length - 1; i >= 0; i--) {
      const b = this.snowballs[i]
      if (!b.falling && b.layer) {
        this.snowballs.splice(i, 1)
      }
    }
    this.hoveredPairIds.clear()
    this.contactPairs = []
    this.activeDrag = null
    for (const layer of this.layers) {
      layer.seedNaturalSnow()
      if (layer.width >= 140) {
        this.seedStarterBallsForLayer(layer)
        this.seededLayerIds.add(layer.id)
      }
    }
  }

  public clearEntities(): void {
    this.snowballs.length = 0
    this.snowmen.length = 0
    this.hoveredPairIds.clear()
    this.contactPairs = []
    this.setCursor('')
  }

  public destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    window.removeEventListener('resize', this.onResizeBound)
    window.removeEventListener('pointerdown', this.onPointerDownBound)
    window.removeEventListener('pointermove', this.onPointerMoveBound)
    window.removeEventListener('pointerup', this.onPointerUpBound)
    window.removeEventListener('pointercancel', this.onPointerUpBound)
    this.setCursor('')
    this.canvas.remove()
  }

  private updateCanvasSize(isInit: boolean): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this.viewW = window.innerWidth
    this.viewH = window.innerHeight
    this.canvas.width = Math.max(1, Math.floor(this.viewW * this.dpr))
    this.canvas.height = Math.max(1, Math.floor(this.viewH * this.dpr))
    this.canvas.style.width = `${this.viewW}px`
    this.canvas.style.height = `${this.viewH}px`
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)

    if (this.bottomSnow) {
      this.bottomSnow.resize(this.viewW, this.viewH)
    }

    if (isInit) {
      this.snowfall.init(this.viewW, this.viewH)
    } else {
      this.snowfall.resize(this.viewW, this.viewH)
      this.syncLayout()
    }
  }

  private isBlocked(y: number, target: EventTarget | null): boolean {
    if (this.opts.getBlockedTop) {
      const topLimit = this.opts.getBlockedTop()
      if (y <= topLimit) return true
    }
    if (this.opts.shouldIgnoreTarget && this.opts.shouldIgnoreTarget(target)) {
      return true
    }
    if (target instanceof Element) {
      if (target.closest('header, [role="dialog"], .liquid-glass-popover')) return true
    }
    return false
  }

  private findBallAt(x: number, y: number): Snowball | null {
    for (let i = this.snowballs.length - 1; i >= 0; i--) {
      const b = this.snowballs[i]
      if (!b.grounded && b.hitTest(x, y, 6)) return b
    }
    return null
  }

  private findSnowmanAt(x: number, y: number): Snowman | null {
    for (let i = this.snowmen.length - 1; i >= 0; i--) {
      const m = this.snowmen[i]
      if (!m.grounded && !m.falling && m.hitTest(x, y, 8)) return m
    }
    return null
  }

  private findPairForBall(ballId: number): SnowballPair | null {
    for (const pair of this.contactPairs) {
      if (pair.aId === ballId || pair.bId === ballId) return pair
    }
    return null
  }

  private findLayerBandAt(x: number, y: number): SnowLayer | null {
    for (const layer of this.layers) {
      if (!layer.isVisible(this.viewW, this.viewH)) continue
      if (layer.hitTestSnowBand(x, y)) return layer
    }
    return null
  }

  private setCursor(next: string): void {
    if (this.appliedCursor === next) return
    if (next) {
      if (!this.appliedCursor) {
        this.prevBodyCursor = document.body.style.cursor
      }
      document.body.style.cursor = next
    } else {
      document.body.style.cursor = this.prevBodyCursor
    }
    this.appliedCursor = next
  }

  private handlePointerDown(e: PointerEvent): void {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    const x = e.clientX
    const y = e.clientY
    if (this.isBlocked(y, e.target)) return

    // 1. 优先检测是否点击在某个雪球上（支持点击双球合成雪人 或 拖动已有雪球）
    const hitBall = this.findBallAt(x, y)
    if (hitBall) {
      const pair = this.findPairForBall(hitBall.id)
      this.activeDrag = {
        pointerId: e.pointerId,
        ball: hitBall,
        snowman: null,
        layer: hitBall.layer,
        startX: x,
        startY: y,
        lastX: x,
        lastY: y,
        lastTime: performance.now(),
        vxEst: 0,
        moved: false,
        mergePair: pair,
        scoopAccum: 0,
        dragOffsetX: 0
      }
      this.setCursor('grabbing')
      if (e.cancelable) e.preventDefault()
      return
    }

    // 2. 检测是否点击在小雪人上（支持拖动、轻点摇晃与推落边缘）
    const hitMan = this.findSnowmanAt(x, y)
    if (hitMan) {
      this.activeDrag = {
        pointerId: e.pointerId,
        ball: null,
        snowman: hitMan,
        layer: hitMan.layer,
        startX: x,
        startY: y,
        lastX: x,
        lastY: y,
        lastTime: performance.now(),
        vxEst: 0,
        moved: false,
        mergePair: null,
        scoopAccum: 0,
        dragOffsetX: hitMan.x - x
      }
      hitMan.squashX = 1.08
      hitMan.squashY = 0.92
      this.setCursor('grabbing')
      if (e.cancelable) e.preventDefault()
      return
    }

    // 3. 检测是否按下目标元素顶部积雪带（准备铲雪滚雪球）
    const layer = this.findLayerBandAt(x, y)
    if (!layer) return

    this.activeDrag = {
      pointerId: e.pointerId,
      ball: null,
      snowman: null,
      layer,
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      lastTime: performance.now(),
      vxEst: 0,
      moved: false,
      mergePair: null,
      scoopAccum: 0,
      dragOffsetX: 0
    }

    // 如果按下的地方本身有雪，轻微铲起一点点并立即给出触感反馈
    const initialScoop = layer.scoop(x, this.cfg.scoopRadiusBase * 0.72, 0.45)
    if (initialScoop > 0) {
      this.activeDrag.scoopAccum += initialScoop
      this.snowfall.emitSplash(x, layer.getSurfaceY(x), 3, {
        speedMin: 28,
        speedMax: 78,
        angleMin: -Math.PI * 0.85,
        angleMax: -Math.PI * 0.15
      })
    }

    this.setCursor('grabbing')
    if (e.cancelable) e.preventDefault()
  }

  private handlePointerMove(e: PointerEvent): void {
    const x = e.clientX
    const y = e.clientY

    // 非拖拽态：悬停提示可合成双球对（pointer）或可铲雪带（grab）
    if (!this.activeDrag) {
      if (this.isBlocked(y, e.target)) {
        this.hoveredPairIds.clear()
        this.setCursor('')
        return
      }
      const hitBall = this.findBallAt(x, y)
      this.hoveredPairIds.clear()
      if (hitBall) {
        const pair = this.findPairForBall(hitBall.id)
        if (pair) {
          this.hoveredPairIds.add(pair.aId)
          this.hoveredPairIds.add(pair.bId)
          this.setCursor('pointer')
          return
        }
        this.setCursor('grab')
        return
      }
      if (this.findSnowmanAt(x, y)) {
        this.setCursor('grab')
        return
      }
      const layer = this.findLayerBandAt(x, y)
      if (layer && layer.hasSnowNear(x)) {
        this.setCursor('grab')
      } else {
        this.setCursor('')
      }
      return
    }

    if (e.pointerId !== this.activeDrag.pointerId) return
    if (e.cancelable) e.preventDefault()

    const drag = this.activeDrag
    const now = performance.now()
    const dtMs = Math.max(8, now - drag.lastTime)
    const dx = x - drag.lastX
    const totalMove = Math.hypot(x - drag.startX, y - drag.startY)

    if (!drag.moved && totalMove > this.cfg.clickMoveThreshold) {
      drag.moved = true
      if (drag.ball) {
        drag.ball.beingDragged = true
        drag.ball.falling = false
        drag.ball.grounded = false
        // 一旦开始拖动，视为放弃本次点击合成
        drag.mergePair = null
      }
      if (drag.snowman) {
        drag.snowman.beingDragged = true
        drag.snowman.falling = false
        drag.snowman.grounded = false
      }
    }

    drag.vxEst = drag.vxEst * 0.45 + (dx / (dtMs / 1000)) * 0.55

    // 若从积雪带拖出且尚未生成雪球：只要铲到足够雪量就生成新雪球
    if (!drag.ball && !drag.snowman && drag.layer && drag.moved) {
      const scooped = this.scoopAlongSegment(drag.layer, drag.lastX, x, this.cfg.scoopRadiusBase)
      drag.scoopAccum += scooped
      if (Math.abs(dx) > 1.5 && scooped > 0.2) {
        this.snowfall.emitSplash(x, drag.layer.getSurfaceY(x), 2, {
          speedMin: 35,
          speedMax: 110,
          angleMin: dx >= 0 ? -Math.PI * 0.95 : -Math.PI * 0.55,
          angleMax: dx >= 0 ? -Math.PI * 0.45 : -Math.PI * 0.05
        })
      }
      if (drag.scoopAccum >= 18) {
        const initR = Math.min(
          this.cfg.ballMaxRadius,
          Math.max(
            this.cfg.ballMinRadius,
            Math.sqrt(this.cfg.ballMinRadius * this.cfg.ballMinRadius + drag.scoopAccum * this.cfg.areaGain * 0.5)
          )
        )
        const clampedX = Math.max(drag.layer.left + 2, Math.min(drag.layer.right - 2, x))
        const ball = new Snowball(
          this.nextId++,
          clampedX,
          drag.layer.getSurfaceY(clampedX) - initR * 0.88,
          initR,
          drag.layer
        )
        ball.beingDragged = true
        ball.vx = drag.vxEst
        this.snowballs.push(ball)
        drag.ball = ball
      }
    }

    // 拖动雪球滚动：铲雪并按面积守恒长大
    if (drag.ball && drag.ball.beingDragged) {
      const ball = drag.ball
      const stepDx = x - ball.x
      ball.x = x
      ball.vx = drag.vxEst
      ball.angle += stepDx / Math.max(4, ball.r)

      if (ball.layer) {
        if (!ball.layer.isWithinSupport(ball.x, 4)) {
          // 拖出边缘立即释放为自由落体
          ball.beingDragged = false
          ball.layer = null
          ball.falling = true
          ball.vy = 18
          ball.vx = Math.max(-420, Math.min(420, drag.vxEst * 0.72))
          this.activeDrag = null
          this.setCursor('')
          return
        }
        const scoopRadius = Math.max(this.cfg.scoopRadiusBase, ball.r * 0.92)
        const scooped = this.scoopAlongSegment(ball.layer, drag.lastX, x, scoopRadius)
        if (scooped > 0) {
          const prevR = ball.r
          const grew = ball.growByArea(scooped, this.cfg.areaGain, this.cfg.ballMaxRadius)
          if (grew > 0.02 || Math.abs(stepDx) > 2) {
            ball.squashX = Math.max(0.92, Math.min(1.08, 1 + Math.abs(stepDx) * 0.008))
            ball.squashY = 1 / ball.squashX
          }
          // 滚动过程中附带少量细碎飞溅雪花粒子
          if (Math.abs(stepDx) > 1.8 && (prevR < this.cfg.ballMaxRadius || Math.random() < 0.35)) {
            this.snowfall.emitSplash(ball.x - Math.sign(stepDx || 1) * ball.r * 0.6, ball.y + ball.r * 0.65, 2, {
              speedMin: 40,
              speedMax: 130,
              angleMin: stepDx >= 0 ? -Math.PI * 0.95 : -Math.PI * 0.45,
              angleMax: stepDx >= 0 ? -Math.PI * 0.55 : -Math.PI * 0.05,
              radiusMin: 1.0,
              radiusMax: 2.3
            })
          }
        }
        ball.y = ball.layer.getSurfaceY(ball.x) - ball.r * 0.88
      } else {
        ball.y = y
      }
    }

    // 拖动小雪人：贴雪面平滑移动 + 微倾惯性；拖出边缘立即释放翻滚掉落
    if (drag.snowman && drag.snowman.beingDragged) {
      const man = drag.snowman
      const targetX = x + drag.dragOffsetX
      const stepDx = targetX - man.x
      man.x = targetX
      man.vx = drag.vxEst
      man.hitTiltVel += Math.max(-1.6, Math.min(1.6, -stepDx * 0.045))

      if (man.layer) {
        if (!man.layer.isWithinSupport(man.x, 4)) {
          man.beingDragged = false
          man.layer = null
          man.falling = true
          man.vy = 16
          man.vx = Math.max(-420, Math.min(420, drag.vxEst * 0.72))
          man.angularVel =
            (man.vx >= 0 ? 1 : -1) * Math.max(2.2, Math.min(6.5, Math.abs(man.vx) * 0.02 + 2.4))
          this.activeDrag = null
          this.setCursor('')
          return
        }
        man.y = man.layer.getSurfaceY(man.x) - man.rBody * 0.9
        if (Math.abs(stepDx) > 2.2) {
          this.snowfall.emitSplash(
            man.x - Math.sign(stepDx || 1) * man.rBody * 0.55,
            man.y + man.rBody * 0.72,
            1,
            {
              speedMin: 30,
              speedMax: 95,
              angleMin: stepDx >= 0 ? -Math.PI * 0.95 : -Math.PI * 0.45,
              angleMax: stepDx >= 0 ? -Math.PI * 0.45 : -Math.PI * 0.05,
              radiusMin: 1.0,
              radiusMax: 2.0
            }
          )
        }
      } else {
        man.y = y
      }
    }

    drag.lastX = x
    drag.lastY = y
    drag.lastTime = now
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.activeDrag || e.pointerId !== this.activeDrag.pointerId) return
    const drag = this.activeDrag
    this.activeDrag = null

    // 未拖动且点击了接触双球中的任意一个 → 触发 Q 弹合并成小雪人！
    if (!drag.moved && drag.mergePair) {
      this.mergePairToSnowman(drag.mergePair)
      this.hoveredPairIds.clear()
      this.setCursor('')
      return
    }

    if (drag.snowman) {
      drag.snowman.beingDragged = false
      if (!drag.moved) {
        drag.snowman.bump((Math.random() > 0.5 ? 1 : -1) * 55)
      } else {
        drag.snowman.vx = Math.max(-420, Math.min(420, drag.vxEst * 0.62))
      }
      this.setCursor('')
      return
    }

    if (drag.ball) {
      drag.ball.beingDragged = false
      // 松手保留适度甩动惯性，让雪球顺势滚开或撞向其他雪球
      drag.ball.vx = Math.max(-460, Math.min(460, drag.vxEst * 0.68))
    }

    this.setCursor('')
  }

  /** 沿横向拖动线段插值铲雪，避免快速拖动漏铲 */
  private scoopAlongSegment(layer: SnowLayer, x0: number, x1: number, scoopRadius: number): number {
    const dist = Math.abs(x1 - x0)
    const steps = Math.max(1, Math.ceil(dist / 6))
    let total = 0
    for (let i = 1; i <= steps; i++) {
      const sx = x0 + (x1 - x0) * (i / steps)
      if (sx < layer.left || sx > layer.right) continue
      total += layer.scoop(sx, scoopRadius, 0.85)
    }
    return total
  }

  private mergePairToSnowman(pair: SnowballPair): void {
    const idxA = this.snowballs.findIndex((b) => b.id === pair.aId)
    const idxB = this.snowballs.findIndex((b) => b.id === pair.bId)
    if (idxA < 0 || idxB < 0 || idxA === idxB) return

    const a = this.snowballs[idxA]
    const b = this.snowballs[idxB]
    const layer = a.layer ?? b.layer
    const snowman = new Snowman(this.nextId++, a, b, layer)

    // 移除两颗原雪球（先删较大索引）
    const hi = Math.max(idxA, idxB)
    const lo = Math.min(idxA, idxB)
    this.snowballs.splice(hi, 1)
    this.snowballs.splice(lo, 1)

    this.snowmen.push(snowman)

    // 散发庆祝雪花粒子与暖金星芒
    const cx = snowman.x
    const cy = snowman.y - snowman.rBody * 0.8
    this.snowfall.emitSplash(cx, cy, 20, {
      speedMin: 60,
      speedMax: 195,
      angleMin: -Math.PI,
      angleMax: Math.PI * 0.15,
      radiusMin: 1.8,
      radiusMax: 3.6,
      lifeMin: 0.5,
      lifeMax: 0.95,
      gravityScale: 0.32,
      kind: 'snow'
    })
    this.snowfall.emitSplash(cx, cy, 10, {
      speedMin: 70,
      speedMax: 170,
      angleMin: -Math.PI,
      angleMax: 0,
      radiusMin: 2.6,
      radiusMax: 4.4,
      lifeMin: 0.45,
      lifeMax: 0.85,
      gravityScale: 0.18,
      kind: 'sparkle',
      colors: ['#dfc38d', '#f5e2ba', '#ffffff', '#e49f64']
    })
  }

  private loop(ts: number): void {
    if (this.destroyed) return
    const dt = Math.min(0.033, Math.max(0.001, (ts - this.lastTs) / 1000))
    this.lastTs = ts
    this.elapsed += dt

    // 1. 同步所有目标元素实时布局（跟随滚动/缩放）
    this.syncLayout()

    // 2. 更新飘雪粒子与飞溅粒子（底部固定积雪只重置雪花，不增厚）
    this.snowfall.update(dt, this.viewW, this.viewH, this.layers, this.elapsed, this.bottomSnow)

    // 3. 高度场平滑滤波
    for (const layer of this.layers) {
      layer.tickSmooth()
    }

    // 4. 更新物理碰撞与掉落消融
    this.physics.step(
      dt,
      this.viewW,
      this.viewH,
      this.layers,
      this.snowballs,
      this.snowmen,
      this.snowfall,
      this.bottomSnow
    )

    // 5. 实时检测接触雪球对（容差 6px）
    this.contactPairs = this.physics.findContactPairs(this.snowballs)

    // 6. 清空完全透明画布并按景深顺序绘制
    const ctx = this.ctx
    ctx.clearRect(0, 0, this.viewW, this.viewH)

    for (const layer of this.layers) {
      if (layer.isVisible(this.viewW, this.viewH)) {
        layer.draw(ctx)
      }
    }

    if (this.bottomSnow) {
      this.bottomSnow.draw(ctx, this.elapsed)
    }

    for (const man of this.snowmen) {
      man.draw(ctx, this.elapsed)
    }

    for (const ball of this.snowballs) {
      const emphasize = this.hoveredPairIds.has(ball.id) && !this.activeDrag
      ball.draw(ctx, this.elapsed, emphasize)
    }

    this.snowfall.draw(ctx, this.elapsed)

    this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs))
  }
}

/**
 * 简单初始化入口：一键挂载到任意 DOM 元素（或元素数组/选择器）之上。
 */
export function initSnowEffect(
  targetElement: TargetInput,
  options?: SnowEffectOptions
): SnowEffectHandle | null {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null
  const els = resolveElements(targetElement)
  if (!els.length) return null
  return new SnowEffectEngine(els, options)
}
