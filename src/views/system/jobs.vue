<script setup lang="ts">
import { ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { Play, RefreshCw, ExternalLink } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDeployPipeline from '@/components/ui/JDeployPipeline.vue'
import JTaskStatusIcon from '@/components/ui/JTaskStatusIcon.vue'
import { getJobReport, triggerRecurringJob, type JobReport, type RecurringJobRow, type JobRunRow } from '@/api/jobs'
import { formatDateTimeShort } from '@/utils/date'
import { toast } from '@/composables/useToast'

const { data: report, isLoading, isFetching, refetch } = useQuery<JobReport>({
  queryKey: ['system', 'jobs'],
  queryFn: () => getJobReport(),
  refetchInterval: 10000
})

async function handleRefresh() {
  await refetch()
  toast.success('已刷新')
}

const triggeringId = ref<string | null>(null)
const pipelineTrigger = ref(0)

async function runNow(row: RecurringJobRow) {
  triggeringId.value = row.id
  pipelineTrigger.value += 1
  try {
    await triggerRecurringJob(row.id)
    toast.success(`已触发任务「${row.name || row.id}」`)
    window.setTimeout(() => refetch(), 1200)
  } finally {
    triggeringId.value = null
  }
}

function mapJobStatus(state: string): 'pending' | 'running' | 'done' | 'failed' {
  const s = (state || '').toLowerCase()
  if (s === 'succeeded' || s === 'success') return 'done'
  if (s === 'failed' || s === 'error') return 'failed'
  if (s === 'processing' || s === 'running') return 'running'
  return 'pending'
}

function mapJobTone(state: string): 'green' | 'red' | 'blue' | 'neutral' {
  const mapped = mapJobStatus(state)
  if (mapped === 'done') return 'green'
  if (mapped === 'failed') return 'red'
  if (mapped === 'running') return 'blue'
  return 'neutral'
}

function mapJobLabel(state: string): string {
  const mapped = mapJobStatus(state)
  if (mapped === 'done') return '执行成功'
  if (mapped === 'failed') return '执行失败'
  if (mapped === 'running') return '执行中'
  return state || '排队中'
}

const recurringCols: TableColumn<RecurringJobRow>[] = [
  { key: 'id', label: '定时任务' },
  { key: 'cron', label: 'Cron 表达式' },
  { key: 'lastState', label: '上次状态', align: 'center', width: '120px' },
  { key: 'lastExecution', label: '上次执行', format: (r) => (r.lastExecution ? formatDateTimeShort(r.lastExecution) : '—') },
  { key: 'nextExecution', label: '下次执行', format: (r) => (r.nextExecution ? formatDateTimeShort(r.nextExecution) : '—') },
  { key: 'actions', label: '操作', align: 'right', width: '120px' }
]

const runCols: TableColumn<JobRunRow>[] = [
  { key: 'jobId', label: '运行 ID', width: '100px' },
  { key: 'name', label: '任务名称' },
  { key: 'state', label: '状态', align: 'center' },
  { key: 'at', label: '时间', format: (r) => (r.at ? formatDateTimeShort(r.at) : '—') }
]
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="定时任务中心" subtitle="监控 Hangfire 周期任务运行状态，支持一键手动触发">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <a href="/hangfire" target="_blank" rel="noreferrer">
          <JButton variant="soft" size="sm">
            打开 Hangfire 控制台
            <ExternalLink class="h-3.5 w-3.5" />
          </JButton>
        </a>
      </template>
    </JPageHeader>

    <section class="stagger-2">
      <JDeployPipeline :active-trigger="pipelineTrigger" />
    </section>

    <section
      v-if="report && (report.enabled === false || report.error)"
      class="stagger-2 rounded-2xl border border-sk-red/25 bg-sk-red-face/55 px-4 py-3 text-xs text-sk-red"
    >
      <div class="font-bold">定时任务调度服务提示</div>
      <div class="mt-0.5 text-ink-2">{{ report.error || 'Hangfire 后台调度未启用，请在 appsettings.json 中确认 Hangfire:Enabled = true。' }}</div>
    </section>

    <section v-if="report?.stats" class="stagger-2 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <JCard>
        <div class="text-xs font-bold text-ink-2">周期任务数</div>
        <div class="num-tabular mt-2 font-serif text-3xl font-bold text-ink">{{ report.recurring?.length ?? 0 }}</div>
      </JCard>
      <JCard>
        <div class="text-xs font-bold text-ink-2">成功执行</div>
        <div class="num-tabular mt-2 font-serif text-3xl font-bold text-sk-green">{{ report.stats.succeeded }}</div>
      </JCard>
      <JCard>
        <div class="text-xs font-bold text-ink-2">调度引擎 / 瞬时执行</div>
        <div class="mt-2 flex items-baseline gap-2">
          <span
            class="num-tabular font-serif text-3xl font-bold"
            :class="((report as any).activeServers ?? 0) > 0 ? 'text-sk-green' : 'text-sk-red'"
          >
            {{ (report as any).activeServers ?? 0 }}
          </span>
          <span class="text-xs font-medium text-ink-2">台在线</span>
        </div>
        <div class="mt-1 text-[11px] text-ink-3">
          瞬时执行中 {{ report.stats.processing }} · 排队 {{ report.stats.enqueued }}（毫秒级任务完成后计入成功）
        </div>
      </JCard>
      <JCard>
        <div class="text-xs font-bold text-ink-2">失败次数</div>
        <div class="num-tabular mt-2 font-serif text-3xl font-bold text-sk-red">{{ report.stats.failed }}</div>
      </JCard>
    </section>

    <div class="stagger-3 space-y-5">
      <div>
        <h2 class="mb-2.5 font-serif text-base font-bold text-ink">周期任务清单</h2>
        <JDataTable :data="report?.recurring ?? []" :columns="recurringCols" :loading="isLoading">
          <template #cell-id="{ row }">
            <div class="min-w-0">
              <div class="font-bold text-ink">{{ row.name || row.id }}</div>
              <div v-if="row.name && row.name !== row.id" class="font-mono text-[11px] text-ink-3">{{ row.id }}</div>
            </div>
          </template>
          <template #cell-cron="{ row }">
            <div class="flex flex-wrap items-center gap-1.5">
              <span v-if="row.cronText" class="text-xs font-medium text-ink-2">{{ row.cronText }}</span>
              <code class="rounded bg-paper-elevated px-1.5 py-0.5 text-[11px] text-accent">{{ row.cron }}</code>
            </div>
          </template>
          <template #cell-lastState="{ row }">
            <div class="inline-flex items-center gap-1.5">
              <JTaskStatusIcon :status="mapJobStatus(row.lastState)" :size="16" />
              <JBadge :tone="mapJobTone(row.lastState)">
                {{ row.lastState === 'never' ? '待触发' : mapJobLabel(row.lastState) }}
              </JBadge>
            </div>
          </template>
          <template #cell-actions="{ row }">
            <JButton size="xs" variant="soft" :loading="triggeringId === row.id" @click="runNow(row)">
              <Play class="h-3 w-3" /> 立即运行
            </JButton>
          </template>
        </JDataTable>
      </div>

      <div>
        <h2 class="mb-2.5 font-serif text-base font-bold text-ink">最近运行记录</h2>
        <JDataTable :data="report?.recent ?? []" :columns="runCols" :loading="isLoading">
          <template #cell-state="{ row }">
            <div class="inline-flex items-center gap-1.5">
              <JTaskStatusIcon :status="mapJobStatus(row.state)" :size="18" />
              <JBadge :tone="mapJobTone(row.state)">
                {{ mapJobLabel(row.state) }}
              </JBadge>
            </div>
          </template>
        </JDataTable>
      </div>
    </div>
  </div>
</template>
