<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Clock } from 'lucide-vue-next'
import JDialog from '@/components/ui/JDialog.vue'
import JButton from '@/components/ui/JButton.vue'
import JBadge from '@/components/ui/JBadge.vue'
import { formatDate, formatTime, formatTimeRange, today, toUtcIso } from '@/utils/date'

const props = withDefaults(
  defineProps<{
    open: boolean
    studentName: string
    courseName?: string
    scheduleStartTime?: string | null
    scheduleEndTime?: string | null
    statusLabel?: string
    loading?: boolean
  }>(),
  {
    courseName: '',
    scheduleStartTime: null,
    scheduleEndTime: null,
    statusLabel: '正常签到',
    loading: false
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: [payload: { signInTime: string; displayTime: string; isCustom: boolean }]
}>()

const timeValue = ref('08:00')
const touched = ref(false)

const baseDate = computed(() => (props.scheduleStartTime ? formatDate(props.scheduleStartTime, today()) : today()))
const lessonStartClock = computed(() => (props.scheduleStartTime ? formatTime(props.scheduleStartTime, '') : ''))
const scheduleRangeText = computed(() => {
  if (!props.scheduleStartTime) return ''
  return `${baseDate.value} ${formatTimeRange(props.scheduleStartTime, props.scheduleEndTime, '')}`.trim()
})

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      timeValue.value = formatTime(Date.now(), '08:00')
      touched.value = false
    }
  },
  { immediate: true }
)

function onTimeInput(e: Event) {
  const val = (e.target as HTMLInputElement | null)?.value || ''
  if (val) {
    timeValue.value = val
    touched.value = true
  }
}

function useNow() {
  timeValue.value = formatTime(Date.now(), '08:00')
  touched.value = false
}

function useLessonStart() {
  if (!lessonStartClock.value) return
  timeValue.value = lessonStartClock.value
  touched.value = true
}

function handleConfirm() {
  if (!touched.value) {
    const nowMs = Date.now()
    emit('confirm', {
      signInTime: toUtcIso(nowMs),
      displayTime: formatTime(nowMs),
      isCustom: false
    })
    return
  }
  const hhmm = /^\d{2}:\d{2}$/.test(timeValue.value) ? timeValue.value : formatTime(Date.now(), '08:00')
  emit('confirm', {
    signInTime: toUtcIso(`${baseDate.value} ${hhmm}:00`),
    displayTime: hhmm,
    isCustom: true
  })
}
</script>

<template>
  <JDialog
    :open="open"
    :title="`确认签到 · ${studentName}`"
    :subtitle="courseName ? `${courseName}${scheduleRangeText ? ` · ${scheduleRangeText}` : ''}` : scheduleRangeText || undefined"
    width="max-w-sm"
    @update:open="(v) => emit('update:open', v)"
  >
    <div class="space-y-4">
      <div class="flex items-center justify-between rounded-2xl border border-line-weak bg-paper/65 px-4 py-3">
        <div class="flex items-center gap-2 text-xs font-semibold text-ink-2">
          <Clock class="h-4 w-4 text-accent" />
          <span>签到时间</span>
        </div>
        <div class="flex items-center gap-2">
          <input
            :value="timeValue"
            type="time"
            class="num-tabular rounded-xl border border-line-weak bg-card px-3 py-1.5 text-base font-extrabold text-ink outline-none transition focus:border-accent"
            @input="onTimeInput"
            @change="onTimeInput"
          />
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition"
          :class="
            !touched
              ? 'border-sk-green/40 bg-sk-green-face text-sk-green'
              : 'border-line-weak bg-paper/60 text-ink-2 hover:border-line hover:text-ink'
          "
          @click="useNow"
        >
          当前时间
        </button>
        <button
          v-if="lessonStartClock"
          type="button"
          class="cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition"
          :class="
            touched && timeValue === lessonStartClock
              ? 'border-sk-green/40 bg-sk-green-face text-sk-green'
              : 'border-line-weak bg-paper/60 text-ink-2 hover:border-line hover:text-ink'
          "
          @click="useLessonStart"
        >
          上课时间 {{ lessonStartClock }}
        </button>
        <JBadge tone="neutral" class="ml-auto">{{ statusLabel }}</JBadge>
      </div>

      <p class="text-[11px] leading-relaxed text-ink-3">
        直接点「确认签到」将按当前时间写入数据库；修改上方时分则按所选时间记录。
      </p>
    </div>

    <template #footer>
      <JButton variant="secondary" :disabled="loading" @click="emit('update:open', false)">取消</JButton>
      <JButton :loading="loading" @click="handleConfirm">确认签到</JButton>
    </template>
  </JDialog>
</template>
