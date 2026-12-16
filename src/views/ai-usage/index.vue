<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { Coins, Activity, Wrench, CheckCircle2, RefreshCw } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JDatePicker from '@/components/ui/JDatePicker.vue'
import JChart from '@/components/ui/JChart.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JEmpty from '@/components/ui/JEmpty.vue'
import JContextMeter from '@/components/ui/JContextMeter.vue'
import JReceiptPrint from '@/components/ui/JReceiptPrint.vue'
import { getAiUsageSummary, getAiUsageTrend, type AiUsageSummary, type AiUsageDay } from '@/api/ai'
import { today } from '@/utils/date'
import { useThemeStore } from '@/stores/theme'
import { toast } from '@/composables/useToast'
import { getAiToolLabels } from './labels'

const themeStore = useThemeStore()
const toolLabels = getAiToolLabels()
const selectedDay = ref(today())

const { data: summary, isFetching: fetchingSummary, refetch: refetchSummary } = useQuery<AiUsageSummary>({
  queryKey: ['ai', 'usage-summary', selectedDay],
  queryFn: () => getAiUsageSummary(selectedDay.value)
})

const { data: trend, isFetching: fetchingTrend, refetch: refetchTrend } = useQuery<AiUsageDay[]>({
  queryKey: ['ai', 'usage-trend'],
  queryFn: () => getAiUsageTrend(7)
})

const isFetching = computed(() => fetchingSummary.value || fetchingTrend.value)

async function handleRefresh() {
  await Promise.all([refetchSummary(), refetchTrend()])
  toast.success('已刷新')
}

const kpis = computed(() => {
  const s = summary.value
  const proposed = (s?.actions ?? []).reduce((sum, a) => sum + a.proposed, 0)
  const executed = (s?.actions ?? []).reduce((sum, a) => sum + a.executed, 0)
  return [
    { label: '当日问答请求', value: (s?.requests ?? 0).toLocaleString(), unit: '次', icon: Activity, tone: 'text-accent bg-accent-soft' },
    { label: 'Token 消耗', value: (s?.totalTokens ?? 0).toLocaleString(), unit: 'tok', icon: Wrench, tone: 'text-sk-blue bg-sk-blue-face' },
    { label: '平均规划耗时', value: Math.round(s?.avgPlannerMs ?? 0).toLocaleString(), unit: 'ms', icon: Coins, tone: 'text-sk-yellow bg-sk-yellow-face' },
    {
      label: '写动作执行率',
      value: proposed ? `${Math.round((executed / proposed) * 100)}%` : '0%',
      unit: '',
      icon: CheckCircle2,
      tone: 'text-sk-green bg-sk-green-face'
    }
  ]
})

const tokenSegments = computed(() => {
  const s = summary.value
  const cached = s?.cachedTokens ?? 0
  const uncachedPrompt = Math.max(0, (s?.promptTokens ?? 0) - cached)
  return [
    { key: 'prompt', label: '未缓存提示词 Prompt', value: uncachedPrompt, color: '#22D3C5' },
    { key: 'cached', label: '命中缓存 Cached', value: cached, color: '#4C8DFF' },
    { key: 'completion', label: '生成回复 Completion', value: s?.completionTokens ?? 0, color: '#FFB020' }
  ]
})

const receiptLines = computed(() => [
  { label: '统计日期', value: selectedDay.value },
  { label: '当日请求', value: `${(summary.value?.requests ?? 0).toLocaleString()} 次` },
  { label: 'Token 总计', value: `${(summary.value?.totalTokens ?? 0).toLocaleString()} tok` }
])

function formatShortDay(raw: string): string {
  if (!raw) return ''
  const datePart = raw.includes('T') ? raw.split('T')[0] : raw
  return datePart.length >= 10 ? datePart.slice(5, 10) : datePart
}

const trendOption = computed(() => {
  const isDark = themeStore.isDark
  const ink = isDark ? '#e8e0d2' : '#3a342c'
  const ink2 = isDark ? '#a59887' : '#70675b'
  const line = isDark ? 'rgba(232,224,210,0.12)' : 'rgba(58,52,44,0.1)'
  const days = trend.value ?? []

  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: isDark ? '#221f1a' : '#fffdf8',
      borderColor: isDark ? 'rgba(232,224,210,0.22)' : 'rgba(58,52,44,0.2)',
      textStyle: { color: ink, fontSize: 12 }
    },
    grid: { left: 16, right: 16, top: 24, bottom: 20, containLabel: true },
    xAxis: {
      type: 'category',
      data: days.map((d) => formatShortDay(d.date)),
      axisLine: { lineStyle: { color: line } },
      axisLabel: { color: ink2, fontSize: 11 }
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { type: 'dashed', color: line } },
      axisLabel: { color: ink2, fontSize: 11 }
    },
    series: [
      {
        name: '调用次数',
        type: 'bar',
        barMaxWidth: 28,
        data: days.map((d) => d.requests),
        itemStyle: { borderRadius: [8, 8, 2, 2], color: isDark ? '#8aa9d1' : '#55739c' }
      }
    ]
  }
})
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="AI 用量账本" subtitle="统计每日调用量、Token 成本、工具命中分布与写动作两段账">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <div class="w-44">
          <JDatePicker v-model="selectedDay" :max="today()" />
        </div>
      </template>
    </JPageHeader>

    <section class="stagger-2 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <JCard v-for="k in kpis" :key="k.label">
        <div class="flex items-start justify-between">
          <div>
            <div class="text-xs font-bold text-ink-2">{{ k.label }}</div>
            <div class="mt-2 flex items-baseline gap-1">
              <span class="num-tabular font-serif text-2xl font-bold text-ink">{{ k.value }}</span>
              <span class="text-xs text-ink-3">{{ k.unit }}</span>
            </div>
          </div>
          <div class="flex h-9 w-9 items-center justify-center rounded-xl" :class="k.tone">
            <component :is="k.icon" class="h-4.5 w-4.5" />
          </div>
        </div>
      </JCard>
    </section>

    <section class="stagger-2">
      <JContextMeter title="当日模型 Token 构成" :segments="tokenSegments" />
    </section>

    <section class="stagger-3 grid grid-cols-1 gap-5 lg:grid-cols-12">
      <JCard tape class="lg:col-span-7">
        <h2 class="mb-3 font-serif text-base font-bold text-ink">近 7 日 AI 调用趋势</h2>
        <JChart :option="trendOption" height="260px" />
      </JCard>

      <JCard class="lg:col-span-5 space-y-4">
        <div>
          <h2 class="mb-3 font-serif text-base font-bold text-ink">当日账单小票</h2>
          <JReceiptPrint
            title="GLT · AI 用量日结单"
            :lines="receiptLines"
            total-label="均耗"
            :total-value="`${Math.round(summary?.avgPlannerMs ?? 0).toLocaleString()} ms`"
          />
        </div>

        <div>
          <h2 class="mb-2.5 font-serif text-base font-bold text-ink">工具命中排行</h2>
          <div v-if="summary?.tools?.length" class="space-y-2">
            <div
              v-for="t in summary.tools"
              :key="t.name"
              class="flex items-center justify-between rounded-xl border border-line-weak bg-paper/55 px-3.5 py-2 text-xs"
            >
              <span class="font-semibold text-ink">{{ toolLabels[t.name] || t.name }}</span>
              <JBadge tone="accent">{{ t.count }} 次</JBadge>
            </div>
          </div>
          <JEmpty v-else compact title="当日暂无工具调用记录" />
        </div>
      </JCard>
    </section>
  </div>
</template>
