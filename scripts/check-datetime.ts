/**
 * W 端「时间格式化」回归校验
 *
 * 一键验证 src/utils/date.ts 的时区/格式契约没有被改坏：
 *   Part 1  纯函数断言 —— UTC 串按 UTC 解析、非 ISO 输入不偏移、跨日边界、占位符、往返一致
 *   Part 2  端到端一致性 —— 后端原始 ISO 经 utils/date 转换后，必须等于页面上实际渲染的文本（可选）
 *
 * 用法：
 *   npm run check:datetime            # 只跑 Part 1
 *   npm run check:datetime -- --e2e   # 追加 Part 2（需 vite dev 已起、且 .workbuddy/tmp/iso-* 探针已生成）
 *
 * Part 2 前置：先跑 `node .workbuddy/tools/sweep-iso.mjs` 生成各页探针 JSON。
 * 运行环境：Node >= 22.6（用到 --experimental-strip-types 直接执行 TS）。
 */
import { readFileSync } from 'node:fs'
import {
  formatDate,
  formatDateTime,
  formatDateTimeRange,
  formatDateTimeShort,
  formatDateTitle,
  formatDayWithWeek,
  formatTime,
  isIsoDateTime,
  parseTime,
  toApiDateTime,
  today
} from '../src/utils/date.ts'

const lines: string[] = []
let failed = 0

function check(name: string, actual: unknown, expected: unknown): void {
  const ok = String(actual) === String(expected)
  if (!ok) failed += 1
  lines.push(
    `${ok ? 'PASS' : 'FAIL'}  ${name}  actual=${JSON.stringify(actual)} expected=${JSON.stringify(expected)}`
  )
}

function section(title: string): void {
  lines.push('', `=== ${title} ===`)
}

// ───────────────────────── Part 1：纯函数断言 ─────────────────────────
section('Part 1 · utils/date 契约')
lines.push(`TZ=${Intl.DateTimeFormat().resolvedOptions().timeZone}  offsetMin=${-new Date().getTimezoneOffset()}`)

// 核心：后端 UTC 串（无 Z）必须按 UTC 解析，再按本地展示
check('无时区 ISO 按 UTC 解析', formatDateTime('2026-09-22T06:31:00'), '2026-09-22 14:31')
check('无 Z 带毫秒', formatDateTime('2026-09-22T06:31:00.000'), '2026-09-22 14:31')
check('带 Z 原样解析', formatDateTime('2026-09-22T06:31:00Z'), '2026-09-22 14:31')
check('带 +00:00 偏移', formatDateTime('2026-09-22T06:31:00+00:00'), '2026-09-22 14:31')
check('跨日边界 16:00Z', formatDateTime('2026-09-22T16:00:00'), '2026-09-23 00:00')
check('跨日边界 15:59Z', formatDateTime('2026-09-22T15:59:00'), '2026-09-22 23:59')

// 非 ISO 输入不得被偏移（表单值 / 纯日期按本地钟面）
check('纯日期按本地', formatDateTime('2026-09-22'), '2026-09-22 00:00')
check('表单钟面值不偏移', formatDateTime('2026-09-22 14:31'), '2026-09-22 14:31')
check('Date 对象不偏移', formatDateTime(new Date(2026, 8, 22, 14, 31)), '2026-09-22 14:31')

// 各格式出口
check('formatDate', formatDate('2026-09-22T06:31:00'), '2026-09-22')
check('formatTime', formatTime('2026-09-22T06:31:00'), '14:31')
check('formatDateTimeShort', formatDateTimeShort('2026-09-22T06:31:00'), '09-22 14:31')
check('formatDayWithWeek', formatDayWithWeek('2026-09-22T06:31:00'), '9月22日 周二')
check('formatDateTitle', formatDateTitle('2026-09-22T06:31:00'), '2026年9月22日 周二')
check('区间同天', formatDateTimeRange('2026-09-22T07:15:00', '2026-09-22T08:15:00'), '2026-09-22 15:15 ~ 16:15')
check(
  '区间跨天',
  formatDateTimeRange('2026-09-22T15:30:00', '2026-09-22T17:00:00'),
  '2026-09-22 23:30 ~ 2026-09-23 01:00'
)

// 占位与容错
check('空串占位', formatDateTime(''), '-')
check('null 占位', formatDateTime(null), '-')
check('undefined 占位', formatDateTime(undefined), '-')
check('非法值占位', formatDateTime('not-a-date'), '-')
check('区间缺结束', formatDateTimeRange('2026-09-22T06:31:00', ''), '2026-09-22 14:31')

// isIsoDateTime：AppTable 自动兜底的判定依据
check('isIsoDateTime(ISO)', isIsoDateTime('2026-09-22T06:31:00'), true)
check('isIsoDateTime(已格式化)', isIsoDateTime('2026-09-22 14:31'), false)
check('isIsoDateTime(纯日期)', isIsoDateTime('2026-09-22'), false)
check('isIsoDateTime(数字)', isIsoDateTime(20260922), false)

// 提交路径往返一致：本地钟面 → UTC ISO → 回显成本地钟面
const iso = toApiDateTime('2026-09-22 14:31')
check('toApiDateTime', iso, '2026-09-22T06:31:00.000Z')
check('往返一致', iso ? formatDateTime(iso) : '', '2026-09-22 14:31')

// today() 必须取本地当天（不能用 UTC 日期）
const now = new Date()
const expectToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
check('today() 取本地当天', today(), expectToday)
check('parseTime 空值', parseTime(''), null)
check('parseTime 合法性', parseTime('2026-09-22T06:31:00')?.isValid(), true)

// ───────────────────────── Part 2：端到端一致性（可选） ─────────────────────────
if (process.argv.includes('--e2e')) {
  section('Part 2 · 后端原始值 ↔ 页面渲染文本')

  const BASE = process.env.ADMIN_BASE_URL || 'http://127.0.0.1:5174'
  const ACCOUNT = process.env.ADMIN_ACCOUNT || '13800000000'
  const PASSWORD = process.env.ADMIN_PASSWORD || 'TeacherHub@2026'
  const ISO_RE = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
  const TARGETS: Array<[string, string]> = [
    ['teachers', '/api/teachers'],
    ['parents', '/api/parents'],
    ['system-users', '/api/system/users'],
    ['notices', '/api/notices/manage'],
    ['messages', '/api/messages']
  ]

  function collectIso(value: unknown, out: string[] = []): string[] {
    if (typeof value === 'string') {
      if (ISO_RE.test(value)) out.push(value)
    } else if (Array.isArray(value)) {
      for (const item of value) collectIso(item, out)
    } else if (value && typeof value === 'object') {
      for (const item of Object.values(value as Record<string, unknown>)) collectIso(item, out)
    }
    return out
  }

  let token = ''
  try {
    const loginRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: ACCOUNT, password: PASSWORD })
    })
    token = ((await loginRes.json()) as { data?: { accessToken?: string } })?.data?.accessToken || ''
  } catch (error) {
    lines.push(`SKIP  Part 2：连不上 ${BASE}（${(error as Error).message}）——先启动 vite dev`)
  }

  if (!token && !lines.some((l) => l.startsWith('SKIP  Part 2'))) {
    lines.push(`FAIL  Part 2：登录失败（${BASE}）`)
    failed += 1
  }

  if (token) {
    for (const [name, path] of TARGETS) {
      const res = await fetch(`${BASE}${path}?page=1&pageSize=20`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      const body = (await res.json()) as { data?: unknown }
      const rawIso = [...new Set(collectIso(body.data))]

      let probe: { formattedSamples?: string[]; isoInText?: string[] } = {}
      try {
        probe = JSON.parse(readFileSync(new URL(`../../.workbuddy/tmp/iso-${name}/probe-desktop.json`, import.meta.url), 'utf8'))
      } catch {
        lines.push(`SKIP  ${name}：缺少探针 JSON，先跑 node .workbuddy/tools/sweep-iso.mjs`)
        continue
      }
      const domSamples = probe.formattedSamples || []
      const domIso = probe.isoInText || []

      const leaked = rawIso.filter((raw) => domIso.includes(raw))
      if (leaked.length) {
        failed += 1
        lines.push(`FAIL  ${name}：页面残留原始 ISO ${JSON.stringify(leaked)}`)
      } else {
        lines.push(`PASS  ${name}：无原始 ISO 残留（后端 ${rawIso.length} 个时间字段）`)
      }

      if (!rawIso.length) {
        lines.push(`SKIP  ${name}：后端本页无时间字段`)
        continue
      }
      const converted = new Set(rawIso.map((raw) => formatDateTime(raw)))
      const unexplained = domSamples.filter((s) => !converted.has(s))
      if (unexplained.length) {
        failed += 1
        lines.push(`FAIL  ${name}：页面文本无法由后端原始值推导 ${JSON.stringify(unexplained)}`)
      } else {
        lines.push(`PASS  ${name}：页面文本与后端原始值转换结果一致 ${JSON.stringify(domSamples)}`)
      }
    }
  }
}

lines.push('')
lines.push(`RESULT: ${failed === 0 ? 'ALL PASS' : failed + ' FAILED'}`)
console.log(lines.join('\n'))
process.exit(failed === 0 ? 0 : 1)
