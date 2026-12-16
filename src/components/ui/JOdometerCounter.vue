<script setup lang="ts">
/**
 * #1-253 里程表进位计数器（Odometer counter）
 * Motion Prompt #1-253 · MIT License (c) 2026 Lorenzo Cabra · https://github.com/cabralorenzo/bencho
 *
 * 完整保留原版运动规格与物理参数，适配本项目手账/静奢语义配色与 ±0.5 步长（范围 -5.0 ~ +5.0）：
 * - 弹簧落位：bounce 45（k = 0.152, d = 0.71），60fps 差分方程驱动；
 * - 右→左列错峰：45 ms 进位延迟（小数位先转，整数位晚 45 ms 进位）；
 * - 运动模糊：min(3, |vel| * 2.4) * (50 / 50) px；
 * - 长按加速连发：按下即步进 0.5，按住 380 ms 后每 90 ms 连发，满 900 ms 后每 55 ms 连发；
 * - 按键缩放：按下 110 ms 缩至 0.9，松开 200 ms 回弹至 1.0；
 * - 符号位展开：320 ms cubic-bezier(0.3, 1.2, 0.4, 1) 列宽展开 + 220 ms 透明度过渡。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Minus, Plus } from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    modelValue: number
    min?: number
    max?: number
    step?: number
    disabled?: boolean
    showSign?: boolean
    showHint?: boolean
    compact?: boolean
    unit?: string
    accentState?: 'positive' | 'negative' | 'neutral'
  }>(),
  {
    min: -5,
    max: 5,
    step: 0.5,
    disabled: false,
    showSign: true,
    showHint: true,
    compact: false,
    unit: '分',
    accentState: undefined
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

// Motion Prompt #1-253 物理常量
const OD_BOUNCE = 45
const OD_K = 0.08 + (OD_BOUNCE / 100) * 0.16 // 0.152
const OD_D = 0.62 + (OD_BOUNCE / 100) * 0.2 // 0.71
const OD_STAGGER_MS = 45
const OD_BLUR = 50
const cellHeight = computed(() => (props.compact ? 34 : 46))

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]

function clampVal(v: number) {
  const safe = Number.isFinite(v) ? v : 0
  const rounded = Math.round(safe / props.step) * props.step
  const fixed = Math.round(rounded * 10) / 10
  return Math.max(props.min, Math.min(props.max, fixed))
}

const currentVal = computed(() => clampVal(props.modelValue))
const isAtMin = computed(() => currentVal.value <= props.min + 1e-6)
const isAtMax = computed(() => currentVal.value >= props.max - 1e-6)
const signChar = computed(() => {
  if (!props.showSign) return ''
  return currentVal.value > 0 ? '+' : currentVal.value < 0 ? '−' : ''
})

const absIntPart = computed(() => Math.floor(Math.round(Math.abs(currentVal.value) * 10) / 10))
const showTens = computed(() => absIntPart.value >= 10)
const showHundreds = computed(() => absIntPart.value >= 100)

const toneState = computed<'positive' | 'negative' | 'neutral'>(() => {
  if (props.accentState) return props.accentState
  if (!props.showSign) return 'neutral'
  return currentVal.value > 0 ? 'positive' : currentVal.value < 0 ? 'negative' : 'neutral'
})

const digitToneClass = computed(() =>
  toneState.value === 'positive'
    ? 'text-emerald-300'
    : toneState.value === 'negative'
      ? 'text-rose-300'
      : 'text-[#FFFDF8]'
)

const dotToneClass = computed(() =>
  toneState.value === 'positive'
    ? 'text-emerald-300/80'
    : toneState.value === 'negative'
      ? 'text-rose-300/80'
      : 'text-[#FFFDF8]/75'
)

// 四个滚筒列：col 0 = 小数位，col 1 = 个位，col 2 = 十位，col 3 = 百位
interface DrumState {
  pos: number
  vel: number
  target: number
  blur: number
}

function decomposeAbs(v: number): [number, number, number, number] {
  const abs = Math.round(Math.abs(v) * 10)
  const tenths = abs % 10
  const intPart = Math.floor(abs / 10)
  const ones = intPart % 10
  const tens = Math.floor(intPart / 10) % 10
  const hundreds = Math.floor(intPart / 100) % 10
  return [tenths, ones, tens, hundreds]
}

const initDigits = decomposeAbs(currentVal.value)
const drums = ref<[DrumState, DrumState, DrumState, DrumState]>([
  { pos: initDigits[0], vel: 0, target: initDigits[0], blur: 0 },
  { pos: initDigits[1], vel: 0, target: initDigits[1], blur: 0 },
  { pos: initDigits[2], vel: 0, target: initDigits[2], blur: 0 },
  { pos: initDigits[3], vel: 0, target: initDigits[3], blur: 0 }
])

const staggerTimers: number[] = []
let prevAbsTicks = Math.round(Math.abs(currentVal.value) * 10)

watch(
  currentVal,
  (next) => {
    const nextAbsTicks = Math.round(Math.abs(next) * 10)
    const diffTicks = nextAbsTicks - prevAbsTicks
    prevAbsTicks = nextAbsTicks

    const targets = decomposeAbs(next)

    for (let i = 0; i < 4; i++) {
      const curTarget = drums.value[i].target
      const curDigit = ((Math.round(curTarget) % 10) + 10) % 10
      let delta = targets[i] - curDigit
      if (diffTicks > 0 && delta < 0) delta += 10
      if (diffTicks < 0 && delta > 0) delta -= 10
      if (i === 0 && diffTicks !== 0 && delta === 0 && Math.abs(diffTicks) >= 10) {
        delta = diffTicks > 0 ? 10 : -10
      }

      if (delta !== 0) {
        const delay = i * OD_STAGGER_MS
        if (delay === 0) {
          drums.value[i].target += delta
        } else {
          const idx = i
          const d = delta
          const tid = window.setTimeout(() => {
            drums.value[idx].target += d
            startLoop()
          }, delay)
          staggerTimers.push(tid)
        }
      }
    }
    startLoop()
  }
)

// 60fps 弹簧物理循环（按原版 v += (target - pos) * k; v *= d; pos += v）
let rafId = 0
let lastTs = 0

function tick(ts: number) {
  if (!lastTs) lastTs = ts
  const dt = Math.min(0.05, (ts - lastTs) / 1000)
  lastTs = ts
  const steps = Math.max(1, Math.round(dt * 60))

  let active = false
  for (let i = 0; i < 4; i++) {
    const d = drums.value[i]
    for (let s = 0; s < steps; s++) {
      d.vel += (d.target - d.pos) * OD_K
      d.vel *= OD_D
      d.pos += d.vel
    }
    const smear = Math.min(3, Math.abs(d.vel) * 2.4) * (OD_BLUR / 50)
    d.blur = smear > 0.15 ? Number(smear.toFixed(2)) : 0

    if (Math.abs(d.target - d.pos) > 0.001 || Math.abs(d.vel) > 0.001) {
      active = true
    } else {
      d.pos = d.target
      d.vel = 0
      d.blur = 0
    }
  }

  if (active) {
    rafId = requestAnimationFrame(tick)
  } else {
    rafId = 0
    lastTs = 0
  }
}

function startLoop() {
  if (!rafId) {
    lastTs = 0
    rafId = requestAnimationFrame(tick)
  }
}

function drumStyle(drum: DrumState) {
  const mod = ((drum.pos % 10) + 10) % 10
  return {
    transform: `translate3d(0, ${(-mod * cellHeight.value).toFixed(2)}px, 0)`,
    filter: drum.blur > 0 ? `blur(${drum.blur}px)` : 'none'
  }
}

// ── 长按加速连发（380ms 延迟 -> 90ms 连发 -> 900ms 后 55ms 连发） ──────────────
const pressingDir = ref<-1 | 0 | 1>(0)
let holdDelayTimer: number | null = null
let holdRepeatTimer: number | null = null
let holdStartAt = 0

function stepOnce(dir: -1 | 1) {
  if (props.disabled) return
  const next = clampVal(currentVal.value + dir * props.step)
  if (next !== currentVal.value) {
    emit('update:modelValue', next)
  } else {
    stopHold()
  }
}

function scheduleNextRepeat(dir: -1 | 1) {
  const held = performance.now() - holdStartAt
  const interval = held > 900 ? 55 : 90
  holdRepeatTimer = window.setTimeout(() => {
    if (pressingDir.value !== dir) return
    stepOnce(dir)
    if (pressingDir.value === dir) {
      scheduleNextRepeat(dir)
    }
  }, interval)
}

function onPressStart(dir: -1 | 1) {
  if (props.disabled) return
  if (dir === -1 && isAtMin.value) return
  if (dir === 1 && isAtMax.value) return
  stopHold()
  pressingDir.value = dir
  holdStartAt = performance.now()
  stepOnce(dir)
  holdDelayTimer = window.setTimeout(() => {
    if (pressingDir.value !== dir) return
    scheduleNextRepeat(dir)
  }, 380)
}

function stopHold() {
  pressingDir.value = 0
  if (holdDelayTimer !== null) {
    window.clearTimeout(holdDelayTimer)
    holdDelayTimer = null
  }
  if (holdRepeatTimer !== null) {
    window.clearTimeout(holdRepeatTimer)
    holdRepeatTimer = null
  }
}

onMounted(() => {
  window.addEventListener('pointerup', stopHold)
  window.addEventListener('pointercancel', stopHold)
})

onBeforeUnmount(() => {
  stopHold()
  if (rafId) cancelAnimationFrame(rafId)
  staggerTimers.forEach((t) => window.clearTimeout(t))
  window.removeEventListener('pointerup', stopHold)
  window.removeEventListener('pointercancel', stopHold)
})
</script>

<template>
  <div class="flex flex-col items-center select-none" :class="compact ? 'gap-1.5' : 'gap-3'">
    <!-- 深墨色里程表横条 -->
    <div
      class="inline-flex items-center border border-white/10 bg-[#1E1B18] shadow-[0_10px_28px_-8px_rgba(24,20,16,0.45)] transition-all duration-300"
      :class="compact ? 'rounded-[12px] p-[3.5px]' : 'rounded-[16px] p-[5px]'"
    >
      <!-- 左侧「−」键（统一扣减玫红） -->
      <button
        type="button"
        class="od-key od-key-minus flex shrink-0 cursor-pointer items-center justify-center text-white"
        :class="[
          compact ? 'h-[34px] w-[30px] rounded-[8.5px]' : 'h-[46px] w-[40px] rounded-[11px]',
          pressingDir === -1 && 'is-pressed',
          (isAtMin || disabled) && 'cursor-not-allowed opacity-35'
        ]"
        :disabled="isAtMin || disabled"
        :aria-label="`减 ${step} ${unit}`"
        @pointerdown.prevent="onPressStart(-1)"
        @pointerleave="stopHold"
      >
        <Minus :class="compact ? 'h-3.5 w-3.5 stroke-[2.6]' : 'h-4 w-4 stroke-[2.6]'" />
      </button>

      <!-- 中间滚筒数字窗（上下 20% 渐隐遮罩） -->
      <div
        class="od-window relative flex items-center justify-center font-mono font-semibold"
        :class="compact ? 'h-[34px] px-[10px] text-[19px]' : 'h-[46px] px-[16px] text-[30px]'"
      >
        <!-- 符号列（320ms 弹性展开 / 220ms 淡入淡出） -->
        <span
          v-if="showSign"
          class="od-sign inline-flex items-center justify-center overflow-hidden leading-none"
          :class="[
            signChar ? 'w-[0.64em] opacity-100' : 'w-0 opacity-0',
            currentVal > 0 ? 'text-emerald-400' : currentVal < 0 ? 'text-rose-400' : 'text-[#FFFDF8]'
          ]"
        >
          {{ signChar }}
        </span>

        <!-- 百位滚筒（≥100 时弹性展开） -->
        <div
          class="od-col relative overflow-hidden"
          :class="[
            compact ? 'h-[34px]' : 'h-[46px]',
            showHundreds ? 'w-[0.64em] opacity-100' : 'w-0 opacity-0',
            digitToneClass
          ]"
        >
          <div class="will-change-transform" :style="drumStyle(drums[3])">
            <div
              v-for="(d, idx) in DIGITS"
              :key="`h-${idx}`"
              class="flex items-center justify-center leading-none"
              :class="compact ? 'h-[34px]' : 'h-[46px]'"
            >
              {{ d }}
            </div>
          </div>
        </div>

        <!-- 十位滚筒（≥10 时弹性展开） -->
        <div
          class="od-col relative overflow-hidden"
          :class="[
            compact ? 'h-[34px]' : 'h-[46px]',
            showTens ? 'w-[0.64em] opacity-100' : 'w-0 opacity-0',
            digitToneClass
          ]"
        >
          <div class="will-change-transform" :style="drumStyle(drums[2])">
            <div
              v-for="(d, idx) in DIGITS"
              :key="`te-${idx}`"
              class="flex items-center justify-center leading-none"
              :class="compact ? 'h-[34px]' : 'h-[46px]'"
            >
              {{ d }}
            </div>
          </div>
        </div>

        <!-- 个位滚筒（晚 45ms 进位） -->
        <div
          class="relative w-[0.64em] overflow-hidden"
          :class="[compact ? 'h-[34px]' : 'h-[46px]', digitToneClass]"
        >
          <div class="will-change-transform" :style="drumStyle(drums[1])">
            <div
              v-for="(d, idx) in DIGITS"
              :key="`i-${idx}`"
              class="flex items-center justify-center leading-none"
              :class="compact ? 'h-[34px]' : 'h-[46px]'"
            >
              {{ d }}
            </div>
          </div>
        </div>

        <!-- 小数点 -->
        <span
          class="inline-flex w-[0.34em] items-center justify-center leading-none"
          :class="[compact ? 'h-[34px]' : 'h-[46px]', dotToneClass]"
        >
          .
        </span>

        <!-- 小数位滚筒（先转） -->
        <div
          class="relative w-[0.64em] overflow-hidden"
          :class="[compact ? 'h-[34px]' : 'h-[46px]', digitToneClass]"
        >
          <div class="will-change-transform" :style="drumStyle(drums[0])">
            <div
              v-for="(d, idx) in DIGITS"
              :key="`t-${idx}`"
              class="flex items-center justify-center leading-none"
              :class="compact ? 'h-[34px]' : 'h-[46px]'"
            >
              {{ d }}
            </div>
          </div>
        </div>

        <!-- 上下 20% 渐隐遮罩 -->
        <div
          class="pointer-events-none absolute inset-x-0 top-0"
          :class="compact ? 'h-[7px]' : 'h-[10px]'"
          style="background: linear-gradient(to bottom, #1E1B18, rgba(30,27,24,0))"
        />
        <div
          class="pointer-events-none absolute inset-x-0 bottom-0"
          :class="compact ? 'h-[7px]' : 'h-[10px]'"
          style="background: linear-gradient(to top, #1E1B18, rgba(30,27,24,0))"
        />
      </div>

      <!-- 右侧「+」键（统一增加翠绿） -->
      <button
        type="button"
        class="od-key od-key-plus flex shrink-0 cursor-pointer items-center justify-center text-white"
        :class="[
          compact ? 'h-[34px] w-[30px] rounded-[8.5px]' : 'h-[46px] w-[40px] rounded-[11px]',
          pressingDir === 1 && 'is-pressed',
          (isAtMax || disabled) && 'cursor-not-allowed opacity-35'
        ]"
        :disabled="isAtMax || disabled"
        :aria-label="`加 ${step} ${unit}`"
        @pointerdown.prevent="onPressStart(1)"
        @pointerleave="stopHold"
      >
        <Plus :class="compact ? 'h-3.5 w-3.5 stroke-[2.6]' : 'h-4 w-4 stroke-[2.6]'" />
      </button>
    </div>

    <!-- 刻度提示 -->
    <div v-if="showHint" class="flex items-center gap-3 text-[11px] font-medium text-ink-3">
      <span class="font-mono text-rose-500/85">{{ min.toFixed(1) }}</span>
      <span>单次步长 ±{{ step }} {{ unit }} · 支持长按加速连发</span>
      <span class="font-mono text-emerald-600/85 dark:text-emerald-400/85">{{ max > 0 && showSign ? `+${max.toFixed(1)}` : max.toFixed(1) }}</span>
    </div>
  </div>
</template>

<style scoped>
.od-key {
  position: relative;
  overflow: hidden;
  transition:
    transform 200ms cubic-bezier(0.3, 0.9, 0.4, 1),
    filter 160ms cubic-bezier(0.25, 0.1, 0.25, 1);
}

.od-key::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, rgba(255, 255, 255, 0.24), transparent 55%, rgba(0, 0, 0, 0.18));
  pointer-events: none;
}

.od-key:hover:not(:disabled) {
  filter: brightness(0.92);
}

.od-key.is-pressed {
  transform: scale(0.9);
  transition-duration: 110ms;
}

.od-key-minus {
  background: linear-gradient(160deg, #f43f5e, #e11d48);
}

.od-key-plus {
  background: linear-gradient(160deg, #10b981, #059669);
}

.od-sign,
.od-col {
  transition:
    width 320ms cubic-bezier(0.3, 1.2, 0.4, 1),
    opacity 220ms cubic-bezier(0.25, 0.1, 0.25, 1),
    color 200ms ease;
}
</style>
