import dayjs, { type Dayjs } from 'dayjs'

/**
 * 时间格式化 —— 全站唯一出口
 *
 * 规则（新增页面请照做）：
 *   1. **不要在业务代码里写 `dayjs(x).format(...)` 或 `new Date(x)`**。后端返回的是 UTC 时间串，
 *      直接 `new Date('2026-09-22T06:31:00')`（无时区标记）会按**本地时区**解析，界面就少 8 小时。
 *      一切「后端时间 → 界面文案」都走本文件的函数。
 *   2. 展示格式只用本文件导出的格式：日期 `YYYY-MM-DD`、日期时间 `YYYY-MM-DD HH:mm`、
 *      时间 `HH:mm`。窄列/紧凑位置用 `MM-DD HH:mm`（`formatDateTimeShort`）。
 *   3. 后端契约（doc 44.1）是 UTC：写入用 `toApiDateTime()` 转 ISO，读取一律经 `parseTime()` 归一化。
 */
export const DATE_FORMAT = 'YYYY-MM-DD'
export const DATETIME_FORMAT = 'YYYY-MM-DD HH:mm'
export const DATETIME_SECONDS_FORMAT = 'YYYY-MM-DD HH:mm:ss'
export const TIME_FORMAT = 'HH:mm'
export const CLOCK_FORMAT = 'HH:mm:ss'
export const DATETIME_SHORT_FORMAT = 'MM-DD HH:mm'

const WEEK_NAMES = ['日', '一', '二', '三', '四', '五', '六']

/** 无时区标记的完整 ISO 时间串，如 2026-09-22T06:31:00 / 2026-09-22T06:31:00.000 */
const NAIVE_ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d{1,7})?$/

/**
 * 归一化为 dayjs 实例（无效或空值返回 null，交给调用方决定占位符）。
 * - 带 `Z` / `±hh:mm` 时区标记：原样解析（dayjs 会换算成本地时间显示）
 * - 无时区标记的 ISO 串：按 **UTC** 解析 —— 后端 `DateTime` 统一以 UTC 落库/序列化，
 *   而 .NET 在 `DateTimeKind.Unspecified` 时不会输出 `Z`，不补 Z 就会整体偏 8 小时
 * - 纯日期 `YYYY-MM-DD` 与 `YYYY-MM-DD HH:mm`（表单值）：按本地钟面解析，不做偏移
 */
export function parseTime(value?: string | number | Date | Dayjs | null): Dayjs | null {
  if (value === null || value === undefined || value === '') return null
  if (dayjs.isDayjs(value)) return value
  if (value instanceof Date) return dayjs(value)
  if (typeof value === 'number') {
    const fromNumber = dayjs(value)
    return fromNumber.isValid() ? fromNumber : null
  }

  const text = String(value).trim()
  if (!text) return null

  const parsed = NAIVE_ISO_DATETIME.test(text) ? dayjs(`${text}Z`) : dayjs(text)
  return parsed.isValid() ? parsed : null
}

/** 是否是「带 T 的 ISO 时间串」——表格自动兜底格式化时用来判断是否需要转换 */
export function isIsoDateTime(value: unknown): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)
}

function format(value: string | number | Date | Dayjs | null | undefined, pattern: string, fallback: string): string {
  const parsed = parseTime(value)
  return parsed ? parsed.format(pattern) : fallback
}

/** 2026-09-22 */
export function formatDate(value?: string | number | Date | null, fallback = '-'): string {
  return format(value, DATE_FORMAT, fallback)
}

/** 2026-09-22 14:31 */
export function formatDateTime(value?: string | number | Date | null, fallback = '-'): string {
  return format(value, DATETIME_FORMAT, fallback)
}

/** 2026-09-22 14:31:05（操作日志等需要秒精度处） */
export function formatDateTimeSeconds(value?: string | number | Date | null, fallback = '-'): string {
  return format(value, DATETIME_SECONDS_FORMAT, fallback)
}

/** 09-22 14:31（窄列：表格固定宽列、审计流时间戳） */
export function formatDateTimeShort(value?: string | number | Date | null, fallback = '-'): string {
  return format(value, DATETIME_SHORT_FORMAT, fallback)
}

/** 14:31 */
export function formatTime(value?: string | number | Date | null, fallback = '-'): string {
  return format(value, TIME_FORMAT, fallback)
}

/** 14:31:05 */
export function formatClock(value?: string | number | Date | null, fallback = '-'): string {
  return format(value, CLOCK_FORMAT, fallback)
}

/** 周二 */
export function formatWeekday(value?: string | number | Date | null, fallback = ''): string {
  const parsed = parseTime(value)
  return parsed ? `周${WEEK_NAMES[parsed.day()]}` : fallback
}

/** 9月22日 周二（详情页 Hero 这类需要「友好」表述的位置） */
export function formatDayWithWeek(value?: string | number | Date | null, fallback = '-'): string {
  const parsed = parseTime(value)
  return parsed ? `${parsed.month() + 1}月${parsed.date()}日 周${WEEK_NAMES[parsed.day()]}` : fallback
}

/** 2026年9月22日 周二（甘特图/日历标题） */
export function formatDateTitle(value?: string | number | Date | null, fallback = '-'): string {
  const parsed = parseTime(value)
  return parsed ? `${parsed.year()}年${parsed.month() + 1}月${parsed.date()}日 周${WEEK_NAMES[parsed.day()]}` : fallback
}

/**
 * 时间区间：起止同一天时后段只留时间，跨天则补全日期。
 * @example 2026-09-22 15:15 ~ 16:15 / 2026-09-22 23:30 ~ 2026-09-23 01:00
 */
export function formatDateTimeRange(start?: string | null, end?: string | null, fallback = '-'): string {
  const s = parseTime(start)
  if (!s) return fallback
  const e = parseTime(end)
  if (!e) return s.format(DATETIME_FORMAT)
  const sameDay = s.isSame(e, 'day')
  return `${s.format(DATETIME_FORMAT)} ~ ${e.format(sameDay ? TIME_FORMAT : DATETIME_FORMAT)}`
}

/** 短区间（窄列用）：09-22 15:15 ~ 16:15 */
export function formatDateTimeRangeShort(start?: string | null, end?: string | null, fallback = '-'): string {
  const s = parseTime(start)
  if (!s) return fallback
  const e = parseTime(end)
  if (!e) return s.format(DATETIME_SHORT_FORMAT)
  const sameDay = s.isSame(e, 'day')
  return `${s.format(DATETIME_SHORT_FORMAT)} ~ ${e.format(sameDay ? TIME_FORMAT : DATETIME_SHORT_FORMAT)}`
}

/** 兼容旧调用：`2026-09-22 14:31 ~ 15:31` */
export function formatRange(start?: string, end?: string, fallback = '-'): string {
  return formatDateTimeRange(start, end, fallback)
}

/** 今天（本地）的 `YYYY-MM-DD`，给日期选择器/查询参数用。
 *  ⚠️ 不要用 `new Date().toISOString().slice(0, 10)`：那是 UTC 日期，东八区每天 08:00 前会取到昨天。 */
export function today(): string {
  return dayjs().format(DATE_FORMAT)
}

/** 报告周期默认值：本月第一天 ~ 今天 */
export function currentMonthRange(): [string, string] {
  const start = dayjs().startOf('month').format(DATE_FORMAT)
  const end = dayjs().format(DATE_FORMAT)
  return [start, end]
}

/**
 * 本地钟面（表单里选的日期/时间）→ 传给后端的 ISO 串（UTC）。
 * 只用于**提交**；展示一律走上面的 format* 系列。
 */
export function toApiDateTime(value?: string | number | Date | null): string | undefined {
  const parsed = parseTime(value)
  return parsed ? parsed.toISOString() : undefined
}

/** 纯时间区间：14:00 ~ 15:30 */
export function formatTimeRange(start?: string | null, end?: string | null, fallback = '-'): string {
  const s = parseTime(start)
  if (!s) return fallback
  const e = parseTime(end)
  return e ? `${s.format(TIME_FORMAT)} ~ ${e.format(TIME_FORMAT)}` : s.format(TIME_FORMAT)
}

/** 本地钟面时间转 UTC ISO 串（必填提交用） */
export function toUtcIso(value: string | number | Date): string {
  return toApiDateTime(value) ?? new Date().toISOString()
}
