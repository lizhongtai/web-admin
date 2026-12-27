<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ChevronRight, CheckCircle2, Clock } from 'lucide-vue-next'
import JAvatar from '@/components/ui/JAvatar.vue'
import JBadge from '@/components/ui/JBadge.vue'
import { formatDateTimeShort } from '@/utils/date'
import { genderAvatarTone } from '@/utils/selectOptions'
import type { HomeworkStudentPreviewItem } from '@/types/api'

const props = withDefaults(
  defineProps<{
    title: string
    submittedCount: number
    reviewedCount?: number
    studentCount: number
    previews?: HomeworkStudentPreviewItem[]
    studentMetaMap?: Map<number, { studentNo?: string; gender?: number }>
  }>(),
  {
    reviewedCount: 0,
    previews: () => []
  }
)

const emit = defineEmits<{
  review: []
}>()

const open = ref(false)
const pos = ref({ x: 0, y: 0, arrowOffset: 0, placement: 'top' as 'top' | 'bottom' })
const failedAvatars = ref<Record<number, boolean>>({})
let closeTimer: number | null = null

const submittedList = computed(() => (props.previews ?? []).filter((p) => p.status >= 2))
const missingList = computed(() => (props.previews ?? []).filter((p) => p.status < 2))

const totalCount = computed(() => Math.max(props.studentCount || 0, (props.previews ?? []).length))
const actualSubmitted = computed(() =>
  props.previews?.length ? submittedList.value.length : (props.submittedCount || 0)
)
const actualReviewed = computed(() => {
  if (props.previews?.length) return submittedList.value.filter((p) => p.status >= 3).length
  return Math.min(actualSubmitted.value, props.reviewedCount || 0)
})
const actualPendingReview = computed(() => Math.max(0, actualSubmitted.value - actualReviewed.value))
const actualMissing = computed(() => Math.max(0, totalCount.value - actualSubmitted.value))

const reviewedPct = computed(() =>
  totalCount.value > 0 ? Math.min(100, Math.round((actualReviewed.value / totalCount.value) * 100)) : 0
)
const pendingPct = computed(() =>
  totalCount.value > 0
    ? Math.min(100 - reviewedPct.value, Math.round((actualPendingReview.value / totalCount.value) * 100))
    : 0
)

function toneFor(studentId: number) {
  return genderAvatarTone(props.studentMetaMap?.get(Number(studentId))?.gender, 'sky')
}

function clearTimer() {
  if (closeTimer !== null) {
    window.clearTimeout(closeTimer)
    closeTimer = null
  }
}

function showPopover(e: MouseEvent) {
  clearTimer()
  const el = e.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  const cardWidth = 336
  const centerX = rect.left + rect.width / 2
  const clampedX = Math.max(
    cardWidth / 2 + 12,
    Math.min(window.innerWidth - cardWidth / 2 - 12, centerX)
  )
  const arrowOffset = Math.max(-130, Math.min(130, centerX - clampedX))
  const showBelow = rect.top < 290
  pos.value = {
    x: clampedX,
    y: showBelow ? rect.bottom + 10 : rect.top - 10,
    arrowOffset,
    placement: showBelow ? 'bottom' : 'top'
  }
  open.value = true
}

function scheduleClose() {
  clearTimer()
  closeTimer = window.setTimeout(() => {
    open.value = false
    closeTimer = null
  }, 130)
}

function closeImmediate() {
  clearTimer()
  open.value = false
}

function onReviewClick() {
  closeImmediate()
  emit('review')
}

watch(open, (val) => {
  if (val) {
    window.addEventListener('scroll', closeImmediate, true)
    window.addEventListener('resize', closeImmediate)
  } else {
    window.removeEventListener('scroll', closeImmediate, true)
    window.removeEventListener('resize', closeImmediate)
  }
})

onBeforeUnmount(() => {
  clearTimer()
  window.removeEventListener('scroll', closeImmediate, true)
  window.removeEventListener('resize', closeImmediate)
})
</script>

<template>
  <span
    class="inline-flex items-center"
    @mouseenter="showPopover"
    @mouseleave="scheduleClose"
  >
    <slot />

    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0 scale-95"
        enter-to-class="opacity-100 scale-100"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="opacity-100 scale-100"
        leave-to-class="opacity-0 scale-95"
      >
        <div
          v-if="open"
          class="fixed z-[130] w-[336px] rounded-[20px] border border-line-weak bg-card text-left shadow-[0_18px_44px_-12px_rgba(32,26,18,0.26)]"
          :style="{
            left: `${pos.x}px`,
            top: `${pos.y}px`,
            transform: pos.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)'
          }"
          @mouseenter="clearTimer"
          @mouseleave="scheduleClose"
          @click.stop
        >
          <span
            class="pointer-events-none absolute h-2.5 w-2.5 rotate-45 border-line-weak bg-card"
            :class="pos.placement === 'top' ? '-bottom-[6px] border-r border-b' : '-top-[6px] border-t border-l'"
            :style="{ left: `calc(50% + ${pos.arrowOffset}px - 5px)` }"
          />

          <div class="overflow-hidden rounded-[20px]">
            <!-- 顶部进度概览 -->
            <div class="border-b border-line-hair bg-gradient-to-br from-card-warm/90 via-card to-paper/60 px-4 py-3">
              <div class="truncate font-serif text-sm font-extrabold text-ink" :title="title">
                {{ title }}
              </div>
              <div class="num-tabular mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                <span class="text-ink">已交 {{ actualSubmitted }} / {{ totalCount }}</span>
                <span class="text-sk-green">已批 {{ actualReviewed }}</span>
                <span v-if="actualPendingReview > 0" class="text-amber-600 dark:text-amber-400">待批 {{ actualPendingReview }}</span>
                <span class="text-ink-3">未交 {{ actualMissing }}</span>
              </div>
              <div class="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-paper-elevated">
                <div
                  v-if="reviewedPct > 0"
                  class="h-full bg-sk-green transition-all"
                  :style="{ width: `${reviewedPct}%` }"
                />
                <div
                  v-if="pendingPct > 0"
                  class="h-full bg-amber-400 transition-all"
                  :style="{ width: `${pendingPct}%` }"
                />
              </div>
            </div>

            <!-- 名单明细 -->
            <div class="max-h-72 space-y-3 overflow-y-auto px-4 py-3">
              <!-- 已提交 -->
              <div>
                <div class="mb-1.5 flex items-center justify-between text-[11px]">
                  <span class="inline-flex items-center gap-1 font-bold text-ink-2">
                    <CheckCircle2 class="h-3.5 w-3.5 text-sk-green" />
                    已提交
                  </span>
                  <span class="num-tabular text-ink-3">{{ submittedList.length }} 人</span>
                </div>
                <div v-if="submittedList.length" class="space-y-1.5">
                  <div
                    v-for="stu in submittedList"
                    :key="stu.studentId"
                    class="flex items-center justify-between gap-2 rounded-xl border border-line-hair bg-paper/50 px-2.5 py-1.5"
                  >
                    <div class="flex min-w-0 items-center gap-2">
                      <img
                        v-if="stu.avatarUrl && !failedAvatars[stu.studentId]"
                        :src="stu.avatarUrl"
                        :alt="stu.realName"
                        class="h-6 w-6 shrink-0 rounded-full object-cover"
                        @error="failedAvatars[stu.studentId] = true"
                      />
                      <JAvatar
                        v-else
                        :name="stu.realName"
                        size="sm"
                        :tone="toneFor(stu.studentId)"
                        fallback="学"
                        class="!h-6 !w-6 !text-[10px]"
                      />
                      <div class="min-w-0">
                        <div class="truncate text-xs font-semibold text-ink">{{ stu.realName }}</div>
                        <div v-if="stu.submitTime" class="num-tabular text-[10px] text-ink-3">
                          {{ formatDateTimeShort(stu.submitTime) }}
                        </div>
                      </div>
                    </div>
                    <div class="flex shrink-0 items-center gap-1">
                      <JBadge v-if="stu.isLate" tone="red">迟交</JBadge>
                      <JBadge :tone="stu.status >= 3 ? 'green' : 'yellow'">
                        {{ stu.status >= 3 ? '已批改' : '待批改' }}
                      </JBadge>
                    </div>
                  </div>
                </div>
                <div v-else class="rounded-xl bg-paper/45 px-3 py-2 text-center text-[11px] text-ink-3">
                  暂无学员提交
                </div>
              </div>

              <!-- 未提交 -->
              <div>
                <div class="mb-1.5 flex items-center justify-between text-[11px]">
                  <span class="inline-flex items-center gap-1 font-bold text-ink-2">
                    <Clock class="h-3.5 w-3.5 text-ink-3" />
                    未提交
                  </span>
                  <span class="num-tabular text-ink-3">{{ missingList.length }} 人</span>
                </div>
                <div v-if="missingList.length" class="flex flex-wrap gap-1.5">
                  <span
                    v-for="stu in missingList"
                    :key="stu.studentId"
                    class="inline-flex items-center gap-1.5 rounded-full border border-line-weak bg-paper/65 py-0.5 pl-0.5 pr-2 text-[11px] font-medium text-ink-2"
                  >
                    <img
                      v-if="stu.avatarUrl && !failedAvatars[stu.studentId]"
                      :src="stu.avatarUrl"
                      :alt="stu.realName"
                      class="h-4.5 w-4.5 shrink-0 rounded-full object-cover opacity-80"
                      @error="failedAvatars[stu.studentId] = true"
                    />
                    <JAvatar
                      v-else
                      :name="stu.realName"
                      size="sm"
                      :tone="toneFor(stu.studentId)"
                      fallback="学"
                      class="!h-4.5 !w-4.5 !text-[9px] opacity-80"
                    />
                    {{ stu.realName }}
                  </span>
                </div>
                <div v-else class="rounded-xl bg-sk-green-face/45 px-3 py-1.5 text-center text-[11px] font-semibold text-sk-green">
                  全员已交齐
                </div>
              </div>
            </div>

            <!-- 底部快捷操作 -->
            <button
              type="button"
              class="flex w-full cursor-pointer items-center justify-between border-t border-line-hair bg-paper-elevated/75 px-4 py-2 text-xs font-bold text-accent transition hover:bg-accent-soft"
              @click="onReviewClick"
            >
              <span>打开批改抽屉</span>
              <ChevronRight class="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </span>
</template>
