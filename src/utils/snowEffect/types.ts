/**
 * 全屏透明 Canvas 飘雪与滚雪球物理特效 —— 共享类型与默认配置
 * 不依赖任何第三方物理库，所有几何与物理参数集中在此管理。
 */

export interface SnowConfig {
  /** 全屏飘雪粒子数量 */
  flakeCount: number
  /** 1D 高度场横向采样间距（px） */
  sampleStep: number
  /** 初始自然积雪最小厚度（px） */
  initialSnowMin: number
  /** 初始自然积雪最大厚度（px） */
  initialSnowMax: number
  /** 单个元素顶部积雪最大厚度上限（px） */
  maxSnowHeight: number
  /** 飘雪命中积雪层时增加的雪量系数 */
  depositAmount: number
  /** 铲雪半径系数（相对于当前雪球半径） */
  scoopRadiusBase: number
  /** 新生成雪球初始半径（px） */
  ballMinRadius: number
  /** 雪球最大半径上限（px） */
  ballMaxRadius: number
  /** 面积守恒转化系数：r = sqrt(r² + Δsnow * areaGain) */
  areaGain: number
  /** 顶部滚动阻尼系数（每秒衰减指数因子） */
  rollDamping: number
  /** 空中横向空气阻力（每秒衰减指数因子） */
  airDamping: number
  /** 重力加速度（px/s²） */
  gravity: number
  /** 圆-圆弹性碰撞恢复系数 */
  restitution: number
  /** 掉落屏幕底部时的弹跳恢复系数 */
  floorBounce: number
  /** 落地静止后的等待消融时长（s） */
  meltDelay: number
  /** 消融淡出时长（s） */
  meltDuration: number
  /** 双球接触/可合成雪人判定容差（px）：dist <= r1 + r2 + mergeTolerance */
  mergeTolerance: number
  /** 鼠标按下后视为点击合成而非拖拽的最大移动距离（px） */
  clickMoveThreshold: number
  /** 是否在屏幕最底部绘制固定高度的积雪层 */
  enableBottomSnow: boolean
  /** 底部固定积雪最小高度（px） */
  bottomSnowMinHeight: number
  /** 底部固定积雪最大高度（px） */
  bottomSnowMaxHeight: number
  /** Canvas z-index */
  zIndex: number
}

export interface SnowEffectOptions extends Partial<SnowConfig> {
  /** 动态返回需要屏蔽指针交互的顶部区域底边 Y（如 sticky header 底部） */
  getBlockedTop?: () => number
  /** 额外判断是否忽略某次 pointerdown（如弹窗遮罩、导航按钮） */
  shouldIgnoreTarget?: (target: EventTarget | null) => boolean
  /** 挂载 Canvas 的容器，默认 document.body */
  container?: HTMLElement
}

export interface SnowEffectHandle {
  /** 彻底销毁 Canvas、解绑所有事件并还原光标 */
  destroy: () => void
  /** 主动重新同步目标元素位置 */
  syncLayout: () => void
  /** 重置并补满各目标元素顶部积雪 */
  resetSnow: () => void
  /** 清除所有雪球与小雪人 */
  clearEntities: () => void
  /** 动态追加新的挂载目标元素 */
  addTarget: (el: HTMLElement) => void
}

export interface SnowRect {
  left: number
  top: number
  width: number
  height: number
  right: number
  bottom: number
}

export interface SnowFlake {
  x: number
  y: number
  r: number
  speedY: number
  driftAmp: number
  driftFreq: number
  phase: number
  opacity: number
  wobble: number
  twinkle: number
  soft: boolean
}

export interface SplashParticle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  life: number
  maxLife: number
  gravityScale: number
  kind: 'snow' | 'sparkle' | 'confetti'
  color: string
}

export interface SplashOptions {
  speedMin?: number
  speedMax?: number
  angleMin?: number
  angleMax?: number
  radiusMin?: number
  radiusMax?: number
  lifeMin?: number
  lifeMax?: number
  gravityScale?: number
  kind?: 'snow' | 'sparkle' | 'confetti'
  colors?: string[]
}

export interface SnowballPair {
  aId: number
  bId: number
}

export const DEFAULT_SNOW_CONFIG: SnowConfig = {
  flakeCount: 95,
  sampleStep: 4,
  initialSnowMin: 11,
  initialSnowMax: 16,
  maxSnowHeight: 28,
  depositAmount: 1.85,
  scoopRadiusBase: 14,
  ballMinRadius: 7.5,
  ballMaxRadius: 48,
  areaGain: 0.34,
  rollDamping: 2.8,
  airDamping: 0.32,
  gravity: 1180,
  restitution: 0.56,
  floorBounce: 0.34,
  meltDelay: 1.8,
  meltDuration: 1.4,
  mergeTolerance: 6,
  clickMoveThreshold: 6,
  enableBottomSnow: true,
  bottomSnowMinHeight: 16,
  bottomSnowMaxHeight: 30,
  zIndex: 25
}
