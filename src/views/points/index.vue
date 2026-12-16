<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import {
  Award,
  Gift,
  PlusCircle,
  History,
  RefreshCw,
  Search,
  CheckCircle2,
  PenTool,
  Users,
  Sparkles,
  BookOpen,
  CalendarClock,
  Star,
  UserCheck,
  RotateCcw
} from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatar from '@/components/ui/JAvatar.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JInput from '@/components/ui/JInput.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JTabs from '@/components/ui/JTabs.vue'
import JTextarea from '@/components/ui/JTextarea.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JDialog from '@/components/ui/JDialog.vue'
import JSignaturePad from '@/components/ui/JSignaturePad.vue'
import JOdometerCounter from '@/components/ui/JOdometerCounter.vue'
import { getPointOverview, getAllPointRecords, getStudentPointRecords, adjustStudentPoints, redeemStudentGift, type PointOverview, type PagedPointRecords,
  type StudentPointSummary,
  type StudentPointRecord,
  type StudentPointLedger
} from '@/api/points'
import { formatDateTimeShort } from '@/utils/date'
import { POINTS_SOURCE_OPTIONS, genderAvatarTone, genderBadgeText, genderBadgeTone } from '@/utils/selectOptions'
import { toast } from '@/composables/useToast'

const queryClient = useQueryClient()

const activeTab = ref('students')
const keyword = ref('')
const statusFilter = ref<string | number | undefined>(undefined)

// 全部积分明细 Tab 的查询状态
const recPage = ref(1)
const recPageSize = ref(20)
const recKeyword = ref('')
const recSourceType = ref<string | number | undefined>(undefined)

const hasStudentFilters = computed(() => Boolean(keyword.value.trim() || statusFilter.value !== undefined))
function resetStudentFilters() {
  keyword.value = ''
  statusFilter.value = undefined
}

const hasRecordFilters = computed(() => Boolean(recKeyword.value.trim() || recSourceType.value !== undefined))
function resetRecordFilters() {
  recKeyword.value = ''
  recSourceType.value = undefined
  recPage.value = 1
}

const { data: overview, isLoading, isFetching: fetchingOverview, refetch } = useQuery<PointOverview>({
  queryKey: ['points', 'overview', keyword],
  queryFn: () =>
    getPointOverview({
      keyword: keyword.value.trim() || undefined
    })
})

const { data: allRecordsRes, isLoading: allRecordsLoading, isFetching: fetchingRecords, refetch: refetchRecords } = useQuery<PagedPointRecords>({
  queryKey: ['points', 'records', recPage, recPageSize, recKeyword, recSourceType],
  queryFn: () =>
    getAllPointRecords({
      page: recPage.value,
      pageSize: recPageSize.value,
      keyword: recKeyword.value.trim() || undefined,
      sourceType: recSourceType.value ? Number(recSourceType.value) : undefined
    })
})

const isFetching = computed(() => fetchingOverview.value || fetchingRecords.value)

const threshold = computed(() => overview.value?.redeemThreshold ?? 30)

const statusOptions = computed(() => [
  { label: '可兑换礼物', value: 'redeemable', hint: `≥ ${threshold.value} 分`, dotTone: 'green' as const },
  { label: '即将达标', value: 'near', hint: `${Math.max(0, threshold.value - 10)} ~ ${threshold.value - 0.5} 分`, dotTone: 'yellow' as const },
  { label: '积攒中', value: 'growing', hint: `0 ~ ${Math.max(0, threshold.value - 10.5)} 分`, dotTone: 'blue' as const },
  { label: '负分待关注', value: 'negative', hint: '< 0 分', dotTone: 'red' as const }
])

const filteredItems = computed(() => {
  const raw = overview.value?.items ?? []
  const t = threshold.value
  if (statusFilter.value === 'redeemable') return raw.filter((x) => x.canRedeem)
  if (statusFilter.value === 'near') return raw.filter((x) => !x.canRedeem && x.totalPoints >= Math.max(0, t - 10))
  if (statusFilter.value === 'growing') return raw.filter((x) => x.totalPoints >= 0 && x.totalPoints < Math.max(0, t - 10))
  if (statusFilter.value === 'negative') return raw.filter((x) => x.totalPoints < 0)
  return raw
})

const studentColumns: TableColumn<StudentPointSummary>[] = [
  { key: 'student', label: '学员', width: '210px' },
  { key: 'gender', label: '性别', align: 'center', width: '80px' },
  { key: 'totalPoints', label: '当前总分', width: '210px' },
  { key: 'breakdown', label: '积分构成', width: '220px' },
  { key: 'lastChange', label: '最近变动' },
  { key: 'actions', label: '操作', align: 'right', width: '240px' }
]

const recordColumns: TableColumn<StudentPointRecord>[] = [
  { key: 'student', label: '学员', width: '190px' },
  { key: 'sourceType', label: '来源', width: '125px' },
  { key: 'detail', label: '关联课次与变动详情' },
  { key: 'points', label: '变动 / 结余', align: 'right', width: '125px' },
  { key: 'operatorName', label: '操作人 / 记录时间', width: '155px' }
]

function fmtPoints(v: number, showPlus = false) {
  const rounded = Math.round((Number(v) || 0) * 10) / 10
  const s = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
  if (showPlus && rounded > 0) return `+${s}`
  return s
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function fmtLessonSlot(start?: string, end?: string) {
  if (!start) return ''
  const s = new Date(start)
  if (Number.isNaN(s.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  const datePart = `${s.getMonth() + 1}月${s.getDate()}日 ${WEEKDAYS[s.getDay()]}`
  const timePart = `${pad(s.getHours())}:${pad(s.getMinutes())}`
  if (end) {
    const e = new Date(end)
    if (!Number.isNaN(e.getTime())) {
      return `${datePart} ${timePart}–${pad(e.getHours())}:${pad(e.getMinutes())}`
    }
  }
  return `${datePart} ${timePart}`
}

function avatarTone(gender?: number) {
  return genderAvatarTone(gender, 'male')
}

function sourceTone(type: number): 'green' | 'blue' | 'red' | 'yellow' | 'neutral' {
  if (type === 1) return 'blue'
  if (type === 2) return 'green'
  if (type === 3) return 'red'
  if (type === 4) return 'yellow'
  return 'neutral'
}

function sourceAccentBar(type: number) {
  if (type === 1) return 'bg-sky-500'
  if (type === 2) return 'bg-emerald-500'
  if (type === 3) return 'bg-rose-500'
  if (type === 4) return 'bg-amber-500'
  return 'bg-ink-3'
}

async function handleRefresh() {
  await Promise.all([refetch(), refetchRecords()])
  toast.success('已刷新')
}

// ── 单个学员积分明细抽屉（纯流水查看，突出哪天哪节什么课） ───────────────────────
const drawerOpen = ref(false)
const activeStudentId = ref<number | null>(null)
const activeStudentMeta = ref<{ gender?: number; studentNo?: string } | null>(null)
const ledgerLoading = ref(false)
const ledger = ref<StudentPointLedger | null>(null)
const previewSignature = ref<string | null>(null)
const previewSignatureOpen = computed({
  get: () => Boolean(previewSignature.value),
  set: (v: boolean) => {
    if (!v) previewSignature.value = null
  },
})

async function openLedger(studentId: number, meta?: { gender?: number; studentNo?: string }) {
  activeStudentId.value = studentId
  if (meta) {
    activeStudentMeta.value = meta
  } else {
    const matched = (overview.value?.items ?? []).find((x) => x.studentId === studentId)
    activeStudentMeta.value = matched ? { gender: matched.gender, studentNo: matched.studentNo } : null
  }
  drawerOpen.value = true
  await loadLedger(studentId)
}

let ledgerReqSeq = 0

async function loadLedger(studentId: number) {
  const seq = ++ledgerReqSeq
  ledgerLoading.value = true
  try {
    const res = await getStudentPointRecords(studentId, { page: 1, pageSize: 100 })
    if (seq !== ledgerReqSeq) return
    ledger.value = res
  } finally {
    if (seq === ledgerReqSeq) {
      ledgerLoading.value = false
    }
  }
}

async function refreshAll() {
  await queryClient.invalidateQueries({ queryKey: ['points'] })
  if (drawerOpen.value && activeStudentId.value) {
    await loadLedger(activeStudentId.value)
  }
}

// ── 手动调分弹窗（里程表进位计数器：-5.0 ~ +5.0，步长 0.5 分，必填备注） ────────
const adjustOpen = ref(false)
const adjustSubmitting = ref(false)
const adjustTarget = ref<{ studentId: number; realName: string; totalPoints: number; gender?: number } | null>(null)
const adjustDelta = ref(0.5)
const adjustRemark = ref('')

const adjustPreviewTotal = computed(() => {
  const cur = adjustTarget.value?.totalPoints ?? 0
  return Math.round((cur + adjustDelta.value) * 10) / 10
})

function openAdjust(row: { studentId: number; realName: string; totalPoints: number; gender?: number }) {
  adjustTarget.value = {
    studentId: row.studentId,
    realName: row.realName,
    totalPoints: row.totalPoints,
    gender: row.gender
  }
  adjustDelta.value = 0.5
  adjustRemark.value = ''
  adjustOpen.value = true
}

async function submitAdjust() {
  if (!adjustTarget.value) return
  const delta = Math.round(adjustDelta.value * 10) / 10
  if (delta === 0) {
    toast.warning('请拨动里程表选择非 0 的加减分值（每次 ±0.5 分）')
    return
  }
  if (Math.abs(delta) > 5) {
    toast.error('单次加减分不能超过 ±5 分')
    return
  }
  if (!adjustRemark.value.trim()) {
    toast.warning('请输入加减分备注说明')
    return
  }
  adjustSubmitting.value = true
  try {
    const res = await adjustStudentPoints({
      studentId: adjustTarget.value.studentId,
      points: delta,
      remark: adjustRemark.value.trim()
    })
    toast.success(
      `已为「${adjustTarget.value.realName}」${delta > 0 ? '加分' : '扣分'} ${fmtPoints(delta, true)} 分，当前总分 ${fmtPoints(res.totalPoints)} 分`
    )
    adjustOpen.value = false
    await refreshAll()
  } finally {
    adjustSubmitting.value = false
  }
}

// ── 兑换礼物弹窗（固定扣 30 分 + 学生手写签名确认） ────────────────────────────
const redeemOpen = ref(false)
const redeemSubmitting = ref(false)
const redeemTarget = ref<{ studentId: number; realName: string; totalPoints: number; gender?: number } | null>(null)
const redeemForm = reactive({
  giftName: '',
  remark: ''
})
const sigPadRef = ref<InstanceType<typeof JSignaturePad> | null>(null)
const hasSignature = ref(false)

function openRedeem(row: { studentId: number; realName: string; totalPoints: number; gender?: number }) {
  if (row.totalPoints < threshold.value) {
    toast.error(
      `「${row.realName}」当前积分为 ${fmtPoints(row.totalPoints)} 分，还差 ${fmtPoints(threshold.value - row.totalPoints)} 分即可兑换礼物`
    )
    return
  }
  redeemTarget.value = {
    studentId: row.studentId,
    realName: row.realName,
    totalPoints: row.totalPoints,
    gender: row.gender
  }
  redeemForm.giftName = ''
  redeemForm.remark = ''
  hasSignature.value = false
  redeemOpen.value = true
  nextTick(() => {
    sigPadRef.value?.clearSignature()
  })
}

async function submitRedeem() {
  if (!redeemTarget.value) return
  const signatureUrl = sigPadRef.value?.getDataUrl() || ''
  if (!signatureUrl) {
    toast.warning('请让学生在签名区手写签名确认后再提交')
    return
  }
  redeemSubmitting.value = true
  try {
    const res = await redeemStudentGift({
      studentId: redeemTarget.value.studentId,
      giftName: redeemForm.giftName.trim() || undefined,
      remark: redeemForm.remark.trim() || undefined,
      signatureUrl
    })
    toast.success(
      `「${redeemTarget.value.realName}」兑换礼物成功，已扣减 ${threshold.value} 分，剩余 ${fmtPoints(res.totalPoints)} 分`
    )
    redeemOpen.value = false
    await refreshAll()
  } finally {
    redeemSubmitting.value = false
  }
}
</script>

<template>
  <div class="space-y-5">
    <JPageHeader
      title="积分管理"
      subtitle="课后反馈自动计分（5星+1 / 4星+0.5 / 3星0 / 2星-0.5 / 1星-1），满 30 分可由学生签名兑换礼物"
    >
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <JTabs
          v-model="activeTab"
          :items="[
            { value: 'students', label: '学员总分', badge: overview?.totalStudents || undefined },
            { value: 'records', label: '全部积分明细', badge: allRecordsRes?.total || undefined }
          ]"
        />
      </template>
    </JPageHeader>

    <!-- 顶部紧凑单行 KPI 统计条 -->
    <section class="stagger-1">
      <JCard class="!p-0 overflow-hidden">
        <div class="grid grid-cols-2 divide-y divide-line-hair lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div class="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <div class="text-xs font-medium text-ink-2">在册学员</div>
              <div class="num-tabular mt-0.5 flex items-baseline gap-1">
                <span class="font-serif text-2xl font-bold text-ink">{{ overview?.totalStudents ?? 0 }}</span>
                <span class="text-xs text-ink-3">人</span>
              </div>
            </div>
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-300">
              <Users class="h-4 w-4" />
            </span>
          </div>

          <div class="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <div class="text-xs font-medium text-ink-2">可兑礼物（≥{{ threshold }}分）</div>
              <div class="num-tabular mt-0.5 flex items-baseline gap-1">
                <span class="font-serif text-2xl font-bold text-sk-yellow">{{ overview?.redeemableCount ?? 0 }}</span>
                <span class="text-xs text-ink-3">位达标</span>
              </div>
            </div>
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/14 text-amber-600 dark:text-amber-300">
              <Gift class="h-4 w-4" />
            </span>
          </div>

          <div class="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <div class="text-xs font-medium text-ink-2">累计剩余总分</div>
              <div class="num-tabular mt-0.5 flex items-baseline gap-1">
                <span class="font-serif text-2xl font-bold text-sk-green">{{ fmtPoints(overview?.totalPoints ?? 0) }}</span>
                <span class="text-xs text-ink-3">分</span>
              </div>
            </div>
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-300">
              <Award class="h-4 w-4" />
            </span>
          </div>

          <div class="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <div class="text-xs font-medium text-ink-2">累计兑换次数</div>
              <div class="num-tabular mt-0.5 flex items-baseline gap-1">
                <span class="font-serif text-2xl font-bold text-accent">{{ overview?.totalRedeemedCount ?? 0 }}</span>
                <span class="text-xs text-ink-3">份礼物</span>
              </div>
            </div>
            <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-300">
              <Sparkles class="h-4 w-4" />
            </span>
          </div>
        </div>
      </JCard>
    </section>

    <!-- 视图内容：学员积分总览 / 全部积分明细 -->
    <div class="stagger-2">
      <!-- Tab 1：学员总分列表 -->
      <JDataTable
        v-if="activeTab === 'students'"
        key="points-students-table"
        :data="filteredItems"
        :columns="studentColumns"
        :loading="isLoading"
      >
        <template #toolbar>
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="w-64">
              <JInput v-model="keyword" placeholder="搜索学生姓名 / 学号" clearable>
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <div class="w-48">
              <JSelect
                v-model="statusFilter"
                placeholder="全部积分状态"
                clearable
                :options="statusOptions"
              />
            </div>
            <JButton v-if="hasStudentFilters" variant="ghost" size="xs" @click="resetStudentFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
          <div class="hidden rounded-full border border-line-hair bg-paper-elevated/70 px-3 py-1 text-[11px] font-medium text-ink-2 sm:block">
            5★ +1 · 4★ +0.5 · 3★ 0 · 2★ −0.5 · 1★ −1
          </div>
        </template>

        <template #cell-student="{ row }">
          <button
            type="button"
            class="group flex cursor-pointer items-center gap-2.5 text-left"
            @click="openLedger(row.studentId, { gender: row.gender, studentNo: row.studentNo })"
          >
            <JAvatarCard
              :name="row.realName"
              size="md"
              :tone="genderAvatarTone(row.gender, 'male')"
              fallback="学"
              :subtitle="`学号：${row.studentNo || '未编学号'}`"
              :badge="genderBadgeText(row.gender)"
              :badge-tone="genderBadgeTone(row.gender)"
              :meta="[
                { label: '当前总分', value: `${row.totalPoints ?? 0} 分` },
                { label: '反馈得分', value: `${row.feedbackPoints ?? 0} 分` },
                { label: '已兑换次数', value: `${row.redeemedCount ?? 0} 次` }
              ]"
              footer-title="点击查看完整积分台账"
            />
            <div class="min-w-0">
              <div class="truncate font-semibold text-ink transition-colors group-hover:text-accent">
                {{ row.realName }}
              </div>
              <div class="font-mono text-[11px] text-ink-3">{{ row.studentNo }}</div>
            </div>
          </button>
        </template>

        <template #cell-gender="{ row }">
          <span
            class="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold"
            :class="
              Number(row.gender) === 2
                ? 'border-rose-500/25 bg-rose-500/12 text-rose-600 dark:text-rose-300'
                : 'border-sky-500/25 bg-sky-500/12 text-sky-700 dark:text-sky-300'
            "
          >
            <span class="h-1.5 w-1.5 rounded-full" :class="Number(row.gender) === 2 ? 'bg-rose-500' : 'bg-sky-500'" />
            {{ Number(row.gender) === 2 ? '女' : '男' }}
          </span>
        </template>

        <template #cell-totalPoints="{ row }">
          <div class="space-y-1.5">
            <div class="flex items-center gap-1.5">
              <span
                class="num-tabular font-serif text-lg font-bold"
                :class="row.canRedeem ? 'text-sk-yellow' : row.totalPoints < 0 ? 'text-sk-red' : 'text-ink'"
              >
                {{ fmtPoints(row.totalPoints) }} 分
              </span>
              <JBadge v-if="row.canRedeem" tone="yellow">可兑换</JBadge>
            </div>
            <div class="flex items-center gap-2">
              <div class="h-1.5 w-24 overflow-hidden rounded-full bg-paper-elevated">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  :class="row.canRedeem ? 'bg-amber-500' : 'bg-accent'"
                  :style="{ width: `${row.progressPercent}%` }"
                />
              </div>
              <span class="num-tabular text-[11px] text-ink-3">
                {{ Math.max(0, Math.min(row.totalPoints, threshold)) }}/{{ threshold }}
              </span>
            </div>
          </div>
        </template>

        <template #cell-breakdown="{ row }">
          <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
            <JBadge tone="blue">反馈 {{ fmtPoints(row.feedbackPoints, true) }}</JBadge>
            <JBadge tone="green">调分 {{ fmtPoints(row.manualPoints, true) }}</JBadge>
            <JBadge v-if="row.redeemedCount > 0" tone="yellow">已兑 {{ row.redeemedCount }} 次</JBadge>
          </div>
        </template>

        <template #cell-lastChange="{ row }">
          <div v-if="row.lastChangeTime" class="min-w-0">
            <div class="truncate text-xs text-ink-2">{{ row.lastRemark || '积分变动' }}</div>
            <div class="text-[11px] text-ink-3">{{ formatDateTimeShort(row.lastChangeTime) }}</div>
          </div>
          <span v-else class="text-xs text-ink-3">暂无记录</span>
        </template>

        <template #cell-actions="{ row }">
          <div class="flex items-center justify-end gap-1.5">
            <JButton
              size="xs"
              variant="secondary"
              @click="openLedger(row.studentId, { gender: row.gender, studentNo: row.studentNo })"
            >
              <History class="h-3 w-3" /> 明细
            </JButton>
            <JButton size="xs" variant="soft" @click="openAdjust(row)">
              <PlusCircle class="h-3 w-3" /> 调分
            </JButton>
            <JButton
              size="xs"
              :variant="row.canRedeem ? 'primary' : 'secondary'"
              :class="!row.canRedeem ? 'opacity-60' : undefined"
              @click="openRedeem(row)"
            >
              <Gift class="h-3 w-3" /> 兑礼
            </JButton>
          </div>
        </template>
      </JDataTable>

      <!-- Tab 2：全部积分明细（突出哪天哪节什么课 + 统一头像 + 星级 + 备注） -->
      <JDataTable
        v-else
        key="points-records-table"
        :data="allRecordsRes?.items ?? []"
        :columns="recordColumns"
        :loading="allRecordsLoading"
        :total="allRecordsRes?.total ?? 0"
        v-model:page="recPage"
        v-model:page-size="recPageSize"
      >
        <template #toolbar>
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="w-64">
              <JInput v-model="recKeyword" placeholder="搜索学生 / 课程 / 老师 / 备注" clearable @enter="recPage = 1">
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <div class="w-44">
              <JSelect
                v-model="recSourceType"
                placeholder="全部积分来源"
                clearable
                :options="POINTS_SOURCE_OPTIONS"
                @change="recPage = 1"
              />
            </div>
            <JButton v-if="hasRecordFilters" variant="ghost" size="xs" @click="resetRecordFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
          <div class="hidden rounded-full border border-line-hair bg-paper-elevated/70 px-3 py-1 text-[11px] font-medium text-ink-2 sm:block">
            课后反馈自动关联上课日期、课次与课程名称
          </div>
        </template>

        <template #cell-student="{ row }">
          <button
            type="button"
            class="group flex cursor-pointer items-center gap-2.5 text-left"
            @click="openLedger(row.studentId, { gender: row.studentGender, studentNo: row.studentNo })"
          >
            <JAvatarCard
              :name="row.studentName"
              size="md"
              :tone="genderAvatarTone(row.studentGender, 'male')"
              fallback="学"
              :subtitle="`学号：${row.studentNo || '未编学号'}`"
              :badge="genderBadgeText(row.studentGender)"
              :badge-tone="genderBadgeTone(row.studentGender)"
              :meta="[
                { label: '变动来源', value: row.sourceTypeName },
                { label: '本次变动', value: `${row.points > 0 ? '+' : ''}${row.points} 分` },
                { label: '变动后余额', value: `${row.balanceAfter} 分` }
              ]"
              :footer-title="row.remark || '点击查看积分台账'"
            />
            <div class="min-w-0">
              <div class="truncate font-semibold text-ink transition-colors group-hover:text-accent">
                {{ row.studentName }}
              </div>
              <div class="font-mono text-[11px] text-ink-3">{{ row.studentNo }}</div>
            </div>
          </button>
        </template>

        <template #cell-sourceType="{ row }">
          <div class="flex flex-col items-start gap-1">
            <JBadge :tone="sourceTone(row.sourceType)">{{ row.sourceTypeName }}</JBadge>
            <div v-if="row.rating" class="inline-flex items-center gap-0.5 text-amber-500">
              <Star
                v-for="n in 5"
                :key="n"
                class="h-3 w-3"
                :class="n <= row.rating ? 'fill-amber-400 text-amber-400' : 'text-line-strong'"
              />
            </div>
          </div>
        </template>

        <template #cell-detail="{ row }">
          <div class="space-y-1.5 py-0.5">
            <!-- 关联课次高亮卡片（哪天的哪节什么课） -->
            <div
              v-if="row.courseName || row.lessonStartTime"
              class="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg border border-sky-500/20 bg-sky-500/[0.07] px-2.5 py-1.5 text-[11.5px]"
            >
              <span v-if="row.courseName" class="inline-flex items-center gap-1 font-semibold text-ink">
                <BookOpen class="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                {{ row.courseName }}
              </span>
              <span
                v-if="row.subject"
                class="rounded bg-sky-500/15 px-1.5 py-0.2 text-[10.5px] font-medium text-sky-700 dark:text-sky-300"
              >
                {{ row.subject }}
              </span>
              <span v-if="row.lessonStartTime" class="inline-flex items-center gap-1 font-mono text-[11px] text-ink-2">
                <CalendarClock class="h-3 w-3 text-ink-3" />
                {{ fmtLessonSlot(row.lessonStartTime, row.lessonEndTime) }}
              </span>
              <span v-if="row.teacherName" class="inline-flex items-center gap-1 text-[11px] text-ink-3">
                <UserCheck class="h-3 w-3" />
                {{ row.teacherName }}
              </span>
            </div>

            <!-- 备注说明 + 签名凭证 -->
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs leading-relaxed text-ink-2">{{ row.remark || '积分变动' }}</span>
              <button
                v-if="row.signatureUrl"
                type="button"
                class="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-line-weak bg-card px-2 py-0.5 text-[11px] font-medium text-accent transition-colors hover:border-accent"
                @click="previewSignature = row.signatureUrl || null"
              >
                <PenTool class="h-3 w-3" /> 查看签名
              </button>
            </div>
          </div>
        </template>

        <template #cell-points="{ row }">
          <div class="text-right">
            <div
              class="num-tabular font-serif text-base font-bold"
              :class="row.points > 0 ? 'text-sk-green' : row.points < 0 ? 'text-sk-red' : 'text-ink-3'"
            >
              {{ fmtPoints(row.points, true) }}
            </div>
            <div class="num-tabular text-[11px] text-ink-3">余 {{ fmtPoints(row.balanceAfter) }} 分</div>
          </div>
        </template>

        <template #cell-operatorName="{ row }">
          <div>
            <div class="text-xs font-medium text-ink">{{ row.operatorName || '系统' }}</div>
            <div class="num-tabular text-[11px] text-ink-3">{{ formatDateTimeShort(row.createdTime) }}</div>
          </div>
        </template>
      </JDataTable>
    </div>

    <!-- 单个学员积分明细抽屉（纯流水时间轴，突出哪天哪节什么课） -->
    <JDrawer
      v-model:open="drawerOpen"
      :title="ledger ? `${ledger.realName} · 积分明细` : '积分明细'"
      subtitle="完整记录每一节上课反馈、手动调分与兑换礼物流水"
      width="max-w-xl"
    >
      <div v-if="ledgerLoading" class="py-12 text-center text-sm text-ink-3">正在加载积分明细…</div>
      <div v-else-if="ledger" class="space-y-4">
        <div class="flex items-center justify-between gap-4 rounded-2xl border border-line-weak bg-paper-elevated/65 p-4">
          <div class="flex items-center gap-3">
            <JAvatar
              :name="ledger.realName"
              size="lg"
              :tone="avatarTone(activeStudentMeta?.gender ?? ledger.gender)"
              class="rounded-full"
            />
            <div>
              <div class="flex items-center gap-2">
                <span class="font-semibold text-ink">{{ ledger.realName }}</span>
                <JBadge v-if="ledger.canRedeem" tone="yellow">可兑换礼物</JBadge>
              </div>
              <div class="mt-0.5 text-xs text-ink-3">
                <span v-if="ledger.studentNo || activeStudentMeta?.studentNo" class="font-mono">
                  {{ ledger.studentNo || activeStudentMeta?.studentNo }} ·
                </span>
                共 {{ ledger.total }} 条流水 · 已兑 {{ ledger.redeemedCount }} 次
              </div>
            </div>
          </div>
          <div class="text-right">
            <div class="text-[11px] text-ink-3">当前可用积分</div>
            <div class="mt-0.5 flex items-baseline justify-end gap-1">
              <span
                class="num-tabular font-serif text-3xl font-bold"
                :class="ledger.canRedeem ? 'text-sk-yellow' : ledger.totalPoints < 0 ? 'text-sk-red' : 'text-ink'"
              >
                {{ fmtPoints(ledger.totalPoints) }}
              </span>
              <span class="text-xs text-ink-2">分</span>
            </div>
          </div>
        </div>

        <JEmpty
          v-if="ledger.items.length === 0"
          compact
          title="暂无积分流水记录"
          description="该学员目前还没有积分变动记录"
        />
        <div v-else class="space-y-3">
          <div
            v-for="rec in ledger.items"
            :key="rec.id"
            class="relative flex overflow-hidden rounded-2xl border border-line-hair bg-card transition-colors hover:border-line-weak"
          >
            <!-- 左侧语义色条 -->
            <span class="w-1 shrink-0 self-stretch" :class="sourceAccentBar(rec.sourceType)" />

            <div class="min-w-0 flex-1 space-y-2 p-3.5">
              <!-- 顶行：来源 + 星级 + 变动分值 -->
              <div class="flex items-start justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2">
                  <JBadge :tone="sourceTone(rec.sourceType)">{{ rec.sourceTypeName }}</JBadge>
                  <div v-if="rec.rating" class="inline-flex items-center gap-0.5">
                    <Star
                      v-for="n in 5"
                      :key="n"
                      class="h-3.5 w-3.5"
                      :class="n <= rec.rating ? 'fill-amber-400 text-amber-400' : 'text-line-strong'"
                    />
                  </div>
                </div>
                <div class="shrink-0 text-right">
                  <div
                    class="num-tabular font-serif text-lg leading-none font-bold"
                    :class="rec.points > 0 ? 'text-sk-green' : rec.points < 0 ? 'text-sk-red' : 'text-ink-3'"
                  >
                    {{ fmtPoints(rec.points, true) }}
                  </div>
                  <div class="num-tabular mt-1 text-[11px] text-ink-3">余 {{ fmtPoints(rec.balanceAfter) }} 分</div>
                </div>
              </div>

              <!-- 突出显示：哪天的哪节什么课 -->
              <div
                v-if="rec.courseName || rec.lessonStartTime"
                class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-sky-500/20 bg-sky-500/[0.07] px-3 py-2 text-xs"
              >
                <span v-if="rec.courseName" class="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <BookOpen class="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  {{ rec.courseName }}
                </span>
                <span
                  v-if="rec.subject"
                  class="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10.5px] font-medium text-sky-700 dark:text-sky-300"
                >
                  {{ rec.subject }}
                </span>
                <span v-if="rec.lessonStartTime" class="inline-flex items-center gap-1 font-mono text-[11.5px] text-ink-2">
                  <CalendarClock class="h-3.5 w-3.5 text-ink-3" />
                  {{ fmtLessonSlot(rec.lessonStartTime, rec.lessonEndTime) }}
                </span>
                <span v-if="rec.teacherName" class="inline-flex items-center gap-1 text-[11.5px] text-ink-3">
                  <UserCheck class="h-3.5 w-3.5" />
                  {{ rec.teacherName }}
                </span>
              </div>

              <!-- 变动备注 -->
              <div class="text-[13px] leading-relaxed text-ink">{{ rec.remark || '积分变动' }}</div>

              <!-- 兑换礼物签名凭证 -->
              <div
                v-if="rec.signatureUrl"
                class="flex items-center justify-between gap-3 rounded-xl border border-line-weak bg-paper-elevated/55 px-3 py-2"
              >
                <span class="inline-flex items-center gap-1.5 text-xs font-medium text-ink-2">
                  <PenTool class="h-3.5 w-3.5 text-accent" /> 学生手写确认签名
                </span>
                <button
                  type="button"
                  class="cursor-pointer overflow-hidden rounded-lg border border-line-hair bg-[#f8f4ec] dark:bg-[#e8e1d3] p-1"
                  @click="previewSignature = rec.signatureUrl || null"
                >
                  <img :src="rec.signatureUrl" alt="学生签名" class="h-10 w-24 object-contain" />
                </button>
              </div>

              <!-- 底部元信息 -->
              <div class="flex items-center justify-between border-t border-dashed border-line-hair pt-2 text-[11px] text-ink-3">
                <span>操作人：{{ rec.operatorName || '系统' }}</span>
                <span class="num-tabular">记录于 {{ formatDateTimeShort(rec.createdTime) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </JDrawer>

    <!-- 手动调分弹窗：里程表进位计数器（-5.0 ~ +5.0，步长 ±0.5，必填备注） -->
    <JDialog
      v-model:open="adjustOpen"
      :title="adjustTarget ? `调整积分 · ${adjustTarget.realName}` : '调整积分'"
      subtitle="拨动里程表选择本次加减分值（每次 ±0.5 分，上限 ±5 分），提交后同步通知学生与家长"
      width="max-w-lg"
    >
      <div v-if="adjustTarget" class="space-y-5">
        <!-- 里程表进位计数器 -->
        <div class="flex flex-col items-center justify-center rounded-2xl border border-line-weak bg-paper-elevated/60 px-4 py-5">
          <JOdometerCounter v-model="adjustDelta" :min="-5" :max="5" :step="0.5" />
        </div>

        <!-- 实时变动预览 -->
        <div class="flex items-center justify-between rounded-xl border border-line-hair bg-card px-4 py-3 text-xs">
          <div class="flex items-center gap-2.5">
            <JAvatar :name="adjustTarget.realName" size="sm" :tone="avatarTone(adjustTarget.gender)" />
            <span class="text-ink-2">
              当前：<strong class="num-tabular text-ink">{{ fmtPoints(adjustTarget.totalPoints) }} 分</strong>
            </span>
          </div>
          <div class="flex items-center gap-2">
            <JBadge :tone="adjustDelta > 0 ? 'green' : adjustDelta < 0 ? 'red' : 'neutral'">
              {{ fmtPoints(adjustDelta, true) }} 分
            </JBadge>
            <span class="text-ink-3">→</span>
            <strong
              class="num-tabular font-serif text-base"
              :class="adjustDelta > 0 ? 'text-sk-green' : adjustDelta < 0 ? 'text-sk-red' : 'text-ink'"
            >
              {{ fmtPoints(adjustPreviewTotal) }} 分
            </strong>
          </div>
        </div>

        <JFormField label="变动备注" required hint="必填，将记录在积分明细并同步通知学生与家长">
          <JTextarea
            v-model="adjustRemark"
            :rows="3"
            placeholder="请输入本次加分或扣分原因…"
          />
        </JFormField>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="adjustOpen = false">取消</JButton>
        <JButton :loading="adjustSubmitting" :disabled="adjustDelta === 0" @click="submitAdjust">
          <CheckCircle2 class="h-3.5 w-3.5" />
          {{ adjustDelta > 0 ? `确认加 ${fmtPoints(adjustDelta)} 分` : adjustDelta < 0 ? `确认扣 ${fmtPoints(Math.abs(adjustDelta))} 分` : '请选择分值' }}
        </JButton>
      </template>
    </JDialog>

    <!-- 兑换礼物弹窗（固定扣 30 分 + 学生手写签名） -->
    <JDialog
      v-model:open="redeemOpen"
      :title="redeemTarget ? `兑换礼物 · ${redeemTarget.realName}` : '兑换礼物'"
      :subtitle="`兑换礼物固定扣减 ${threshold} 分，需学生本人手写签名确认`"
      width="max-w-lg"
    >
      <div v-if="redeemTarget" class="space-y-4">
        <div class="flex items-center justify-between rounded-2xl border border-line-weak bg-paper-elevated/65 px-4 py-3">
          <div>
            <div class="text-[11px] text-ink-3">当前积分</div>
            <div class="num-tabular font-serif text-2xl font-bold text-ink">{{ fmtPoints(redeemTarget.totalPoints) }} 分</div>
          </div>
          <JBadge tone="yellow">−{{ threshold }} 分</JBadge>
          <div class="text-right">
            <div class="text-[11px] text-ink-3">兑换后余</div>
            <div class="num-tabular font-serif text-2xl font-bold text-accent">
              {{ fmtPoints(redeemTarget.totalPoints - threshold) }} 分
            </div>
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <JFormField label="礼物名称">
            <JInput v-model="redeemForm.giftName" placeholder="选填，默认「课堂礼物」" />
          </JFormField>
          <JFormField label="补充备注">
            <JInput v-model="redeemForm.remark" placeholder="选填" />
          </JFormField>
        </div>

        <JFormField label="学生手写签名确认" required>
          <JSignaturePad
            ref="sigPadRef"
            :height="168"
            hint="请学生本人在此手写签名确认兑换礼物"
            @change="(v) => (hasSignature = v)"
          />
        </JFormField>
      </div>
      <template #footer>
        <JButton variant="secondary" @click="redeemOpen = false">取消</JButton>
        <JButton :loading="redeemSubmitting" :disabled="!hasSignature" @click="submitRedeem">
          <Gift class="h-3.5 w-3.5" /> 确认兑换（扣 {{ threshold }} 分）
        </JButton>
      </template>
    </JDialog>

    <!-- 签名大图预览（标准 JDialog） -->
    <JDialog
      v-model:open="previewSignatureOpen"
      title="学生兑换签名凭证"
      subtitle="核对学生手写签名确认记录"
      width="max-w-lg"
    >
      <div v-if="previewSignature" class="py-1">
        <img
          :src="previewSignature"
          alt="学生签名大图"
          class="max-h-72 w-full rounded-xl border border-line-hair bg-[#f8f4ec] dark:bg-[#e8e1d3] object-contain p-3"
        />
      </div>
    </JDialog>
  </div>
</template>
