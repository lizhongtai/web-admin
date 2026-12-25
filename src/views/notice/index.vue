<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Plus, Pin, Trash2, Eye, Check, Search, RotateCcw, RefreshCw, Sparkles, Megaphone, FileText, SlidersHorizontal } from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JButton from '@/components/ui/JButton.vue'
import JInput from '@/components/ui/JInput.vue'
import JSelect from '@/components/ui/JSelect.vue'
import JTabs from '@/components/ui/JTabs.vue'
import JRichEditor from '@/components/ui/JRichEditor.vue'
import JSwitch from '@/components/ui/JSwitch.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JAvatarCard from '@/components/ui/JAvatarCard.vue'
import JDataTable, { type TableColumn } from '@/components/ui/JDataTable.vue'
import JDrawer from '@/components/ui/JDrawer.vue'
import JFormField from '@/components/ui/JFormField.vue'
import JFoldNote from '@/components/ui/JFoldNote.vue'
import JSendPlaneButton from '@/components/ui/JSendPlaneButton.vue'
import JHeartBurst from '@/components/ui/JHeartBurst.vue'
import {
  getManageNotices,
  getMyNotices,
  getNoticeAudienceOptions,
  publishNotice,
  revokeNotice,
  setNoticeTop
} from '@/api/notice'
import { useUserStore } from '@/stores/user'
import AppUpdatePushDrawer from './AppUpdatePushDrawer.vue'
import { formatDateTimeShort } from '@/utils/date'
import { sanitizeRichHtml } from '@/utils/sanitize'
import { NOTICE_ROLE_OPTIONS } from '@/utils/selectOptions'
import { scheduleFuseUndo, toast } from '@/composables/useToast'
import type { NoticeItem } from '@/types/api'

const queryClient = useQueryClient()
const userStore = useUserStore()
const appUpdateOpen = ref(false)
const page = ref(1)
const pageSize = ref(10)
const keyword = ref('')
const targetRole = ref<string | number | undefined>(undefined)
const mineOnly = ref(false)
const noticeScope = ref<'manage' | 'my'>('manage')

const hasFilters = computed(() =>
  Boolean(keyword.value.trim() || targetRole.value !== undefined || (noticeScope.value === 'manage' && mineOnly.value))
)
function resetFilters() {
  keyword.value = ''
  targetRole.value = undefined
  mineOnly.value = false
  page.value = 1
}

const { data: listRes, isLoading, isFetching, refetch } = useQuery({
  queryKey: ['notices', noticeScope, page, pageSize, keyword, targetRole, mineOnly],
  queryFn: () =>
    noticeScope.value === 'my'
      ? getMyNotices({
          page: page.value,
          pageSize: pageSize.value,
          keyword: keyword.value.trim() || undefined,
          targetRole: targetRole.value ? String(targetRole.value) : undefined
        })
      : getManageNotices({
          page: page.value,
          pageSize: pageSize.value,
          keyword: keyword.value.trim() || undefined,
          targetRole: targetRole.value ? String(targetRole.value) : undefined,
          mineOnly: mineOnly.value || undefined
        })
})

async function handleRefresh() {
  await refetch()
  toast.success('已刷新')
}

const { data: audienceOpts } = useQuery({
  queryKey: ['notices', 'audience'],
  queryFn: () => getNoticeAudienceOptions(),
  staleTime: 10 * 60_000
})

const publishOpen = ref(false)
const publishing = ref(false)
let closePublishTimer: number | null = null
const form = reactive({
  title: '',
  content: '',
  targetRoles: [] as string[],
  isTop: false
})

const selectedAudienceNames = computed(() => {
  const opts = audienceOpts.value ?? []
  const names = form.targetRoles
    .map((code) => opts.find((o) => o.roleCode === code)?.roleName || code)
    .filter(Boolean)
  return names.length ? names.join(' · ') : '待选择接收角色'
})

watch(audienceOpts, (opts) => {
  if (publishOpen.value && !form.targetRoles.length && opts?.length) {
    form.targetRoles = opts.filter((a) => a.allowed && a.defaultSelected).map((a) => a.roleCode)
  }
})

onBeforeUnmount(() => {
  if (closePublishTimer) window.clearTimeout(closePublishTimer)
})

function openPublish() {
  if (closePublishTimer) {
    window.clearTimeout(closePublishTimer)
    closePublishTimer = null
  }
  publishing.value = false
  form.title = ''
  form.content = ''
  form.isTop = false
  form.targetRoles = (audienceOpts.value ?? []).filter((a) => a.allowed && a.defaultSelected).map((a) => a.roleCode)
  publishOpen.value = true
}

function toggleRole(code: string) {
  const idx = form.targetRoles.indexOf(code)
  if (idx === -1) form.targetRoles.push(code)
  else form.targetRoles.splice(idx, 1)
}

async function submitPublish() {
  if (publishing.value) return
  const plainText = form.content.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim()
  if (!form.title.trim() || !plainText) {
    toast.warning('请填写通知标题与正文内容')
    return
  }
  if (!form.targetRoles.length) {
    toast.warning('请至少选择一个接收角色')
    return
  }
  publishing.value = true
  try {
    await publishNotice({
      title: form.title.trim(),
      content: form.content,
      targetRoles: form.targetRoles,
      isTop: form.isTop
    })
    toast.success('通知已发布')
    queryClient.invalidateQueries({ queryKey: ['notices'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    closePublishTimer = window.setTimeout(() => {
      publishOpen.value = false
      publishing.value = false
      closePublishTimer = null
    }, 850)
  } catch (err) {
    publishing.value = false
    throw err
  }
}

async function toggleTop(row: NoticeItem) {
  if (row.isTop) {
    scheduleFuseUndo(`正在取消置顶「${row.title}」`, async () => {
      await setNoticeTop(row.id, false)
      toast.success('已取消置顶')
      queryClient.invalidateQueries({ queryKey: ['notices'] })
    })
    return
  }
  await setNoticeTop(row.id, true)
  toast.success('已置顶公告')
  queryClient.invalidateQueries({ queryKey: ['notices'] })
}

function handleRevoke(row: NoticeItem) {
  scheduleFuseUndo(`正在撤回通知「${row.title}」`, async () => {
    await revokeNotice(row.id)
    toast.success('通知已撤回')
    queryClient.invalidateQueries({ queryKey: ['notices'] })
  })
}

const previewOpen = ref(false)
const previewItem = ref<NoticeItem | null>(null)
const readProgress = ref(0)
const previewLiked = ref(false)
function openPreview(row: NoticeItem) {
  previewItem.value = row
  readProgress.value = 0
  previewLiked.value = false
  previewOpen.value = true
}

function getNoticeFoldLines(row: NoticeItem | null): string[] {
  if (!row) return []
  return [
    row.title,
    `接收范围：${row.targetRoleText || '全体'} · 触达 ${row.receiverCount ?? 0} 人`,
    `发布人：${row.publisherName || '教务处'} · ${formatDateTimeShort(row.publishTime || row.createdTime)}`
  ]
}

function onPreviewScroll(e: Event) {
  const el = e.target as HTMLElement
  if (!el) return
  const max = el.scrollHeight - el.clientHeight
  readProgress.value = max <= 0 ? 100 : Math.min(100, Math.round((el.scrollTop / max) * 100))
}

const columns: TableColumn<NoticeItem>[] = [
  { key: 'title', label: '公告标题' },
  { key: 'targetRoleText', label: '可见范围' },
  { key: 'publisherName', label: '发布人' },
  { key: 'receiverCount', label: '触达人数', align: 'center' },
  { key: 'publishTime', label: '发布时间', format: (r) => formatDateTimeShort(r.publishTime || r.createdTime) },
  { key: 'actions', label: '操作', align: 'right', width: '160px' }
]

function sanitizeNoticeHtml(raw?: string | null): string {
  return sanitizeRichHtml(raw) || '暂无正文'
}
</script>

<template>
  <div class="space-y-5">
    <JPageHeader title="公告栏管理" subtitle="向老师、学生或家长发布教务公告，支持置顶与即时撤回">
      <template #actions>
        <JButton variant="secondary" :disabled="isFetching" @click="handleRefresh">
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': isFetching }" />
          刷新
        </JButton>
        <JTabs
          v-model="noticeScope"
          :items="[
            { value: 'manage', label: '公告管理' },
            { value: 'my', label: '我收到的' }
          ]"
          @update:model-value="page = 1"
        />
        <JButton v-if="userStore.isAdmin" variant="secondary" @click="appUpdateOpen = true">
          <Sparkles class="h-4 w-4" />
          更新推送
        </JButton>
        <JButton @click="openPublish">
          <Plus class="h-4 w-4" />
          发布通知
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
      >
        <template #toolbar>
          <div class="flex flex-wrap items-center gap-2.5">
            <div class="w-64">
              <JInput v-model="keyword" placeholder="搜索公告标题" clearable @enter="page = 1">
                <template #prefix><Search class="h-3.5 w-3.5" /></template>
              </JInput>
            </div>
            <div class="w-40">
              <JSelect
                v-model="targetRole"
                clearable
                placeholder="全部角色"
                :options="NOTICE_ROLE_OPTIONS"
                @change="page = 1"
              />
            </div>
            <JSwitch v-if="noticeScope === 'manage'" v-model="mineOnly" label="只看我发布的" @change="page = 1" />
            <JButton v-if="hasFilters" variant="ghost" size="xs" @click="resetFilters">
              <RotateCcw class="h-3.5 w-3.5" />
              重置筛选
            </JButton>
          </div>
        </template>
        <template #cell-title="{ row }">
          <div class="flex items-center gap-2">
            <JBadge v-if="row.isTop" tone="red">置顶</JBadge>
            <span class="max-w-[260px] truncate font-bold text-ink" :title="row.title">{{ row.title }}</span>
          </div>
        </template>
        <template #cell-publisherName="{ row }">
          <div class="flex items-center gap-2">
            <JAvatarCard
              :name="row.publisherName || '教务处'"
              size="sm"
              tone="warm"
              fallback="教"
              subtitle="公告发布人"
              :badge="row.isTop ? '置顶公告' : '公告'"
              :badge-tone="row.isTop ? 'red' : 'accent'"
              :meta="[
                { label: '公告标题', value: row.title },
                { label: '可见范围', value: row.targetRoleText || '全员' },
                { label: '触达人数', value: `${row.receiverCount ?? 0} 人` }
              ]"
              :footer-title="`发布于 ${formatDateTimeShort(row.publishTime || row.createdTime)}`"
            />
            <span class="text-[13px] font-medium text-ink-2">{{ row.publisherName || '教务处' }}</span>
          </div>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex justify-end gap-1">
            <JButton variant="ghost" size="xs" title="预览公告" @click.stop="openPreview(row)">
              <Eye class="h-3.5 w-3.5" />
            </JButton>
            <JButton
              variant="ghost"
              size="xs"
              :title="row.isTop ? '取消置顶' : '置顶公告'"
              :class="row.isTop ? 'text-accent' : ''"
              @click.stop="toggleTop(row)"
            >
              <Pin class="h-3.5 w-3.5" />
            </JButton>
            <JButton
              v-if="row.canDelete"
              variant="ghost"
              size="xs"
              title="撤回公告"
              class="text-sk-red"
              @click.stop="handleRevoke(row)"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </JButton>
          </div>
        </template>
      </JDataTable>
    </div>

    <!-- 发布抽屉（高级静奢画室风） -->
    <JDrawer
      v-model:open="publishOpen"
      title="起草教务公告"
      subtitle="支持富文本排版，发布后实时推送至选定角色信箱与小程序端"
      width="max-w-2xl"
    >
      <div class="space-y-5">
        <!-- 顶部：深墨香槟金实时预览公告名片卡 -->
        <div
          class="relative overflow-hidden rounded-[22px] border border-[#c9a96e]/35 bg-gradient-to-br from-[#1f1c18] via-[#27221c] to-[#171512] p-5 text-[#f5efe4] shadow-[0_18px_38px_-18px_rgba(20,16,12,0.55)]"
        >
          <div
            class="pointer-events-none absolute -top-12 -right-8 h-36 w-36 rounded-full opacity-50 blur-2xl"
            style="background: radial-gradient(circle, rgba(223, 195, 141, 0.4), transparent 70%)"
          />
          <div class="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#dfc38d]/55 to-transparent" />

          <div class="relative z-10 flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <div
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#dfc38d]/45 bg-[#2a241d] text-[#e6cca0]"
              >
                <Megaphone class="h-5 w-5" />
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] text-[#cbb794]/80 uppercase">
                  <Sparkles class="h-3 w-3 text-[#dfc38d]" />
                  <span>NOTICE DRAFT</span>
                </div>
                <div class="mt-0.5 truncate font-serif text-base font-bold text-[#fbf7f0]">
                  {{ form.title.trim() || '未命名教务公告标题预览' }}
                </div>
                <div class="mt-1 truncate text-[11px] text-[#b8ab96]">
                  触达范围：{{ selectedAudienceNames }}
                </div>
              </div>
            </div>

            <span
              class="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              :class="
                form.isTop
                  ? 'border-amber-400/35 bg-amber-400/15 text-amber-300'
                  : 'border-white/15 bg-white/10 text-white/75'
              "
            >
              <Pin v-if="form.isTop" class="h-3 w-3" />
              {{ form.isTop ? '置顶公告' : '普通公告' }}
            </span>
          </div>
        </div>

        <!-- 分组卡片 1：主题与触达范围 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center gap-2 border-b border-line-hair pb-3">
            <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Megaphone class="h-3.5 w-3.5" />
            </span>
            <div>
              <h4 class="text-sm font-bold text-ink">主题与触达范围</h4>
              <p class="text-[11px] text-ink-3">填写公告标题并勾选可见角色，实时同步推送</p>
            </div>
          </div>

          <div class="space-y-4">
            <JFormField label="公告标题" required>
              <JInput v-model="form.title" placeholder="请输入简洁明了的公告标题" />
            </JFormField>

            <JFormField label="可见范围" required :hint="`已选 ${form.targetRoles.length} 类角色`">
              <div class="flex flex-wrap gap-2.5">
                <button
                  v-for="opt in (audienceOpts ?? []).filter((a) => a.allowed)"
                  :key="opt.roleCode"
                  type="button"
                  class="group inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-all duration-200 active:scale-95"
                  :class="
                    form.targetRoles.includes(opt.roleCode)
                      ? 'border-accent bg-accent text-accent-fg shadow-[0_6px_16px_-6px_rgba(199,69,42,0.45)]'
                      : 'border-line-weak bg-card/85 text-ink-2 hover:border-line hover:bg-card'
                  "
                  @click="toggleRole(opt.roleCode)"
                >
                  <span
                    class="flex h-4 w-4 items-center justify-center rounded-full transition-colors"
                    :class="form.targetRoles.includes(opt.roleCode) ? 'bg-white/25 text-white' : 'bg-line-weak/70 text-transparent'"
                  >
                    <Check class="h-2.5 w-2.5" />
                  </span>
                  <span>{{ opt.roleName }}</span>
                </button>
              </div>
            </JFormField>
          </div>
        </div>

        <!-- 分组卡片 2：公告正文 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center gap-2 border-b border-line-hair pb-3">
            <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <FileText class="h-3.5 w-3.5" />
            </span>
            <div>
              <h4 class="text-sm font-bold text-ink">公告正文</h4>
              <p class="text-[11px] text-ink-3">支持标题、列表、标色、引用等富文本排版</p>
            </div>
          </div>

          <JRichEditor v-model="form.content" mode="full" :min-height="260" :quick-chips="[]" placeholder="输入教务公告正文，支持标题、列表、对齐、重点标色、引用与链接…" />
        </div>

        <!-- 分组卡片 3：发布选项 -->
        <div class="rounded-[22px] border border-line-weak bg-paper/65 p-5">
          <div class="mb-4 flex items-center gap-2 border-b border-line-hair pb-3">
            <span class="flex h-7 w-7 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <SlidersHorizontal class="h-3.5 w-3.5" />
            </span>
            <div>
              <h4 class="text-sm font-bold text-ink">置顶与展示选项</h4>
              <p class="text-[11px] text-ink-3">控制重要教务通知是否在公告栏顶部高亮固定</p>
            </div>
          </div>

          <div class="flex items-center justify-between gap-3 rounded-2xl border border-line-weak bg-card/85 px-4 py-2.5">
            <div class="min-w-0">
              <div class="text-xs font-bold text-ink">置顶此公告</div>
              <div class="mt-0.5 text-[11px] text-ink-3">置顶后将长期固定在公告栏与小程序通知顶部</div>
            </div>
            <JSwitch v-model="form.isTop" />
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex w-full items-center justify-between gap-3">
          <span class="hidden text-[11.5px] text-ink-3 sm:inline">
            发布后将立即送达选定角色的通知中心
          </span>
          <div class="ml-auto flex items-center gap-2">
            <JButton variant="secondary" @click="publishOpen = false">取消</JButton>
            <JSendPlaneButton label="立即发布" sent-label="已发布 ✓" :loading="publishing" @click="submitPublish" />
          </div>
        </div>
      </template>
    </JDrawer>

    <!-- 详情预览抽屉 -->
    <JDrawer
      v-model:open="previewOpen"
      :title="previewItem?.title || '公告详情'"
      :subtitle="previewItem ? `${previewItem.publisherName} · ${formatDateTimeShort(previewItem.publishTime)}` : ''"
    >
      <div v-if="previewItem" class="space-y-5">
        <div class="sticky top-0 z-10 -mx-1 bg-card/90 px-1 pb-2 backdrop-blur-xs">
          <div class="mb-1 flex items-center justify-between text-[11px] font-semibold text-ink-3">
            <span>阅读进度</span>
            <span class="num-tabular text-accent">{{ readProgress }}%</span>
          </div>
          <div class="h-1.5 w-full overflow-hidden rounded-full bg-paper-elevated">
            <div
              class="h-full rounded-full bg-accent transition-[width] duration-150"
              :style="{ width: `${readProgress}%` }"
            />
          </div>
        </div>

        <JFoldNote
          tag="教务公告"
          :lines="getNoticeFoldLines(previewItem)"
          :trigger-key="previewItem.id"
        />

        <div
          class="prose prose-sm max-h-[52vh] max-w-none overflow-y-auto rounded-2xl bg-paper/45 p-5 leading-relaxed text-ink"
          @scroll="onPreviewScroll"
          v-html="sanitizeNoticeHtml(previewItem.content || previewItem.summary)"
        />

        <div class="flex items-center justify-between pt-1">
          <span class="text-xs text-ink-3">觉得这条公告有用？点个赞</span>
          <JHeartBurst v-model="previewLiked" :count="previewItem.receiverCount || 0" label="已阅点赞" />
        </div>
      </div>
    </JDrawer>

    <!-- 小程序版本更新推送抽屉（A+B 双模式） -->
    <AppUpdatePushDrawer v-model:open="appUpdateOpen" />
  </div>
</template>
