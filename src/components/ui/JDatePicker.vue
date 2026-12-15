<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X
} from 'lucide-vue-next'
import { cn } from '@/lib/utils'

type PickerView = 'day' | 'month' | 'year'

interface CalendarCell {
  dateStr: string
  day: number
  inCurrentMonth: boolean
  isToday: boolean
  isSelected: boolean
  disabled: boolean
}

const props = withDefaults(
  defineProps<{
    modelValue?: string | null
    placeholder?: string
    disabled?: boolean
    clearable?: boolean
    min?: string
    max?: string
    error?: string
    id?: string
    class?: string
  }>(),
  {
    modelValue: '',
    placeholder: '选择日期',
    disabled: false,
    clearable: false,
    min: '',
    max: '',
    error: ''
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [value: string]
  clear: []
}>()

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']
const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']

const open = ref(false)
const view = ref<PickerView>('day')
const rootRef = ref<HTMLElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const panelStyle = ref<Record<string, string>>({})

const todayStr = computed(() => dayjs().format('YYYY-MM-DD'))

const parsedValue = computed(() => {
  const raw = String(props.modelValue ?? '').trim()
  if (!raw) return null
  const d = dayjs(raw)
  return d.isValid() ? d : null
})

const displayText = computed(() => (parsedValue.value ? parsedValue.value.format('YYYY-MM-DD') : ''))

const cursorYear = ref(dayjs().year())
const cursorMonth = ref(dayjs().month()) // 0 - 11

const yearGridStart = computed(() => Math.floor(cursorYear.value / 12) * 12)
const yearGrid = computed(() => Array.from({ length: 12 }, (_, i) => yearGridStart.value + i))

function isDateDisabled(dateStr: string): boolean {
  if (props.min && dateStr < props.min) return true
  if (props.max && dateStr > props.max) return true
  return false
}

const dayCells = computed<CalendarCell[]>(() => {
  const firstOfMonth = dayjs().year(cursorYear.value).month(cursorMonth.value).date(1)
  // Monday-first offset: Mon=0 ... Sun=6
  const startOffset = (firstOfMonth.day() + 6) % 7
  const gridStart = firstOfMonth.subtract(startOffset, 'day')
  const selectedStr = displayText.value
  const today = todayStr.value

  return Array.from({ length: 42 }, (_, idx) => {
    const d = gridStart.add(idx, 'day')
    const dateStr = d.format('YYYY-MM-DD')
    return {
      dateStr,
      day: d.date(),
      inCurrentMonth: d.month() === cursorMonth.value && d.year() === cursorYear.value,
      isToday: dateStr === today,
      isSelected: dateStr === selectedStr,
      disabled: isDateDisabled(dateStr)
    }
  })
})

const canPickToday = computed(() => !isDateDisabled(todayStr.value))
const tomorrowStr = computed(() => dayjs().add(1, 'day').format('YYYY-MM-DD'))
const canPickTomorrow = computed(() => !isDateDisabled(tomorrowStr.value))

function syncCursorToValue() {
  const base = parsedValue.value ?? dayjs()
  cursorYear.value = base.year()
  cursorMonth.value = base.month()
  view.value = 'day'
}

function updatePosition() {
  const el = rootRef.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const viewportH = window.innerHeight
  const viewportW = window.innerWidth
  const panelW = 296
  const estPanelH = 342
  const spaceBelow = viewportH - rect.bottom - 8
  const openUpward = spaceBelow < estPanelH && rect.top > spaceBelow
  const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportW - panelW - 8))

  if (openUpward) {
    panelStyle.value = {
      position: 'fixed',
      left: `${left}px`,
      bottom: `${viewportH - rect.top + 6}px`,
      width: `${panelW}px`,
      zIndex: '9999'
    }
  } else {
    panelStyle.value = {
      position: 'fixed',
      left: `${left}px`,
      top: `${rect.bottom + 6}px`,
      width: `${panelW}px`,
      zIndex: '9999'
    }
  }
}

async function toggle() {
  if (props.disabled) return
  open.value = !open.value
  if (open.value) {
    syncCursorToValue()
    await nextTick()
    updatePosition()
  }
}

function selectDate(dateStr: string) {
  if (isDateDisabled(dateStr)) return
  emit('update:modelValue', dateStr)
  emit('change', dateStr)
  open.value = false
}

function clear() {
  emit('update:modelValue', '')
  emit('change', '')
  emit('clear')
  open.value = false
}

function prevMonth() {
  if (cursorMonth.value === 0) {
    cursorMonth.value = 11
    cursorYear.value -= 1
  } else {
    cursorMonth.value -= 1
  }
}

function nextMonth() {
  if (cursorMonth.value === 11) {
    cursorMonth.value = 0
    cursorYear.value += 1
  } else {
    cursorMonth.value += 1
  }
}

function shiftYear(delta: number) {
  cursorYear.value += delta
}

function pickMonth(monthIdx: number) {
  cursorMonth.value = monthIdx
  view.value = 'day'
}

function pickYear(year: number) {
  cursorYear.value = year
  view.value = 'month'
}

function onDocMouseDown(e: MouseEvent) {
  const target = e.target as Node
  if (rootRef.value?.contains(target) || panelRef.value?.contains(target)) {
    return
  }
  open.value = false
}

function onKeydown(e: KeyboardEvent) {
  if (open.value && e.key === 'Escape') {
    e.stopPropagation()
    open.value = false
  }
}

function onWindowReposition() {
  if (open.value) updatePosition()
}

watch(open, (val) => {
  if (val) {
    window.addEventListener('resize', onWindowReposition)
    window.addEventListener('scroll', onWindowReposition, true)
    window.addEventListener('keydown', onKeydown, true)
  } else {
    window.removeEventListener('resize', onWindowReposition)
    window.removeEventListener('scroll', onWindowReposition, true)
    window.removeEventListener('keydown', onKeydown, true)
  }
})

onMounted(() => document.addEventListener('mousedown', onDocMouseDown))
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocMouseDown)
  window.removeEventListener('resize', onWindowReposition)
  window.removeEventListener('scroll', onWindowReposition, true)
  window.removeEventListener('keydown', onKeydown, true)
})
</script>

<template>
  <div ref="rootRef" :class="cn('relative w-full', props.class)">
    <button
      :id="id"
      type="button"
      :disabled="disabled"
      :aria-expanded="open"
      aria-haspopup="dialog"
      :class="
        cn(
          'group flex h-9.5 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-paper/45 px-3 text-left text-[13.5px] shadow-xs transition-all duration-200 dark:bg-paper/60',
          error
            ? 'animate-shake border-sk-red ring-[3px] ring-sk-red/12'
            : open
              ? 'border-accent/70 bg-card ring-[3px] ring-accent/14 dark:bg-card-warm'
              : 'border-line hover:border-line-strong hover:bg-paper/75 focus-visible:border-accent/70 focus-visible:bg-card focus-visible:ring-[3px] focus-visible:ring-accent/14 dark:hover:bg-paper/85 dark:focus-visible:bg-card-warm',
          disabled && 'cursor-not-allowed opacity-60'
        )
      "
      @click="toggle"
    >
      <span class="flex min-w-0 flex-1 items-center gap-2">
        <CalendarDays
          class="h-3.5 w-3.5 shrink-0 transition-colors"
          :class="open ? 'text-accent' : 'text-ink-3 group-hover:text-ink-2'"
        />
        <span
          class="num-tabular truncate"
          :class="displayText ? 'font-medium text-ink' : 'text-ink-3/85'"
        >
          {{ displayText || placeholder }}
        </span>
      </span>
      <span
        v-if="clearable && displayText && !disabled"
        class="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-paper-elevated hover:text-ink"
        @click.stop="clear"
      >
        <X class="h-3 w-3" />
      </span>
    </button>
    <p v-if="error" class="mt-1 text-xs font-medium text-sk-red">{{ error }}</p>

    <Teleport to="body">
      <Transition name="dialog-pop">
        <div
          v-if="open"
          ref="panelRef"
          role="dialog"
          aria-label="选择日期"
          :style="panelStyle"
          class="overflow-hidden rounded-2xl border border-line-weak bg-card p-3 shadow-xl select-none"
        >
          <!-- 顶部年月导航 -->
          <div class="mb-2.5 flex items-center justify-between gap-1">
            <div class="flex items-center gap-0.5">
              <button
                type="button"
                title="上一年"
                class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-paper hover:text-ink"
                @click="view === 'year' ? shiftYear(-12) : shiftYear(-1)"
              >
                <ChevronsLeft class="h-3.5 w-3.5" />
              </button>
              <button
                v-if="view === 'day'"
                type="button"
                title="上一月"
                class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-paper hover:text-ink"
                @click="prevMonth"
              >
                <ChevronLeft class="h-3.5 w-3.5" />
              </button>
            </div>

            <div class="flex items-center gap-1 text-[13px] font-bold text-ink">
              <button
                type="button"
                class="num-tabular cursor-pointer rounded-lg px-2 py-1 transition-colors hover:bg-paper hover:text-accent"
                @click="view = view === 'year' ? 'day' : 'year'"
              >
                {{ view === 'year' ? `${yearGridStart} – ${yearGridStart + 11}` : `${cursorYear} 年` }}
              </button>
              <button
                v-if="view === 'day'"
                type="button"
                class="num-tabular cursor-pointer rounded-lg px-2 py-1 transition-colors hover:bg-paper hover:text-accent"
                @click="view = 'month'"
              >
                {{ cursorMonth + 1 }} 月
              </button>
            </div>

            <div class="flex items-center gap-0.5">
              <button
                v-if="view === 'day'"
                type="button"
                title="下一月"
                class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-paper hover:text-ink"
                @click="nextMonth"
              >
                <ChevronRight class="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                title="下一年"
                class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-paper hover:text-ink"
                @click="view === 'year' ? shiftYear(12) : shiftYear(1)"
              >
                <ChevronsRight class="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <!-- 日视图 -->
          <template v-if="view === 'day'">
            <div class="mb-1 grid grid-cols-7 text-center">
              <span
                v-for="wd in WEEKDAYS"
                :key="wd"
                class="py-1 text-[11px] font-semibold text-ink-3"
              >
                {{ wd }}
              </span>
            </div>
            <div class="grid grid-cols-7 gap-0.5">
              <button
                v-for="cell in dayCells"
                :key="cell.dateStr"
                type="button"
                :disabled="cell.disabled"
                class="num-tabular relative flex h-8.5 w-full cursor-pointer items-center justify-center rounded-xl text-[12.5px] transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-30"
                :class="
                  cell.isSelected
                    ? 'bg-accent font-semibold text-white shadow-sm'
                    : cell.isToday
                      ? 'bg-accent-soft font-semibold text-accent ring-1 ring-accent/35 hover:bg-accent/20'
                      : cell.inCurrentMonth
                        ? 'text-ink hover:bg-paper'
                        : 'text-ink-3/45 hover:bg-paper/60 hover:text-ink-2'
                "
                @click="selectDate(cell.dateStr)"
              >
                {{ cell.day }}
                <span
                  v-if="cell.isToday && !cell.isSelected"
                  class="absolute bottom-1 h-1 w-1 rounded-full bg-accent"
                />
              </button>
            </div>
          </template>

          <!-- 月视图 -->
          <div v-else-if="view === 'month'" class="grid grid-cols-3 gap-1.5 py-1">
            <button
              v-for="(label, idx) in MONTHS"
              :key="label"
              type="button"
              class="num-tabular cursor-pointer rounded-xl py-2.5 text-xs font-medium transition-colors"
              :class="
                idx === cursorMonth
                  ? 'bg-accent font-semibold text-white shadow-sm'
                  : 'text-ink hover:bg-paper hover:text-accent'
              "
              @click="pickMonth(idx)"
            >
              {{ label }}
            </button>
          </div>

          <!-- 年视图 -->
          <div v-else class="grid grid-cols-3 gap-1.5 py-1">
            <button
              v-for="yr in yearGrid"
              :key="yr"
              type="button"
              class="num-tabular cursor-pointer rounded-xl py-2.5 text-xs font-medium transition-colors"
              :class="
                yr === cursorYear
                  ? 'bg-accent font-semibold text-white shadow-sm'
                  : 'text-ink hover:bg-paper hover:text-accent'
              "
              @click="pickYear(yr)"
            >
              {{ yr }}
            </button>
          </div>

          <!-- 底部快捷栏 -->
          <div class="mt-2.5 flex items-center justify-between border-t border-line-hair pt-2">
            <div class="flex items-center gap-1">
              <button
                type="button"
                :disabled="!canPickToday"
                class="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-40"
                @click="selectDate(todayStr)"
              >
                今天
              </button>
              <button
                type="button"
                :disabled="!canPickTomorrow"
                class="cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-ink-2 transition-colors hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                @click="selectDate(tomorrowStr)"
              >
                明天
              </button>
            </div>
            <button
              v-if="clearable && displayText"
              type="button"
              class="cursor-pointer rounded-lg px-2 py-1 text-xs text-ink-3 transition-colors hover:bg-paper hover:text-sk-red"
              @click="clear"
            >
              清空
            </button>
            <span v-else class="num-tabular text-[11px] text-ink-3">
              {{ displayText || '未选择' }}
            </span>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
