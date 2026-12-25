<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RefreshCw, Send, Clock, Trash2, Edit3, CheckCircle2, Sparkles } from 'lucide-vue-next'
import JDrawer from '@/components/ui/JDrawer.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JFormField from '@/components/ui/JFormField.vue'
import {
  broadcastAppUpdate,
  cancelAppUpdatePlan,
  getAppUpdateStatus,
  saveAppUpdatePlan,
  type AppUpdateBroadcastResult,
  type AppUpdateStatus
} from '@/api/message'
import { formatDateTimeShort } from '@/utils/date'
import { confirmAction, toast } from '@/composables/useToast'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
}>()

const loading = ref(false)
const savingPlan = ref(false)
const sending = ref(false)
const cancelling = ref(false)
const status = ref<AppUpdateStatus | null>(null)
const lastResult = ref<AppUpdateBroadcastResult | null>(null)

const form = reactive({
  releaseKey: '',
  content: '',
  tip: ''
})

const nowPreview = computed(() => {
  const d = new Date()
  const p = (n: number) => (n < 10 ? `0${n}` : `${n}`)
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
})

const busy = computed(() => savingPlan.value || sending.value || cancelling.value)

async function loadStatus() {
  loading.value = true
  try {
    status.value = await getAppUpdateStatus()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : '读取更新推送状态失败')
  } finally {
    loading.value = false
  }
}

watch(
  () => props.open,
  (val) => {
    if (val) {
      lastResult.value = null
      loadStatus()
    }
  }
)

function loadPendingToForm() {
  const plan = status.value?.pendingRelease
  if (!plan) return
  form.releaseKey = plan.releaseKey
  form.content = plan.content
  form.tip = plan.tip === '点击进入体验最新功能' ? '' : plan.tip
  toast.info('已载入当前待发计划')
}

async function handleSavePlan() {
  const releaseKey = form.releaseKey.trim()
  const content = form.content.trim()
  const tip = form.tip.trim()
  if (!releaseKey) {
    toast.warning('请填写目标版本号（与微信后台发版版本号一致，如 1.0.8）')
    return
  }
  if (!content) {
    toast.warning('请填写更新内容（最多 20 字）')
    return
  }
  savingPlan.value = true
  try {
    await saveAppUpdatePlan({ releaseKey, content, tip: tip || undefined })
    toast.success('已保存待发计划，新版上线后任意首位用户打开将自动全员推送')
    await loadStatus()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : '保存待发计划失败')
  } finally {
    savingPlan.value = false
  }
}

async function handleCancelPlan() {
  const ok = await confirmAction({
    title: '取消待发自动推送计划',
    message: '取消后，新版上线时将不会自动推送本条更新通知。确定取消吗？',
    confirmText: '确认取消'
  })
  if (!ok) return
  cancelling.value = true
  try {
    await cancelAppUpdatePlan()
    toast.success('已取消待发计划')
    await loadStatus()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : '取消失败')
  } finally {
    cancelling.value = false
  }
}

async function handleSendNow(usePending = false) {
  const plan = usePending ? status.value?.pendingRelease : null
  const releaseKey = (plan ? plan.releaseKey : form.releaseKey).trim()
  const content = (plan ? plan.content : form.content).trim()
  const tip = (plan ? plan.tip : form.tip).trim()
  if (!content) {
    toast.warning('请先填写更新内容')
    return
  }
  const cnt = status.value?.subscriberCount ?? 0
  const ok = await confirmAction({
    title: '确认立即全员推送？',
    message: `将向全平台约 ${cnt} 位已订阅用户推送：「${content}」${releaseKey ? `（版本 ${releaseKey}）` : ''}。请确认小程序正式版已发布上线！`,
    confirmText: '立即全员发送'
  })
  if (!ok) return
  sending.value = true
  lastResult.value = null
  try {
    const res = await broadcastAppUpdate({
      releaseKey: releaseKey || undefined,
      content,
      tip: tip || undefined,
      autoTrigger: false
    })
    lastResult.value = res
    toast.success(res.alreadySent ? '该版本已推送过，已自动去重跳过' : (res.message || '推送完成'))
    await loadStatus()
  } catch (err: unknown) {
    toast.error(err instanceof Error ? err.message : '发送失败')
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <JDrawer
    :open="open"
    title="小程序版本更新推送"
    subtitle="支持「上线后自动触发」与「发布完一键秒发」双模式（跨机构按 OpenId 自动去重）"
    size="lg"
    @update:open="(v) => emit('update:open', v)"
  >
    <div class="space-y-5">
      <!-- 概览栏 -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper/60 p-4">
        <div class="flex items-center gap-4">
          <div>
            <div class="text-[11px] font-semibold text-ink-3">全平台可触达订阅人数</div>
            <div class="mt-0.5 flex items-baseline gap-1.5">
              <span class="num-tabular text-2xl font-black text-ink">{{ status?.subscriberCount ?? 0 }}</span>
              <span class="text-xs text-ink-3">人（按 OpenId 去重）</span>
            </div>
          </div>
        </div>
        <JButton variant="secondary" size="sm" :disabled="loading" @click="loadStatus">
          <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': loading }" />
          刷新状态
        </JButton>
      </div>

      <!-- 当前生效的待发自动推送计划 -->
      <div
        v-if="status?.pendingRelease"
        class="rounded-2xl border border-accent/35 bg-accent/5 p-4 space-y-2.5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Clock class="h-4 w-4 text-accent" />
            <span class="text-sm font-bold text-ink">待发自动推送计划</span>
            <JBadge tone="blue">v{{ status.pendingRelease.releaseKey.replace(/^v/i, '') }}</JBadge>
          </div>
          <div class="flex items-center gap-1.5">
            <JButton variant="ghost" size="xs" :disabled="busy" @click="loadPendingToForm">
              <Edit3 class="h-3.5 w-3.5" />
              载入修改
            </JButton>
            <JButton variant="ghost" size="xs" :disabled="busy" @click="handleSendNow(true)">
              <Send class="h-3.5 w-3.5" />
              立即发送
            </JButton>
            <JButton variant="ghost" size="xs" class="text-danger" :disabled="busy" @click="handleCancelPlan">
              <Trash2 class="h-3.5 w-3.5" />
              取消
            </JButton>
          </div>
        </div>
        <div class="text-[13px] font-semibold text-ink">{{ status.pendingRelease.content }}</div>
        <div class="text-xs text-ink-3">
          温馨提示：{{ status.pendingRelease.tip }} · 新版在微信正式发布后，全平台任意首位打开新版的已登录用户将自动触发一次推送
        </div>
      </div>

      <!-- 表单与实时预览 -->
      <div class="grid gap-4 lg:grid-cols-5">
        <div class="space-y-3.5 lg:col-span-3">
          <JFormField label="目标版本号" hint="建议与微信公众平台发版版本号一致（如 1.0.8），用于自动匹配与永久防重">
            <JInput v-model="form.releaseKey" maxlength="40" placeholder="例如：1.0.8" />
          </JFormField>

          <JFormField :label="`更新内容（${form.content.length}/20）`" required hint="对应微信服务通知「更新内容」，最多 20 字">
            <JInput v-model="form.content" maxlength="20" placeholder="例如：首页新增飘雪互动与可爱雪人" />
          </JFormField>

          <JFormField :label="`温馨提示（${form.tip.length}/20）`" hint="留空默认「点击进入体验最新功能」">
            <JInput v-model="form.tip" maxlength="20" placeholder="例如：打开小程序立即体验" />
          </JFormField>
        </div>

        <!-- 微信服务通知实时预览 -->
        <div class="lg:col-span-2">
          <div class="mb-2 text-xs font-bold text-ink-2">服务通知预览</div>
          <div class="rounded-2xl border border-line bg-card p-4 shadow-sm space-y-2">
            <div class="flex items-center justify-between border-b border-dashed border-line pb-2 text-xs">
              <span class="font-bold text-ink">G课代表</span>
              <span class="text-ink-3">服务通知</span>
            </div>
            <div class="text-[14px] font-extrabold text-ink">功能更新通知</div>
            <div class="space-y-1 text-xs leading-relaxed">
              <div class="flex gap-2">
                <span class="w-14 shrink-0 text-ink-3">更新内容</span>
                <span class="font-semibold text-ink break-all">{{ form.content || '填写后实时预览' }}</span>
              </div>
              <div class="flex gap-2">
                <span class="w-14 shrink-0 text-ink-3">更新时间</span>
                <span class="num-tabular font-semibold text-ink">{{ nowPreview }}</span>
              </div>
              <div class="flex gap-2">
                <span class="w-14 shrink-0 text-ink-3">温馨提示</span>
                <span class="font-semibold text-ink break-all">{{ form.tip || '点击进入体验最新功能' }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 本次发送结果 -->
      <div v-if="lastResult" class="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4">
        <div class="flex items-center gap-2 text-sm font-bold text-ink">
          <CheckCircle2 class="h-4 w-4 text-emerald-600" />
          {{ lastResult.alreadySent ? '已跳过重复发送' : '推送已完成' }}
        </div>
        <div class="mt-1 text-xs text-ink-2">{{ lastResult.message }}</div>
      </div>

      <!-- 最近一次已发送记录 -->
      <div v-if="status?.lastSentAt" class="rounded-2xl border border-line bg-paper/45 p-3.5 text-xs text-ink-2 space-y-1">
        <div class="flex items-center gap-2 font-semibold text-ink">
          <Sparkles class="h-3.5 w-3.5 text-accent" />
          上次推送 · {{ formatDateTimeShort(status.lastSentAt) }}
          <JBadge :tone="status.lastAutoTrigger ? 'blue' : 'neutral'">
            {{ status.lastAutoTrigger ? '上线自动触发' : '手动发送' }}
          </JBadge>
          <span v-if="status.lastReleaseKey" class="text-ink-3">({{ status.lastReleaseKey }})</span>
        </div>
        <div>
          「{{ status.lastContent || '—' }}」 · 目标 {{ status.lastTargetCount }} 人 / 成功 {{ status.lastSentCount }} 人 / 未授权或失败 {{ status.lastFailedCount }} 人
        </div>
      </div>

      <!-- 平台说明 -->
      <div class="rounded-xl bg-paper/60 px-3.5 py-2.5 text-[11.5px] leading-relaxed text-ink-3">
        提示：因微信不对自主开发小程序开放「代码审核通过」服务器回调，这里提供双保险：① 提审前点「保存为待发计划」，新版正式发布后任意首位用户打开小程序即会自动推送一次；② 在微信后台点完「提交发布」后直接点「立即全员发送」，1 秒必达。
      </div>
    </div>

    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-end gap-2">
        <JButton variant="secondary" :disabled="busy" @click="emit('update:open', false)">关闭</JButton>
        <JButton variant="secondary" :disabled="busy" @click="handleSavePlan">
          <Clock class="h-4 w-4" />
          {{ savingPlan ? '保存中…' : '保存为待发计划' }}
        </JButton>
        <JButton :disabled="busy" @click="handleSendNow(false)">
          <Send class="h-4 w-4" />
          {{ sending ? '推送中…' : '立即全员发送' }}
        </JButton>
      </div>
    </template>
  </JDrawer>
</template>
