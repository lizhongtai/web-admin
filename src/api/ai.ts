import { BASE_URL, getToken, handleAuthExpired, http, refreshAccessToken } from './request'

/**
 * AI 助手接口（问答 · 代办 · 确认后执行 三轨）。
 *
 * ⚠️ 这里的写入口只有两个，且都受后端闸门约束：
 *    · chat / stream   —— 不写业务库，只出确认卡或待办
 *    · actions/confirm —— **确认后执行**：后端以当前用户身份转发原请求，
 *                         审计（[OperationLog]）照常落地。票是一次性的。
 *    不要在这里给 AI 加 /api/schedules、/api/homeworks 这类直调写方法。
 */

export interface AiCardRow {
  label: string
  value: string
  hint?: string
  tone?: 'ok' | 'warn' | 'mute' | 'brand' | string
}

export interface AiTodo {
  action: string
  title: string
  desc: string
  /** 小程序页面路径 */
  miniPage: string
  /** Web 路由 */
  webRoute: string
  /** 表单预填信息（中文标签，仅展示，不构成提交体） */
  fields: Record<string, string>
  /** 还缺哪些必填信息 */
  missing: string[]
  /** 页内落点（lesson / homework / scan / profile…），空 = 只能到页面级 */
  anchor?: string
  /** 后端解析出的业务主键；值已转字符串，防 long 过 JS 丢精度 */
  ids?: Record<string, string>
  /** 英文规范键，供目标页匹配与预填 */
  params?: Record<string, string>
  /** 时间范围，与 AI 回复里的口径同源（yyyy-MM-dd） */
  from?: string
  to?: string
}

/** 确认后执行（L1）：点之前什么都没发生 */
export interface AiConfirm {
  /** 一次性票据，5 分钟有效 */
  ticket: string
  action: string
  /** L1 = 确认后执行；L2 = 只能跳转（不会出现在确认卡里） */
  tier: string
  /** 逐项回显：用户核对的就是这份参数 */
  preview: AiCardRow[]
  /** 影响范围（如「学员与家长会收到取消通知」） */
  impact?: string
  expiresAt?: string
}

export interface AiCard {
  type: 'metric' | 'list' | 'todo' | 'empty' | 'confirm' | 'receipt' | string
  title: string
  subtitle?: string
  rows: AiCardRow[]
  big?: string
  bigUnit?: string
  tone?: string
  todo?: AiTodo
  confirm?: AiConfirm
  /** 前端补：missing 的连接串，避免模板里拼接数组 */
  missingText?: string
  /** 前端补：确认卡的预览行（= confirm.preview） */
  confirmRows?: AiCardRow[]
  /** 前端补：还剩几分钟有效 */
  expiresText?: string
}

/** 失败态的类别：三句不一样的人话，前端据此决定图标与是否给重试 */
export interface AiFailure {
  kind:
    | 'timeout'
    | 'rate_limited'
    | 'unauthorized'
    | 'server'
    | 'parse_fail'
    | 'circuit_open'
    | 'safety'
    | 'crisis'
    | string
  text: string
  /** true = 这一轮没有任何可用结果，只能重试或换问法 */
  fatal: boolean
  /** 一键重发的原话；空则不显示重试 */
  retryMessage: string
}

/** 多意图里的一段（单意图时 results 只有一条） */
export interface AiResultItem {
  intent: string
  track: 'ask' | 'act' | 'confirm' | 'refuse' | 'safety' | 'dropped' | string
  reply: string
  interpretation?: string
  toolName?: string
  cards: AiCard[]
  suggestions: string[]
  /** 非空 = 这件事实在没法在这一轮做，明说原因 */
  skipped?: string
}

export interface AiChatResult {
  conversationId: string
  reply: string
  track: 'ask' | 'act' | 'confirm' | 'refuse' | 'safety' | string
  toolName?: string
  cards: AiCard[]
  suggestions: string[]
  /** 本次实际理解成什么，用于回显防错 */
  interpretation?: string
  /** 这句话里的每一件事（第一件与 reply 相同） */
  results?: AiResultItem[]
  failure?: AiFailure | null
  /** true = 后端未接大模型，走本地规则引擎 */
  localOnly: boolean
}

export interface AiActionReceipt {
  ok: boolean
  message: string
  action?: string
  facts?: AiCardRow[]
  cards?: AiCard[]
}

export interface AiCapabilityItem {
  code: string
  title: string
  desc: string
  sample: string
}

export interface AiCapabilities {
  role: string
  ask: AiCapabilityItem[]
  act: AiCapabilityItem[]
  localOnly: boolean
}

export function chatWithAi(message: string, conversationId?: string) {
  return http.post<AiChatResult>('/api/ai/chat', { message, conversationId }, { timeout: 60000 })
}

export function getAiCapabilities() {
  return http.get<AiCapabilities>('/api/ai/capabilities')
}

export function getAiStarters() {
  return http.get<string[]>('/api/ai/starters')
}

/** 确认执行：票一次性，连点两次只执行一次（第二次返回 ok=false） */
export function confirmAiAction(ticket: string, conversationId?: string) {
  return http.post<AiActionReceipt>(`/api/ai/actions/${ticket}/confirm`, { conversationId }, { timeout: 60000 })
}

/** 放弃这张确认卡（票作废，避免手里留一张能误点的旧卡） */
export function cancelAiAction(ticket: string, conversationId?: string) {
  return http.post<boolean | AiActionReceipt>(`/api/ai/actions/${ticket}/cancel`, { conversationId })
}

export interface AiStudentAnalysisResult {
  summary?: string
  analysis?: string
  studyLevel?: string
  highlights?: string[]
  risks?: string[]
  suggestions?: string[]
  courseInsight?: string
  parentAdvice?: string
  student?: {
    id?: number
    name?: string
    grade?: string
    remainingHours?: number
  }
  courses?: Array<{
    courseId: number
    name: string
    subject?: string
    total: number
    used: number
    remaining: number
    percent: number
    low: boolean
  }>
  ai?: {
    available?: boolean
    studyLevel?: string
    summary?: string
    highlights?: string[]
    risks?: string[]
    actions?: string[]
    courseInsight?: string
    parentAdvice?: string
    elapsedMs?: number
  }
  metrics?: {
    attendanceTotal?: number
    attendanceOnTime?: number
    attendanceLate?: number
    attendanceAbsent?: number
    attendanceRate?: number
    homeworkTotal?: number
    homeworkDone?: number
    homeworkRate?: number
    courseCount?: number
    courseHoursUsed?: number
    courseHoursTotal?: number
    courseHoursRate?: number
    remainingHours?: number
  }
}

export function analyzeStudentWithAi(data: { studentId: number; days?: number }) {
  return http.post<AiStudentAnalysisResult>(
    '/api/ai/student-analysis',
    data,
    { timeout: 60000 }
  )
}

export function getAiManifest() {
  return http.get<Record<string, unknown>>('/api/ai/manifest')
}

/* ───────────────── 用量报表 ───────────────── */

export interface AiToolHit {
  name: string
  count: number
}

/**
 * 写动作的两段账：提了几次 / 真执行了几次。
 * 「提得多、执行得少」说明确认卡没说服人，是产品信号不是技术指标。
 */
export interface AiActionUsage {
  code: string
  proposed: number
  executed: number
  failed: number
}

export interface AiUsageSummary {
  /** 统计的是哪一天（本地日，yyyy-MM-dd） */
  date: string
  /** 问答次数（不含确认执行 —— 执行不烧 token） */
  requests: number
  executions: number
  failedExecutions: number
  totalTokens: number
  promptTokens: number
  cachedTokens: number
  cacheHitRate: number
  completionTokens: number
  /** 只算走了模型的请求 */
  avgPlannerMs: number
  slowPlans: number
  localFirst: number
  localFirstRate: number
  localOnlyRate: number
  blocked: number
  degraded: number
  tools: AiToolHit[]
  actions: AiActionUsage[]
  /** 目录里一次都没命中的工具 —— 它们是模型选错时的干扰项 */
  zeroHitTools: string[]
}

/** 趋势里的一天，字段口径与 summary 一致 */
export interface AiUsageDay {
  date: string
  requests: number
  localFirst: number
  executions: number
  totalTokens: number
  promptTokens: number
  completionTokens: number
  avgPlannerMs: number
  slowPlans: number
}

/** 单日用量（date 传本地日期 yyyy-MM-dd，不传 = 今天） */
export function getAiUsageSummary(date?: string) {
  return http.get<AiUsageSummary>('/api/ai/usage/summary', date ? { date } : undefined)
}

/** 近 N 天逐日汇总（含今天，上限 30） */
export function getAiUsageTrend(days = 7) {
  return http.get<AiUsageDay[]>('/api/ai/usage/trend', { days })
}

export interface AiStreamHandlers {
  onEvent?: (name: 'ack' | 'interp' | 'delta' | 'card' | 'done' | string, data: Record<string, unknown>) => void
  onError?: (err: Error) => void
  onEnd?: () => void
}

/**
 * 流式对话（SSE）。
 *
 * 用 fetch + ReadableStream 而不是 EventSource：EventSource 只能发 GET，
 * 而我们的入参是 POST body。解帧放在这里，页面只收事件。
 *
 * 返回 abort()，页面卸载或用户点「停止」时调用。
 */
/**
 * 静默看门狗：30 秒收不到任何字节就算这次挂了。
 *
 * 后端规划约 2s、整轮 <10s，30s 已是三倍余量。没有它的话，代理掐掉长连接、
 * 后端卡在模型调用上，前端会永远停在「正在输入」的三点 —— 用户只能刷新页面，
 * 还会以为是自己网络的问题。按「有没有字节」计时而不是按总时长，
 * 因为正常的长回答本来就是一串间隔很小的帧。
 */
const IDLE_TIMEOUT_MS = 30000

export function streamWithAi(
  message: string,
  conversationId: string | undefined,
  handlers: AiStreamHandlers = {}
): { abort: () => void } {
  const ctrl = new AbortController()
  const token = getToken()
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  let timedOut = false

  const armIdle = () => {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(() => {
      timedOut = true
      ctrl.abort()
    }, IDLE_TIMEOUT_MS)
  }

  void (async () => {
    try {
      armIdle()

      const doFetch = (authToken: string) =>
        fetch(`${BASE_URL}/api/ai/chat/stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            ...(authToken ? { Authorization: `Bearer ${authToken}` } : {})
          },
          body: JSON.stringify({ message, conversationId }),
          signal: ctrl.signal
        })

      let res = await doFetch(token)
      if (res.status === 401 && token) {
        const refreshed = await refreshAccessToken()
        if (refreshed) {
          armIdle()
          res = await doFetch(refreshed)
        } else {
          handleAuthExpired()
          throw new Error('登录已过期，请重新登录')
        }
      }

      if (res.status === 401) {
        handleAuthExpired()
        throw new Error('登录已过期，请重新登录')
      }

      if (!res.ok || !res.body) {
        throw new Error(`助手暂时不可用（${res.status}）`)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder('utf-8')
      let buffer = ''

      const flushCompleteFrames = () => {
        // 统一将 CRLF 规范化为 LF（若 chunk 末尾刚好落在 \r 上则暂留，等下一块拼接）
        if (buffer.includes('\r\n')) {
          buffer = buffer.replace(/\r\n/g, '\n')
        }
        let cut = buffer.indexOf('\n\n')
        while (cut >= 0) {
          const frame = buffer.slice(0, cut)
          buffer = buffer.slice(cut + 2)
          dispatch(frame, handlers)
          cut = buffer.indexOf('\n\n')
        }
      }

      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        armIdle()
        // stream: true 让解码器自己留住半个多字节字符 —— 块边界不保证落在字符边界上
        buffer += decoder.decode(value, { stream: true })
        flushCompleteFrames()
      }

      // 流结束：flush 解码器残留字节并处理尾帧
      buffer += decoder.decode()
      buffer = buffer.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
      flushCompleteFrames()
      if (buffer.trim()) {
        dispatch(buffer, handlers)
      }

      handlers.onEnd?.()
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        // 用户点「停止」也是 AbortError —— 那种不用报错，超时那种必须报，
        // 否则页面停在转圈上，而「什么都没发生」是最难被当成故障的故障。
        if (timedOut) {
          handlers.onError?.(new Error('助手太久没有回应，这次先停在这里 —— 点「继续」我再问一次。'))
        }
        return
      }
      handlers.onError?.(err as Error)
    } finally {
      clearTimeout(idleTimer)
    }
  })()

  return { abort: () => ctrl.abort() }
}

function dispatch(frame: string, handlers: AiStreamHandlers) {
  let name = 'message'
  const data: string[] = []

  for (const line of frame.split('\n')) {
    if (line.startsWith('event:')) name = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).trim())
  }

  if (!data.length) return

  try {
    handlers.onEvent?.(name, JSON.parse(data.join('\n')) as Record<string, unknown>)
  } catch {
    // 半帧/坏帧直接丢：宁可少一条事件，也不要让整轮对话崩掉。
    // 但不能**无声**丢 —— 丢的若是 done，页面会停在「正在输入」；
    // 控制台留一帧原文，才知道该找反向代理还是找后端，而不是让用户反复刷新。
    console.warn(`[ai-sse] 丢弃坏帧 event=${name} data=${data.join('\n').slice(0, 200)}`)
  }
}
