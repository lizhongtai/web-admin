<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { Search, Eye, RotateCcw, RefreshCw } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JInput from '@/components/ui/JInput.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import { getOperationLogs } from '@/api/system'
import { formatDateTimeShort } from '@/utils/date'
import { LOG_RESULT_OPTIONS } from '@/utils/selectOptions'
import { toast } from '@/composables/useToast'
import type { OperationLogItem } from '@/types/api'

const page = ref(1)
const pageSize = ref(15)
const keyword = ref('')
const resultFilter = ref<string | number | undefined>(undefined)

const hasFilters = computed(() => Boolean(keyword.value.trim() || resultFilter.value !== undefined))
function resetFilters() {
  keyword.value = ''
  resultFilter.value = undefined
  page.value = 1
}

const { data: listRes, isLoading, isFetching, refetch } = useQuery({
  queryKey: ['system', 'logs', page, pageSize, keyword, resultFilter],
  queryFn: () =>
    getOperationLogs({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value.trim() || undefined,
      result: resultFilter.value === undefined ? undefined : resultFilter.value === 'true'
    })
})

async function handleRefresh() {
  await refetch()
  toast.success('已刷新')
}

const detailOpen = ref(false)
const detailItem = ref<OperationLogItem | null>(null)
function openDetail(row: OperationLogItem) {
  detailItem.value = row
  detailOpen.value = true
}

function prettyJson(raw?: string) {
  if (!raw) return ''
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

const MODULE_CN: Record<string, string> = {
  auth: '认证登录',
  student: '学生管理',
  teacher: '教师管理',
  parent: '家长管理',
  course: '课程管理',
  schedule: '排课管理',
  attendance: '考勤管理',
  homework: '作业管理',
  study: '学习记录',
  feedback: '课后反馈',
  leave: '请假审批',
  notice: '公告通知',
  message: '家校消息',
  report: '学情报告',
  system: '系统管理',
  user: '账号管理',
  role: '角色权限',
  file: '文件管理',
  ai: 'AI 助手',
  job: '定时任务'
}

const ACTION_CN: Record<string, string> = {
  login: '登录',
  logout: '退出登录',
  create: '新增',
  update: '编辑',
  delete: '删除',
  assign: '分配',
  batchcreate: '批量创建',
  batchupdate: '批量更新',
  batchdelete: '批量删除',
  start: '开始上课',
  complete: '结束结课',
  cancel: '取消',
  reschedule: '调课',
  checkin: '签到',
  sign: '签字确认',
  submit: '提交',
  review: '批改点评',
  approve: '审批通过',
  reject: '审批驳回',
  publish: '发布',
  revoke: '撤回',
  bind: '绑定',
  unbind: '解绑',
  bindstudent: '绑定学员',
  unbindstudent: '解绑学员',
  assignroles: '分配角色',
  assignmenus: '分配菜单权限',
  resetpassword: '重置密码',
  changepassword: '修改密码',
  updateprofile: '更新个人资料',
  trigger: '手动触发',
  export: '导出',
  import: '导入',
  upload: '上传',
  generate: '生成',
  recharge: '充值课时',
  deduct: '扣减课时',
  send: '发送'
}

const METHOD_CN: Record<string, string> = {
  POST: '提交',
  PUT: '更新',
  PATCH: '修改',
  DELETE: '删除',
  GET: '查询'
}

function cnModule(raw?: string): string {
  if (!raw) return '系统'
  if (/[\u4e00-\u9fa5]/.test(raw)) return raw
  return MODULE_CN[raw.trim().toLowerCase()] || raw
}

function cnAction(raw?: string): string {
  if (!raw) return '操作'
  if (/[\u4e00-\u9fa5]/.test(raw)) return raw
  return ACTION_CN[raw.trim().toLowerCase()] || raw
}

function cnMethod(raw?: string): string {
  if (!raw) return ''
  return METHOD_CN[raw.trim().toUpperCase()] || raw
}

const columns: TableColumn<OperationLogItem>[] = [
  { key: 'userName', label: '操作人', format: (r) => r.userName || `#${r.userId}` },
  { key: 'module', label: '模块', format: (r) => cnModule(r.module) },
  { key: 'action', label: '动作', format: (r) => cnAction(r.action) },
  { key: 'requestPath', label: '请求路径' },
  { key: 'result', label: '结果', align: 'center' },
  { key: 'createdTime', label: '时间', format: (r) => formatDateTimeShort(r.createdTime) },
  { key: 'actions', label: '详情', align: 'right', width: '80px' }
]
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="操作审计日志" subtitle="全量记录关键教务写操作与变更前后数据快照">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
      </template>
    </JPageHeader>

    <div class="stagger-2">
      <JDataTable
        :data="listRes?.items ?? []"
        :columns="columns"
        :loading="isLoading"
        :total="listRes?.total ?? 0"
        v-model:page="page"
        v-model:page-size="pageSize"
        :page-size-options="[15, 30, 50]"
      >
        <template #toolbar>
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="w-64">
              <JInput v-model="keyword" placeholder="搜索模块 / 动作 / 路径" clearable @enter="page = 1">
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <div class="w-36">
              <JSelect
                v-model="resultFilter"
                clearable
                placeholder="全部结果"
                :options="LOG_RESULT_OPTIONS"
                @change="page = 1"
              />
            </div>
            <JButton v-if="hasFilters" variant="ghost" size="xs" @click="resetFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
        </template>

        <template #cell-userName="{ row }">
          <div class="flex items-center gap-2">
            <JAvatarCard
              :name="row.userName || `#${row.userId}`"
              size="sm"
              tone="neutral"
              fallback="系"
              :subtitle="`操作人 ID：#${row.userId}`"
              :badge="row.result === false ? '失败' : '成功'"
              :badge-tone="row.result === false ? 'red' : 'green'"
              :meta="[
                { label: '业务模块', value: row.module },
                { label: '操作动作', value: row.action },
                { label: '客户端 IP', value: row.requestIp || (row as any).ipAddress }
              ]"
              :footer-title="formatDateTimeShort(row.createdTime)"
            />
            <span class="text-[13px] font-medium text-ink">{{ row.userName || `#${row.userId}` }}</span>
          </div>
        </template>
        <template #cell-result="{ row }">
          <JBadge :tone="row.result === false ? 'red' : 'green'" dot>
            {{ row.result === false ? '失败' : '成功' }}
          </JBadge>
        </template>
        <template #cell-actions="{ row }">
          <JButton variant="ghost" size="xs" title="查看日志详情" @click.stop="openDetail(row)">
            <Eye class="h-3.5 w-3.5" />
          </JButton>
        </template>
      </JDataTable>
    </div>

    <JDrawer
      v-model:open="detailOpen"
      :title="detailItem ? `${cnModule(detailItem.module)} · ${cnAction(detailItem.action)}` : '日志详情'"
      :subtitle="detailItem ? `${cnMethod(detailItem.requestMethod)} ${detailItem.requestPath || ''}` : ''"
    >
      <div v-if="detailItem" class="space-y-5 text-xs">
        <div class="rounded-[20px] border border-line-hair bg-gradient-to-br from-[#faf3e8] via-[#f6efe6] to-[#efe7dc] p-4 space-y-1.5 dark:from-[#2b231c] dark:via-[#221f1b] dark:to-[#1c1a17]">
          <div><span class="text-ink-3">操作人：</span><b class="text-ink">{{ detailItem.userName || detailItem.userId }}</b></div>
          <div><span class="text-ink-3">来源 IP：</span><span class="num-tabular">{{ detailItem.requestIp || '—' }}</span></div>
          <div><span class="text-ink-3">时间：</span><span class="num-tabular">{{ formatDateTimeShort(detailItem.createdTime) }}</span></div>
          <div v-if="detailItem.errorMessage" class="text-sk-red">错误：{{ detailItem.errorMessage }}</div>
        </div>
        <div class="space-y-4">
          <div>
            <div class="mb-1.5 flex items-center justify-between">
              <span class="font-bold text-ink-2">请求参数 JSON</span>
              <span class="text-[11px] text-ink-3">{{ detailItem.oldValue ? '已脱敏记录' : '无请求体' }}</span>
            </div>
            <pre class="max-h-60 overflow-auto rounded-xl border border-line-weak bg-paper/75 p-3 font-mono text-[11px] leading-relaxed text-ink whitespace-pre-wrap break-all">{{ prettyJson(detailItem.oldValue) || '（本次请求无入参或为历史空记录）' }}</pre>
          </div>
          <div>
            <div class="mb-1.5 flex items-center justify-between">
              <span class="font-bold text-ink-2">返回结果 JSON</span>
              <span class="text-[11px] text-ink-3">{{ detailItem.newValue ? '已记录' : '无返回体' }}</span>
            </div>
            <pre class="max-h-60 overflow-auto rounded-xl border border-line-weak bg-paper/75 p-3 font-mono text-[11px] leading-relaxed text-ink whitespace-pre-wrap break-all">{{ prettyJson(detailItem.newValue) || '（无返回数据快照）' }}</pre>
          </div>
        </div>
      </div>
    </JDrawer>
  </div>
</template>
