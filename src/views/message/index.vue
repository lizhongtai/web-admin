<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { CheckCheck, MailOpen, Mail, BellRing, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JTabs from '@/components/ui/JTabs.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JSwitch from '@/components/ui/JSwitch.vue'
import {
  getMessages,
  readMessage,
  readAllMessages,
  getSubscriptions,
  saveSubscriptions
} from '@/api/message'
import { useRealtimeStore } from '@/stores/realtime'
import { formatDateTimeShort } from '@/utils/date'
import { toast } from '@/composables/useToast'
import type { MessageItem } from '@/types/api'

const queryClient = useQueryClient()
const realtimeStore = useRealtimeStore()
const filterTab = ref('all')
const page = ref(1)
const pageSize = 15

watch(filterTab, () => {
  page.value = 1
})

const { data: listRes, isLoading, isFetching, refetch } = useQuery({
  queryKey: ['messages', filterTab, page],
  queryFn: () =>
    getMessages({
      page: page.value,
      pageSize,
      isRead: filterTab.value === 'unread' ? false : undefined
    })
})

async function handleRefresh() {
  await Promise.all([refetch(), Promise.resolve(realtimeStore.refreshUnread())])
  toast.success('已刷新')
}

const totalPages = computed(() => Math.max(1, listRes.value?.totalPage ?? Math.ceil((listRes.value?.total ?? 0) / pageSize)))

const MSG_TYPE_MAP: Record<number, { label: string; source: string }> = {
  1: { label: '上课提醒', source: '排课引擎' },
  2: { label: '作业动态', source: '作业管理' },
  3: { label: '考勤动态', source: '签到系统' },
  4: { label: '请假调课', source: '教务审批' },
  5: { label: '学习报告', source: '成长报告' },
  6: { label: '系统公告', source: '机构通知' },
  7: { label: '导出完成', source: '导出中心' }
}

function getMessageTypeLabel(msg: MessageItem): string {
  return msg.typeLabel || msg.typeName || MSG_TYPE_MAP[Number(msg.type)]?.label || '系统通知'
}

function getMessageSource(msg: MessageItem): string {
  return msg.sourceText || MSG_TYPE_MAP[Number(msg.type)]?.source || '系统推送'
}

async function markOne(item: MessageItem) {
  if (item.isRead) return
  await readMessage(item.id)
  queryClient.invalidateQueries({ queryKey: ['messages'] })
  realtimeStore.refreshUnread()
}

async function markAll() {
  await readAllMessages()
  toast.success('已全部标为已读')
  queryClient.invalidateQueries({ queryKey: ['messages'] })
  realtimeStore.refreshUnread()
}

// 推送订阅偏好设置
const subOpen = ref(false)
const subLoading = ref(false)
const savingSub = ref(false)
const SUB_OPTIONS = [
  { code: 'ScheduleReminder', label: '课前上课提醒', desc: '开课前自动推送上课时间与教室' },
  { code: 'HomeworkAssigned', label: '作业布置与批改提醒', desc: '有新作业或老师完成批改时提醒' },
  { code: 'AttendanceNotice', label: '考勤签到通知', desc: '学员签到、迟到、缺勤状态变更' },
  { code: 'LeaveApproved', label: '请假与调课审批结果', desc: '请假审批或课次调整结果通知' },
  { code: 'ReportGenerated', label: '学习成长报告生成', desc: '周期学习报告生成后及时通知' }
]
const enabledCodes = ref<string[]>([])

async function openSubscriptions() {
  subOpen.value = true
  subLoading.value = true
  try {
    const list = await getSubscriptions()
    enabledCodes.value = (list ?? []).filter((x) => x.enabled).map((x) => x.templateCode)
  } catch {
    enabledCodes.value = []
  } finally {
    subLoading.value = false
  }
}

function toggleSub(code: string, val: boolean) {
  if (val && !enabledCodes.value.includes(code)) {
    enabledCodes.value.push(code)
  } else if (!val) {
    enabledCodes.value = enabledCodes.value.filter((c) => c !== code)
  }
}

async function handleSaveSubscriptions() {
  if (subLoading.value) return
  savingSub.value = true
  try {
    await saveSubscriptions(enabledCodes.value)
    toast.success('消息订阅偏好已保存')
    subOpen.value = false
  } finally {
    savingSub.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="信箱与消息中心" subtitle="汇总签到提醒、作业动态、调课通知与系统公告">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <JTabs
          v-model="filterTab"
          :items="[
            { value: 'all', label: '全部消息' },
            { value: 'unread', label: '仅看未读', badge: realtimeStore.unreadCount || undefined }
          ]"
        />
        <JButton variant="soft" size="sm" @click="openSubscriptions">
          <BellRing class="h-3.5 w-3.5" />
          订阅设置
        </JButton>
        <JButton variant="secondary" size="sm" @click="markAll">
          <CheckCheck class="h-3.5 w-3.5" />
          全部已读
        </JButton>
      </template>
    </JPageHeader>

    <JCard tape class="stagger-2">
      <div v-if="isLoading" class="space-y-3 py-4">
        <div v-for="n in 4" :key="n" class="h-16 animate-pulse rounded-xl bg-paper-elevated" />
      </div>

      <template v-else-if="listRes?.items?.length">
        <div class="divide-y divide-line-hair">
          <div
            v-for="msg in listRes.items"
            :key="msg.id"
            class="group flex cursor-pointer items-start gap-3.5 rounded-xl px-2 py-3.5 transition-colors hover:bg-paper/60"
            @click="markOne(msg)"
          >
            <div
              class="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
              :class="
                msg.isRead
                  ? 'border-line-weak bg-paper-elevated text-ink-3'
                  : 'border-accent/35 bg-accent-soft text-accent'
              "
            >
              <MailOpen v-if="msg.isRead" class="h-4 w-4" />
              <Mail v-else class="h-4 w-4" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-bold" :class="msg.isRead ? 'text-ink-2' : 'text-ink'">
                  {{ msg.title }}
                </span>
                <JBadge :tone="msg.isRead ? 'neutral' : 'accent'">
                  {{ getMessageTypeLabel(msg) }}
                </JBadge>
              </div>
              <p v-if="msg.content" class="mt-1 text-xs leading-relaxed text-ink-2">
                {{ msg.content }}
              </p>
              <div class="mt-1.5 text-[11px] text-ink-3">
                {{ getMessageSource(msg) }} · {{ formatDateTimeShort(msg.createdTime) }}
              </div>
            </div>
          </div>
        </div>

        <div class="mt-4 flex items-center justify-between border-t border-dashed border-line-weak pt-3 text-xs text-ink-2">
          <span class="num-tabular">共 {{ listRes.total }} 条 · 第 {{ page }} / {{ totalPages }} 页</span>
          <div class="flex items-center gap-1.5">
            <JButton size="xs" variant="secondary" :disabled="page <= 1" @click="page--">
              <ChevronLeft class="h-3.5 w-3.5" /> 上一页
            </JButton>
            <JButton size="xs" variant="secondary" :disabled="page >= totalPages" @click="page++">
              下一页 <ChevronRight class="h-3.5 w-3.5" />
            </JButton>
          </div>
        </div>
      </template>

      <JEmpty v-else title="信箱空空如也" description="目前没有新的站内消息" />
    </JCard>

    <JDrawer v-model:open="subOpen" title="消息推送订阅设置" subtitle="按需开启或静音各类教务与教学提醒" width="max-w-md">
      <div v-if="subLoading" class="space-y-3 py-2">
        <div class="h-14 animate-pulse rounded-2xl bg-paper-elevated" />
        <div v-for="n in 4" :key="n" class="h-16 animate-pulse rounded-2xl bg-paper-elevated/80" />
      </div>

      <div v-else class="space-y-5">
        <!-- 顶部订阅概览带 -->
        <div class="flex items-center justify-between rounded-2xl bg-paper/85 px-4 py-3 text-xs">
          <div class="flex items-center gap-2.5">
            <div class="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <BellRing class="h-4 w-4" />
            </div>
            <div>
              <div class="font-bold text-ink">已开启 {{ enabledCodes.length }} / {{ SUB_OPTIONS.length }} 项提醒</div>
              <div class="text-[11px] text-ink-3">修改后点击底部按钮即时生效</div>
            </div>
          </div>
          <button
            type="button"
            class="cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold text-accent transition-colors hover:bg-accent-soft"
            @click="enabledCodes = enabledCodes.length === SUB_OPTIONS.length ? [] : SUB_OPTIONS.map((o) => o.code)"
          >
            {{ enabledCodes.length === SUB_OPTIONS.length ? '全部静音' : '全部开启' }}
          </button>
        </div>

        <section class="space-y-2.5">
          <div class="sheet-section-head"><span>业务提醒频道</span></div>
          <div
            v-for="opt in SUB_OPTIONS"
            :key="opt.code"
            class="flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 transition-all duration-200"
            :class="
              enabledCodes.includes(opt.code)
                ? 'bg-accent-soft/45 ring-1 ring-accent/20'
                : 'bg-paper/65 hover:bg-paper-elevated/70'
            "
          >
            <div class="min-w-0">
              <div class="text-sm font-bold text-ink">{{ opt.label }}</div>
              <div class="mt-0.5 text-xs text-ink-3">{{ opt.desc }}</div>
            </div>
            <JSwitch
              :model-value="enabledCodes.includes(opt.code)"
              @update:model-value="(v) => toggleSub(opt.code, Boolean(v))"
            />
          </div>
        </section>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="subOpen = false">取消</JButton>
        <JButton :loading="savingSub" :disabled="subLoading" @click="handleSaveSubscriptions">保存订阅</JButton>
      </template>
    </JDrawer>
  </div>
</template>
