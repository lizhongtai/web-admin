<script setup lang="ts">
/**
 * 30 分钟基准排课甘特图（手账版）：
 * - 默认时间轴 08:00 ~ 22:00；若当日存在早于 08:00 或晚于 22:00 的课次，自动扩展刻度范围，不再强行压到 08:00
 * - 基于当日 00:00 的真实分钟差计算坐标与时长，支持跨午夜及非整半小时（15/45 分钟等）精确宽度
 * - 鼠标悬停空白泳道实时高亮 30 分钟预选格，点击即触发 @slot-click 直接新建排课
 * - 仅允许未开课（status=1 且非挪课产物）课次按 30 分钟吸附水平拖拽调课（区分点击与拖拽）
 * - 老师泳道 + first-fit 贪心子行防重叠 + 同老师时段冲突标红 + 当前时间朱砂红线
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Plus, AlertTriangle } from 'lucide-vue-next'
import { parseTime, formatTimeRange, today } from '@/utils/date'
import { getScheduleStatus } from '@/constants/dicts'
import type { ScheduleItem } from '@/types/api'

const DEFAULT_START_HOUR = 8
const DEFAULT_END_HOUR = 22
const SLOT_W = 48 // 每 30 分钟 48px -> 每小时 96px
const ROW_H = 54
const ROW_PAD = 8

const props = defineProps<{
  date: string
  schedules: ScheduleItem[]
  teachers: Array<{ id: number; realName: string }>
  loading?: boolean
}>()

const emit = defineEmits<{
  'select-schedule': [id: number]
  'slot-click': [payload: { teacherId: number; startClock: string; endClock: string }]
  'drag-reschedule': [payload: { schedule: ScheduleItem; newStartClock: string; newEndClock: string }]
}>()

const PURE_TIME_RE = /^\d{1,2}:\d{2}(:\d{2})?$/

function parseScheduleInstant(iso?: string | null) {
  if (!iso) return null
  const text = String(iso).trim()
  if (!text) return null
  if (PURE_TIME_RE.test(text)) {
    return parseTime(`${props.date} ${text}`)
  }
  return parseTime(text)
}

/** 计算给定时间距离「当日 00:00」的分钟数（支持跨午夜，绝不退回 0） */
function minutesFromDayStart(iso?: string | null): number | null {
  const p = parseScheduleInstant(iso)
  if (!p) return null
  const dayStart = parseTime(`${props.date} 00:00:00`)
  if (dayStart) {
    return p.diff(dayStart, 'minute')
  }
  return p.hour() * 60 + p.minute()
}

/** 动态时间轴范围：默认 08:00~22:00，存在更早或更晚课次时自动扩展 */
const axisRange = computed(() => {
  let startHour = DEFAULT_START_HOUR
  let endHour = DEFAULT_END_HOUR

  for (const s of props.schedules) {
    const sm = minutesFromDayStart(s.startTime)
    const em = minutesFromDayStart(s.endTime)
    if (sm !== null) {
      const sh = Math.floor(Math.max(0, sm) / 60)
      if (sh < startHour) startHour = sh
    }
    if (em !== null) {
      const eh = Math.ceil(Math.min(24 * 60, em) / 60)
      if (eh > endHour) endHour = eh
    }
  }

  startHour = Math.max(0, Math.min(startHour, DEFAULT_START_HOUR))
  endHour = Math.max(startHour + 1, Math.min(24, endHour))
  const totalHours = endHour - startHour
  const totalSlots = totalHours * 2
  const trackW = totalSlots * SLOT_W

  return { startHour, endHour, totalHours, totalSlots, trackW }
})

const hours = computed(() =>
  Array.from({ length: axisRange.value.totalHours }, (_, i) => axisRange.value.startHour + i)
)

function minutesSinceAxisStart(iso?: string | null): number | null {
  const abs = minutesFromDayStart(iso)
  if (abs === null) return null
  return abs - axisRange.value.startHour * 60
}

function minsToClock(totalMinsFromAxisStart: number): string {
  const maxMins = axisRange.value.totalHours * 60
  const mins = Math.max(0, Math.min(maxMins, Math.round(totalMinsFromAxisStart)))
  const abs = axisRange.value.startHour * 60 + mins
  const hh = Math.floor(abs / 60)
  const mm = abs % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

interface PlacedCard {
  item: ScheduleItem
  startMin: number
  endMin: number
  subRow: number
  conflict: boolean
  leftPx: number
  widthPx: number
}

interface TeacherLane {
  teacherId: number
  teacherName: string
  subRows: number
  cards: PlacedCard[]
}

const lanes = computed<TeacherLane[]>(() => {
  const map = new Map<number, { teacherId: number; teacherName: string; items: ScheduleItem[] }>()
  const totalMins = axisRange.value.totalHours * 60

  for (const t of props.teachers) {
    map.set(t.id, { teacherId: t.id, teacherName: t.realName, items: [] })
  }
  for (const s of props.schedules) {
    if (!map.has(s.teacherId)) {
      map.set(s.teacherId, {
        teacherId: s.teacherId,
        teacherName: s.teacherName || `老师 #${s.teacherId}`,
        items: []
      })
    }
    map.get(s.teacherId)!.items.push(s)
  }

  const out: TeacherLane[] = []
  map.forEach((entry) => {
    const sorted = entry.items
      .slice()
      .sort((a, b) => (minutesSinceAxisStart(a.startTime) ?? 0) - (minutesSinceAxisStart(b.startTime) ?? 0))

    const rowEnds: number[] = []
    const cards: PlacedCard[] = sorted.map((item) => {
      const rawStart = minutesSinceAxisStart(item.startTime) ?? 0
      const rawEnd = minutesSinceAxisStart(item.endTime)
      const sMin = Math.max(0, Math.min(totalMins - 15, rawStart))
      const fallbackEnd = sMin + 60
      const computedEnd = rawEnd !== null && rawEnd > rawStart ? rawEnd : fallbackEnd
      const eMin = Math.min(totalMins, Math.max(sMin + 15, computedEnd))

      let subRow = rowEnds.findIndex((end) => end <= sMin)
      if (subRow === -1) {
        subRow = rowEnds.length
        rowEnds.push(eMin)
      } else {
        rowEnds[subRow] = eMin
      }

      const conflict =
        item.status !== 4 &&
        sorted.some((other) => {
          if (other.id === item.id || other.status === 4) return false
          const oStart = minutesSinceAxisStart(other.startTime) ?? 0
          const oEnd = minutesSinceAxisStart(other.endTime) ?? oStart + 60
          return sMin < oEnd && eMin > oStart
        })

      return {
        item,
        startMin: sMin,
        endMin: eMin,
        subRow,
        conflict,
        leftPx: (sMin / 30) * SLOT_W,
        // 精确对应时长：每 30 分钟 48px，左右留 2px 缝隙，不再把 30 分钟课撑宽越界
        widthPx: Math.max(24, ((eMin - sMin) / 30) * SLOT_W - 4)
      }
    })

    out.push({
      teacherId: entry.teacherId,
      teacherName: entry.teacherName,
      subRows: Math.max(1, rowEnds.length),
      cards
    })
  })

  // 有排课的老师排前面，方便一眼聚焦
  return out.sort((a, b) => b.cards.length - a.cards.length)
})

// 当前时间朱砂红竖线
const nowTick = ref(Date.now())
let clockTimer: number | null = null
onMounted(() => {
  clockTimer = window.setInterval(() => {
    nowTick.value = Date.now()
  }, 60_000)
})
onBeforeUnmount(() => {
  if (clockTimer) window.clearInterval(clockTimer)
})

const nowLinePx = computed<number | null>(() => {
  if (props.date !== today()) return null
  const d = new Date(nowTick.value)
  const mins = (d.getHours() - axisRange.value.startHour) * 60 + d.getMinutes()
  if (mins < 0 || mins > axisRange.value.totalHours * 60) return null
  return (mins / 30) * SLOT_W
})

// 空白 30 分钟格悬停预览与点击新建
const hoverSlot = ref<{ teacherId: number; slotIdx: number } | null>(null)

function onTrackMouseMove(e: MouseEvent, teacherId: number) {
  if (dragState.value) return
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = e.clientX - rect.left
  const slotIdx = Math.max(0, Math.min(axisRange.value.totalSlots - 1, Math.floor(x / SLOT_W)))
  hoverSlot.value = { teacherId, slotIdx }
}

let suppressTrackClickUntil = 0

function onTrackClick(e: MouseEvent, teacherId: number) {
  if (dragState.value || Date.now() < suppressTrackClickUntil) return
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = e.clientX - rect.left
  const slotIdx = Math.max(0, Math.min(axisRange.value.totalSlots - 1, Math.floor(x / SLOT_W)))
  const startMin = slotIdx * 30
  const endMin = Math.min(axisRange.value.totalHours * 60, startMin + 60) // 默认 1 小时（2 个半小时格）
  emit('slot-click', {
    teacherId,
    startClock: minsToClock(startMin),
    endClock: minsToClock(endMin)
  })
}

// 课次卡片水平拖拽调课（30 分钟吸附）
const dragState = ref<{
  card: PlacedCard
  startClientX: number
  deltaSlots: number
  moved: boolean
} | null>(null)

function isDraggable(item: ScheduleItem): boolean {
  return item.status === 1 && item.sourceType !== 2
}

function onCardPointerDown(e: PointerEvent, card: PlacedCard) {
  e.stopPropagation()
  suppressTrackClickUntil = Date.now() + 300
  if (!isDraggable(card.item)) {
    emit('select-schedule', card.item.id)
    return
  }
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  dragState.value = {
    card,
    startClientX: e.clientX,
    deltaSlots: 0,
    moved: false
  }
}

function onCardPointerMove(e: PointerEvent) {
  const st = dragState.value
  if (!st) return
  const dx = e.clientX - st.startClientX
  if (Math.abs(dx) > 5) st.moved = true
  const rawSlots = Math.round(dx / SLOT_W)
  const duration = st.card.endMin - st.card.startMin
  const minDelta = -Math.floor(st.card.startMin / 30)
  const maxDelta = Math.floor((axisRange.value.totalHours * 60 - duration - st.card.startMin) / 30)
  st.deltaSlots = Math.max(minDelta, Math.min(maxDelta, rawSlots))
}

function onCardPointerUp() {
  suppressTrackClickUntil = Date.now() + 300
  const st = dragState.value
  if (!st) return
  dragState.value = null

  if (!st.moved || st.deltaSlots === 0) {
    emit('select-schedule', st.card.item.id)
    return
  }

  const newStart = st.card.startMin + st.deltaSlots * 30
  const newEnd = st.card.endMin + st.deltaSlots * 30
  emit('drag-reschedule', {
    schedule: st.card.item,
    newStartClock: minsToClock(newStart),
    newEndClock: minsToClock(newEnd)
  })
}

function cardToneClass(card: PlacedCard): string {
  if (card.conflict) return 'border-sk-red bg-sk-red-face text-sk-red'
  switch (card.item.status) {
    case 2:
      return 'border-sk-yellow bg-sk-yellow-face text-ink'
    case 3:
      return 'border-sk-green/60 bg-sk-green-face text-ink'
    case 4:
      return 'border-line bg-paper-elevated text-ink-3 line-through opacity-70'
    default:
      return 'border-accent/55 bg-card-warm text-ink'
  }
}
</script>

<template>
  <div class="journal-card overflow-hidden">
    <!-- 顶部提示条 -->
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-line-weak bg-paper/60 px-4 py-2.5 text-xs">
      <div class="flex items-center gap-2 font-bold text-ink">
        <span class="num-tabular">{{ date }}</span>
        <span class="text-ink-3">·</span>
        <span class="text-ink-2">半小时基准排课甘特图</span>
      </div>
      <div class="flex flex-wrap items-center gap-3 text-[11px] text-ink-2">
        <span class="inline-flex items-center gap-1"><Plus class="h-3.5 w-3.5 text-accent" /> 点击任意空白 30 分钟格直接新建课</span>
        <span>·</span>
        <span>左右拖拽未开课卡片可按 30 分钟调课</span>
      </div>
    </div>

    <div v-if="loading" class="space-y-3 p-5">
      <div v-for="n in 4" :key="n" class="h-14 animate-pulse rounded-xl bg-paper-elevated" />
    </div>

    <!-- 横向可滚甘特主区 -->
    <div v-else class="overflow-x-auto">
      <div :style="{ width: `${128 + axisRange.trackW}px` }">
        <!-- 时间刻度表头 -->
        <div class="flex border-b border-line-weak bg-paper-elevated/75">
          <div class="sticky left-0 z-20 flex w-32 shrink-0 items-center justify-center border-r border-line-weak bg-paper-elevated text-xs font-bold text-ink-2">
            任课老师
          </div>
          <div class="relative flex h-9 shrink-0" :style="{ width: `${axisRange.trackW}px` }">
            <div
              v-for="h in hours"
              :key="h"
              class="relative flex shrink-0 items-center border-r border-line-weak pl-2 text-[11px] font-bold text-ink-2"
              :style="{ width: `${SLOT_W * 2}px` }"
            >
              <span class="num-tabular">{{ String(h).padStart(2, '0') }}:00</span>
              <span class="pointer-events-none absolute top-0 bottom-0 left-1/2 border-l border-dashed border-line-hair" />
            </div>
          </div>
        </div>

        <!-- 老师泳道 -->
        <div v-if="lanes.length" class="divide-y divide-line-hair">
          <div
            v-for="lane in lanes"
            :key="lane.teacherId"
            class="flex"
            :style="{ height: `${lane.subRows * ROW_H + ROW_PAD * 2}px` }"
          >
            <!-- 左侧固定老师名列 -->
            <div class="sticky left-0 z-20 flex w-32 shrink-0 items-center gap-2 border-r border-line-weak bg-card px-3">
              <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-xs font-bold text-accent">
                {{ lane.teacherName.charAt(0) }}
              </span>
              <div class="min-w-0">
                <div class="truncate text-xs font-bold text-ink">{{ lane.teacherName }}</div>
                <div class="num-tabular text-[10px] text-ink-3">{{ lane.cards.length }} 节</div>
              </div>
            </div>

            <!-- 右侧 30 分钟网格轨道 -->
            <div
              class="relative shrink-0 cursor-crosshair bg-card/50"
              :style="{ width: `${axisRange.trackW}px` }"
              @mousemove="onTrackMouseMove($event, lane.teacherId)"
              @mouseleave="hoverSlot = null"
              @click="onTrackClick($event, lane.teacherId)"
            >
              <!-- 30 分钟垂直参考线 -->
              <div
                v-for="idx in axisRange.totalSlots"
                :key="idx"
                class="pointer-events-none absolute top-0 bottom-0"
                :class="idx % 2 === 0 ? 'border-r border-line-weak/70' : 'border-r border-dashed border-line-hair'"
                :style="{ left: `${(idx - 1) * SLOT_W}px`, width: `${SLOT_W}px` }"
              />

              <!-- 空白 30 分钟格悬停幽灵新建预览 -->
              <div
                v-if="hoverSlot && hoverSlot.teacherId === lane.teacherId && !dragState"
                class="pointer-events-none absolute top-1.5 bottom-1.5 z-[2] flex items-center justify-center rounded-lg border border-dashed border-accent bg-accent-soft/75 text-[10px] font-bold text-accent transition-all duration-75"
                :style="{
                  left: `${hoverSlot.slotIdx * SLOT_W + 2}px`,
                  width: `${SLOT_W * 2 - 4}px`
                }"
              >
                + {{ minsToClock(hoverSlot.slotIdx * 30) }}
              </div>

              <!-- 当前时间朱砂红竖线 -->
              <div
                v-if="nowLinePx !== null"
                class="pointer-events-none absolute top-0 bottom-0 z-10 w-0.5 bg-sk-red"
                :style="{ left: `${nowLinePx}px` }"
              />

              <!-- 课次卡片 -->
              <div
                v-for="card in lane.cards"
                :key="card.item.id"
                class="group absolute z-[5] flex flex-col justify-center overflow-hidden rounded-xl border px-2.5 py-1 shadow-xs transition-shadow select-none hover:z-20 hover:shadow-md"
                :class="[
                  cardToneClass(card),
                  isDraggable(card.item) ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                  dragState?.card.item.id === card.item.id ? 'z-30 ring-2 ring-accent shadow-lg opacity-95' : ''
                ]"
                :style="{
                  top: `${ROW_PAD + card.subRow * ROW_H + 2}px`,
                  height: `${ROW_H - 6}px`,
                  left: `${card.leftPx + (dragState?.card.item.id === card.item.id ? dragState.deltaSlots * SLOT_W : 0) + 2}px`,
                  width: `${card.widthPx}px`
                }"
                @click.stop
                @pointerdown="onCardPointerDown($event, card)"
                @pointermove="onCardPointerMove"
                @pointerup="onCardPointerUp"
                @pointercancel="onCardPointerUp"
              >
                <div class="flex items-center justify-between gap-1">
                  <span class="truncate text-xs font-bold">{{ card.item.courseName }}</span>
                  <AlertTriangle v-if="card.conflict" class="h-3 w-3 shrink-0 text-sk-red" />
                </div>
                <div class="num-tabular mt-0.5 flex items-center justify-between gap-1 text-[10px] opacity-80">
                  <span class="truncate">
                    {{
                      dragState?.card.item.id === card.item.id && dragState.deltaSlots !== 0
                        ? `${minsToClock(card.startMin + dragState.deltaSlots * 30)} ~ ${minsToClock(card.endMin + dragState.deltaSlots * 30)}`
                        : formatTimeRange(card.item.startTime, card.item.endTime)
                    }}
                  </span>
                  <span class="shrink-0">{{ getScheduleStatus(card.item.status).label }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="py-12 text-center text-xs text-ink-3">
          暂无老师数据，请先在「老师管理」中添加老师
        </div>
      </div>
    </div>
  </div>
</template>
