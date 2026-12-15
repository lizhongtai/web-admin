<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import {
  Sparkles,
  Square,
  RotateCcw,
  X,
  ArrowRight,
  Bot,
  User
} from 'lucide-vue-next'
import JPageHeader from '@/components/ui/JPageHeader.vue'
import JCard from '@/components/ui/JCard.vue'
import JButton from '@/components/ui/JButton.vue'
import JBadge from '@/components/ui/JBadge.vue'
import JSlideConfirm from '@/components/ui/JSlideConfirm.vue'
import JThinkingOrb from '@/components/ui/JThinkingOrb.vue'
import JSendPlaneButton from '@/components/ui/JSendPlaneButton.vue'
import JCollapsibleThinking from '@/components/ui/JCollapsibleThinking.vue'
import JToolCallChip from '@/components/ui/JToolCallChip.vue'
import JReceiptPrint from '@/components/ui/JReceiptPrint.vue'
import {
  getAiCapabilities,
  getAiStarters,
  streamWithAi,
  confirmAiAction,
  cancelAiAction,
  type AiCard,
  type AiTodo
} from '@/api/ai'
import { buildFocusQuery } from '@/utils/aiFocus'
import { useUserStore } from '@/stores/user'
import { scheduleFuseUndo, toast } from '@/composables/useToast'

interface ChatCardWithUid extends AiCard {
  _uid: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  toolLabel?: string
  toolDone?: boolean
  cards: ChatCardWithUid[]
  streaming?: boolean
}

const router = useRouter()
const userStore = useUserStore()
const queryClient = useQueryClient()

/** 关键安全修复：按 tenantId + userId 强制隔离本地对话缓存，切号零泄露 */
const storagePrefix = computed(() => {
  const uid = userStore.profile?.id ?? 'anon'
  const tid = userStore.profile?.tenantId ?? '0'
  return `teacherhub_ai_${tid}_${uid}`
})

const messages = ref<ChatMessage[]>([])
const conversationId = ref<string | undefined>(undefined)
const input = ref('')
const sending = ref(false)
const sendPlaneRef = ref<InstanceType<typeof JSendPlaneButton> | null>(null)
const confirmingUid = ref<string | null>(null)
const listRef = ref<HTMLElement | null>(null)
let activeStream: { abort: () => void } | null = null
let uidCounter = 1

const { data: capabilities } = useQuery({
  queryKey: ['ai', 'capabilities'],
  queryFn: () => getAiCapabilities(),
  staleTime: 10 * 60_000
})

const { data: starters } = useQuery({
  queryKey: ['ai', 'starters'],
  queryFn: () => getAiStarters(),
  staleTime: 10 * 60_000
})

function loadStorage() {
  try {
    const raw = localStorage.getItem(`${storagePrefix.value}_msgs`)
    messages.value = raw ? JSON.parse(raw) : []
    conversationId.value = localStorage.getItem(`${storagePrefix.value}_conv`) || undefined
  } catch {
    messages.value = []
    conversationId.value = undefined
  }
}

function saveStorage() {
  try {
    localStorage.setItem(`${storagePrefix.value}_msgs`, JSON.stringify(messages.value.slice(-40)))
    if (conversationId.value) {
      localStorage.setItem(`${storagePrefix.value}_conv`, conversationId.value)
    } else {
      localStorage.removeItem(`${storagePrefix.value}_conv`)
    }
  } catch {
    // ignore quota error
  }
}

function scrollToBottom() {
  nextTick(() => {
    if (listRef.value) {
      listRef.value.scrollTop = listRef.value.scrollHeight
    }
  })
}

function stopStream() {
  activeStream?.abort()
  activeStream = null
  sending.value = false
  const last = messages.value[messages.value.length - 1]
  if (last?.streaming) {
    last.streaming = false
    if (!last.text && !last.cards.length) last.text = '已停止生成'
  }
  saveStorage()
}

function resetChat() {
  // 关键修复：重置新对话前必须先中止在途 SSE 流，防止旧回调污染新会话
  stopStream()
  messages.value = []
  conversationId.value = undefined
  saveStorage()
  toast.info('已开启新对话')
}

function sendPrompt(text?: string) {
  const content = (text ?? input.value).trim()
  if (!content || sending.value) return
  sendPlaneRef.value?.triggerFly()
  input.value = ''

  messages.value.push({
    id: `u-${Date.now()}`,
    role: 'user',
    text: content,
    cards: []
  })

  const assistantMsg: ChatMessage = {
    id: `a-${Date.now()}-${uidCounter++}`,
    role: 'assistant',
    text: '',
    cards: [],
    streaming: true
  }
  messages.value.push(assistantMsg)
  sending.value = true
  scrollToBottom()

  activeStream = streamWithAi(content, conversationId.value, {
    onEvent: (name, data) => {
      if (name === 'interp' || name === 'ack' || name === 'stage') {
        if (typeof data.conversationId === 'string' && data.conversationId) {
          conversationId.value = data.conversationId
        }
        const label = typeof data.interpretation === 'string'
          ? data.interpretation
          : typeof data.label === 'string'
            ? data.label
            : typeof data.toolName === 'string'
              ? `调用工具 · ${data.toolName}`
              : '理解意图中…'
        assistantMsg.toolLabel = label
        assistantMsg.toolDone = false
        scrollToBottom()
      } else if (name === 'delta') {
        const text = typeof data.text === 'string' ? data.text : typeof data.delta === 'string' ? data.delta : ''
        if (text) {
          assistantMsg.text += text
          scrollToBottom()
        }
      } else if (name === 'card' && data) {
        const payload = data as Record<string, unknown>
        const incoming: AiCard[] = Array.isArray(payload.cards)
          ? (payload.cards as AiCard[])
          : [((payload.card ?? payload) as AiCard)]
        for (const raw of incoming) {
          if (raw && (raw.title || raw.rows?.length || raw.big || raw.confirm || raw.todo)) {
            assistantMsg.cards.push({
              ...raw,
              rows: raw.rows ?? raw.confirm?.preview ?? [],
              _uid: `card-${Date.now()}-${uidCounter++}`
            })
          }
        }
        scrollToBottom()
      } else if (name === 'error' && data) {
        const errMsg = typeof data.message === 'string' ? data.message : '服务处理失败'
        assistantMsg.text = assistantMsg.text || `请求失败：${errMsg}`
        assistantMsg.toolDone = true
        assistantMsg.streaming = false
        sending.value = false
        activeStream = null
        saveStorage()
        scrollToBottom()
      } else if (name === 'done') {
        const res = data as unknown as {
          conversationId?: string
          reply?: string
          toolName?: string
          interpretation?: string
          cards?: AiCard[]
          results?: Array<{ reply?: string; toolName?: string; cards?: AiCard[] }>
        }
        conversationId.value = res.conversationId || conversationId.value
        if (!assistantMsg.text && res.reply) assistantMsg.text = res.reply
        if (!assistantMsg.toolLabel) {
          const tn = res.toolName || res.results?.find((r) => r.toolName)?.toolName
          if (tn) assistantMsg.toolLabel = `调用工具 · ${tn}`
          else if (res.interpretation) assistantMsg.toolLabel = res.interpretation
        }
        const allCards: AiCard[] = res.cards?.length
          ? [...res.cards]
          : (res.results ?? []).flatMap((item) => item.cards ?? [])
        for (const item of res.results ?? []) {
          if (!assistantMsg.text && item.reply) assistantMsg.text += item.reply
        }
        if (allCards.length) {
          assistantMsg.cards = allCards.map((c) => ({
            ...c,
            rows: c.rows ?? c.confirm?.preview ?? [],
            _uid: `card-${Date.now()}-${uidCounter++}`
          }))
        }
        assistantMsg.toolDone = true
        assistantMsg.streaming = false
        sending.value = false
        activeStream = null
        saveStorage()
        scrollToBottom()
      }
    },
    onError: (err) => {
      assistantMsg.text = assistantMsg.text || `请求失败：${err.message}`
      assistantMsg.streaming = false
      sending.value = false
      activeStream = null
      saveStorage()
    },
    onEnd: () => {
      if (assistantMsg.streaming) {
        assistantMsg.toolDone = true
        assistantMsg.streaming = false
        sending.value = false
        activeStream = null
        saveStorage()
      }
    }
  })
}

/** 单卡片唯一 uid 精准替换 + 独立防重锁（根治旧版多意图误覆盖与双击重复提交） */
async function handleConfirm(msg: ChatMessage, card: ChatCardWithUid, accept: boolean) {
  const ticket = card.confirm?.ticket
  if (!ticket || confirmingUid.value) return
  confirmingUid.value = card._uid
  try {
    const rawReceipt = accept
      ? await confirmAiAction(ticket, conversationId.value)
      : await cancelAiAction(ticket, conversationId.value)
    const isObj = typeof rawReceipt === 'object' && rawReceipt !== null
    const ok = accept ? (isObj ? (rawReceipt as { ok?: boolean }).ok !== false : Boolean(rawReceipt)) : true
    const msgText = isObj ? (rawReceipt as { message?: string }).message : undefined
    const facts = isObj ? (rawReceipt as { facts?: Array<{ label: string; value: string }> }).facts ?? [] : []
    const idx = msg.cards.findIndex((c) => c._uid === card._uid)
    if (idx !== -1) {
      msg.cards[idx] = {
        _uid: card._uid,
        type: 'receipt',
        title: accept ? (ok ? '已执行' : '执行未通过') : '已取消',
        subtitle: msgText || (accept ? (ok ? '操作已完成' : '业务校验未通过') : '已取消该操作'),
        rows: facts
      }
    }
    if (accept && !ok) {
      toast.error(msgText || '操作执行失败')
    } else {
      toast.success(msgText || (accept ? '操作已完成' : '已取消该操作'))
      if (accept && ok) {
        const keysToInvalidate = [
          ['schedules'],
          ['courses'],
          ['options', 'courses'],
          ['students'],
          ['options', 'students'],
          ['homeworks'],
          ['attendance'],
          ['dashboard'],
          ['course-statistics'],
          ['points'],
          ['notices'],
          ['leaves'],
          ['reports']
        ]
        for (const queryKey of keysToInvalidate) {
          queryClient.invalidateQueries({ queryKey })
        }
      }
    }
    saveStorage()
  } finally {
    confirmingUid.value = null
  }
}

function goTodo(todo?: AiTodo) {
  if (!todo?.webRoute) return
  router.push({ path: todo.webRoute, query: buildFocusQuery(todo) })
}

watch(storagePrefix, () => {
  activeStream?.abort()
  activeStream = null
  sending.value = false
  loadStorage()
})

onMounted(loadStorage)
onBeforeUnmount(() => activeStream?.abort())
</script>

<template>
  <div class="flex h-[calc(100vh-136px)] min-h-[540px] flex-col">
    <JPageHeader title="AI 教务小助手" subtitle="查课表、查出勤、发起代办确认，按账号严格隔离对话记录">
      <template #actions>
        <JButton variant="secondary" size="sm" @click="resetChat">
          <RotateCcw class="h-3.5 w-3.5" />
          开启新对话
        </JButton>
      </template>
    </JPageHeader>

    <div class="stagger-2 grid min-h-0 flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
      <!-- 左侧能力手账栏 -->
      <JCard class="hidden flex-col overflow-y-auto lg:col-span-3 lg:flex">
        <div class="mb-3 flex items-center gap-2 text-xs font-bold text-ink">
          <Sparkles class="h-4 w-4 text-accent" />
          我可以帮你做什么
        </div>
        <div class="space-y-4 text-xs">
          <div v-if="capabilities?.ask?.length">
            <div class="mb-1.5 text-[11px] font-bold text-ink-3">数据查询</div>
            <div class="space-y-1.5">
              <button
                v-for="q in capabilities.ask"
                :key="q.code"
                type="button"
                class="btn-spring w-full cursor-pointer rounded-xl border border-line-weak bg-paper/55 px-3 py-2 text-left transition-colors hover:border-accent/50 hover:bg-card"
                @click="sendPrompt(q.sample || q.title)"
              >
                <div class="font-bold text-ink">{{ q.title }}</div>
                <div class="mt-0.5 text-[11px] text-ink-3">{{ q.desc }}</div>
              </button>
            </div>
          </div>

          <div v-if="capabilities?.act?.length">
            <div class="mb-1.5 text-[11px] font-bold text-ink-3">代办执行（需你确认）</div>
            <div class="space-y-1.5">
              <button
                v-for="a in capabilities.act"
                :key="a.code"
                type="button"
                class="btn-spring w-full cursor-pointer rounded-xl border border-dashed border-line bg-card-warm px-3 py-2 text-left transition-colors hover:border-accent"
                @click="sendPrompt(a.sample || a.title)"
              >
                <div class="font-bold text-ink">{{ a.title }}</div>
                <div class="mt-0.5 text-[11px] text-ink-3">{{ a.desc }}</div>
              </button>
            </div>
          </div>
        </div>
      </JCard>

      <!-- 右侧对话主区 -->
      <JCard :padded="false" :spotlight="false" class="flex h-full min-h-0 flex-col overflow-hidden lg:col-span-9">
        <!-- 消息流 -->
        <div ref="listRef" class="flex-1 space-y-4 overflow-y-auto p-5">
          <!-- 空态欢迎 -->
          <div v-if="!messages.length" class="flex h-full flex-col items-center justify-center py-10 text-center">
            <div class="animate-float-gentle flex h-14 w-14 items-center justify-center rounded-2xl border border-accent/30 bg-accent-soft text-accent shadow-xs">
              <Bot class="h-7 w-7" />
            </div>
            <h3 class="mt-4 font-serif text-xl font-bold text-ink">今天想查点什么？</h3>
            <p class="mt-1.5 max-w-md text-xs text-ink-2">
              试试直接问我「今天有哪些课」「本周出勤率怎么样」或「帮我给张三排一节明天的钢琴课」
            </p>
            <div v-if="starters?.length" class="mt-5 flex max-w-xl flex-wrap justify-center gap-2">
              <button
                v-for="st in starters"
                :key="st"
                type="button"
                class="btn-spring cursor-pointer rounded-full border border-line bg-paper/70 px-3.5 py-1.5 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent"
                @click="sendPrompt(st)"
              >
                {{ st }}
              </button>
            </div>
          </div>

          <!-- 对话气泡（带弹簧入场与小程序同源 6 柱声波呼吸动画） -->
          <div
            v-for="msg in messages"
            :key="msg.id"
            class="animate-pop flex gap-3"
            :class="msg.role === 'user' ? 'flex-row-reverse' : ''"
          >
            <div
              class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-xs font-bold"
              :class="
                msg.role === 'user'
                  ? 'border-accent/30 bg-accent text-accent-fg'
                  : 'border-line bg-card-warm text-accent'
              "
            >
              <User v-if="msg.role === 'user'" class="h-4 w-4" />
              <Bot v-else class="h-4 w-4" />
            </div>

            <div class="max-w-[82%] space-y-2.5">
              <!-- #1-176 思考过程折叠 -->
              <JCollapsibleThinking
                v-if="msg.role === 'assistant' && (msg.streaming || msg.toolLabel)"
                :thinking="Boolean(msg.streaming && !msg.text)"
              />

              <!-- #1-230 工具调用芯片（从左往右填充，完成变绿对勾） -->
              <JToolCallChip
                v-if="msg.toolLabel"
                :name="msg.toolLabel"
                :status="msg.toolDone ? 'done' : 'running'"
                :duration-sec="msg.toolDone ? 0.8 : 0.4"
              />

              <div
                v-if="msg.text || msg.streaming"
                class="rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap"
                :class="
                  msg.role === 'user'
                    ? 'bg-accent text-accent-fg shadow-xs'
                    : 'border border-line-weak bg-paper/65 text-ink'
                "
              >
                <template v-if="msg.text">{{ msg.text }}</template>
                <div v-if="msg.streaming && !msg.text" class="flex items-center gap-2.5 py-0.5 text-xs text-ink-2">
                  <JThinkingOrb />
                  <span>AI 思考球运转中，正在翻阅教务手账…</span>
                </div>
                <span v-else-if="msg.streaming" class="ml-1 inline-block h-3.5 w-1.5 animate-pulse bg-accent align-middle" />
              </div>

              <!-- 结构化业务卡片（回执卡使用 #2-075 热敏小票打印组件） -->
              <template v-for="card in msg.cards" :key="card._uid">
                <JReceiptPrint
                  v-if="card.type === 'receipt'"
                  :title="card.title || '操作回执'"
                  :lines="(card.rows ?? []).map((r) => ({ label: r.label, value: String(r.value) }))"
                  total-label="执行结果"
                  total-value="已完成"
                />
                <div
                  v-else
                  class="animate-pop rounded-xl border border-line bg-card p-4 shadow-xs"
                >
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-serif text-sm font-bold text-ink">{{ card.title }}</span>
                    <JBadge v-if="card.type === 'confirm'" tone="yellow">待你确认</JBadge>
                    <JBadge v-else-if="card.type === 'list'" tone="blue">列表 · {{ card.rows?.length ?? 0 }}</JBadge>
                    <JBadge v-else-if="card.type === 'metric'" tone="accent">指标</JBadge>
                  </div>
                  <p v-if="card.subtitle" class="mt-1 text-xs text-ink-2">{{ card.subtitle }}</p>

                  <!-- 大数字指标（metric 卡片） -->
                  <div v-if="card.big != null && card.big !== ''" class="mt-2.5 flex items-baseline gap-1.5">
                    <span class="num-tabular font-serif text-3xl font-extrabold text-accent">{{ card.big }}</span>
                    <span v-if="card.bigUnit" class="text-xs font-semibold text-ink-2">{{ card.bigUnit }}</span>
                  </div>

                  <!-- 明细/课程列表行 -->
                  <div v-if="(card.rows?.length || card.confirm?.preview?.length)" class="mt-3 divide-y divide-line-hair rounded-lg border border-line-hair bg-paper/45 px-3 text-xs">
                    <div
                      v-for="(r, rIdx) in (card.rows?.length ? card.rows : card.confirm?.preview ?? [])"
                      :key="rIdx"
                      class="flex items-center justify-between gap-3 py-2"
                    >
                      <div class="min-w-0">
                        <div class="font-semibold text-ink">{{ r.label }}</div>
                        <div v-if="r.hint" class="mt-0.5 text-[11px] text-ink-3">{{ r.hint }}</div>
                      </div>
                      <span
                        class="num-tabular shrink-0 font-semibold"
                        :class="
                          r.tone === 'ok'
                            ? 'text-sk-green'
                            : r.tone === 'warn'
                              ? 'text-sk-red'
                              : r.tone === 'brand'
                                ? 'text-accent'
                                : 'text-ink-2'
                        "
                      >
                        {{ r.value }}
                      </span>
                    </div>
                  </div>

                  <p v-if="card.confirm?.impact" class="mt-2 text-[11px] text-sk-red">
                    ⚠ {{ card.confirm.impact }}
                  </p>

                  <!-- #1-155 滑动确认执行 + 取消 -->
                  <div v-if="card.type === 'confirm' && card.confirm" class="mt-3.5 flex flex-wrap items-center gap-3">
                    <JSlideConfirm
                      label="向右滑动确认执行"
                      :disabled="confirmingUid === card._uid"
                      @confirm="handleConfirm(msg, card, true)"
                    />
                    <JButton
                      size="sm"
                      variant="secondary"
                      :disabled="confirmingUid === card._uid"
                      @click="
                        scheduleFuseUndo(`正在取消「${card.title || 'AI 确认项'}」`, () =>
                          handleConfirm(msg, card, false)
                        )
                      "
                    >
                      <X class="h-3.5 w-3.5" />
                      取消
                    </JButton>
                  </div>

                  <!-- 待办直达按钮 -->
                  <div v-if="card.type === 'todo' && card.todo" class="mt-3">
                    <JButton size="sm" variant="soft" @click="goTodo(card.todo)">
                      去处理
                      <ArrowRight class="h-3.5 w-3.5" />
                    </JButton>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>

        <!-- 底部输入栏（生成中启用 #1-167 环绕流光 + #1-153 纸飞机发送动画） -->
        <div class="border-t border-line-hair bg-paper/55 p-3.5">
          <form class="flex items-center gap-2.5" @submit.prevent="sendPrompt()">
            <div class="flex-1" :class="sending && 'ai-beam-wrap'">
              <input
                v-model="input"
                type="text"
                placeholder="输入你想问的教务问题，按回车发送…"
                class="relative z-[1] h-10.5 w-full rounded-xl border border-line bg-card px-4 text-sm text-ink outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/20 placeholder:text-ink-3"
                :disabled="sending"
              />
            </div>
            <JButton v-if="sending" variant="danger" size="md" type="button" @click="stopStream">
              <Square class="h-3.5 w-3.5" />
              停止
            </JButton>
            <JSendPlaneButton
              ref="sendPlaneRef"
              label="发送"
              sent-label="已发 ✓"
              :disabled="sending || !input.trim()"
              @click="sendPrompt()"
            />
          </form>
        </div>
      </JCard>
    </div>
  </div>
</template>
