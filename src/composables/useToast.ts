import { reactive, ref } from 'vue'

export type ToastType = 'info' | 'success' | 'warning' | 'error'

export interface ToastItem {
  id: number
  type: ToastType
  message: string
  duration: number
}

export type ConfirmMode = 'default' | 'shred' | 'slide'

export interface ConfirmOptions {
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
  /** 确认交互模式：default 普通确认 | shred 碎纸机+长按删除 | slide #1-155 滑动确认 */
  mode?: ConfirmMode
  /** mode='slide' 时的滑轨提示文案 */
  slideHint?: string
  /** mode='slide' 确认完成后的显示文案 */
  slideDoneText?: string
}

export interface FuseUndoTask {
  id: number
  message: string
  onCommit: () => Promise<void> | void
  onCancel?: () => void
}

let seq = 1
export const toasts = reactive<ToastItem[]>([])
export const fuseTask = ref<FuseUndoTask | null>(null)

export const confirmState = ref<{
  open: boolean
  options: ConfirmOptions
  resolve: ((ok: boolean) => void) | null
}>({
  open: false,
  options: { message: '' },
  resolve: null
})

const fallbackTimers = new Map<number, number>()

function calcDuration(type: ToastType, message: string, custom?: number) {
  if (typeof custom === 'number' && custom > 0) return custom
  const base = type === 'error' ? 2900 : 2600
  const extra = Math.max(0, (message || '').length - 12) * 35
  return Math.min(3200, base + extra)
}

function push(type: ToastType, message: string, duration?: number) {
  if (toasts.some((t) => t.message === message && t.type === type)) return
  const resolvedDuration = calcDuration(type, message, duration)
  const id = seq++
  toasts.push({ id, type, message, duration: resolvedDuration })
  // 疾冲 Toast 由 DashToastCanvas 播完「停留 → 弹簧缩小 + 中心冒烟」后主动回调 dismiss；
  // 此处仅保留宽松兜底定时器（入场 + 停留 + 收起 + 余量），防止标签页后台休眠导致永不卸载
  const timer = window.setTimeout(() => removeToast(id), resolvedDuration + 3800)
  fallbackTimers.set(id, timer)
}

export function removeToast(id: number) {
  const timer = fallbackTimers.get(id)
  if (timer !== undefined) {
    window.clearTimeout(timer)
    fallbackTimers.delete(id)
  }
  const idx = toasts.findIndex((t) => t.id === id)
  if (idx !== -1) toasts.splice(idx, 1)
}

export const toast = {
  info: (msg: string, duration?: number) => push('info', msg, duration),
  success: (msg: string, duration?: number) => push('success', msg, duration),
  warning: (msg: string, duration?: number) => push('warning', msg, duration),
  error: (msg: string, duration?: number) => push('error', msg, duration)
}

/**
 * #1-228 引线撤销调度器：
 * 弹出 4 秒燃烧火星引线撤销条；若之前有未烧完的任务则先立即提交，
 * 用户在 4 秒内点撤销则取消操作并冒烟，烧完后自动执行 onCommit()
 */
export function scheduleFuseUndo(
  message: string,
  onCommit: () => Promise<void> | void,
  onCancel?: () => void
) {
  if (fuseTask.value) {
    const prev = fuseTask.value
    fuseTask.value = null
    void Promise.resolve(prev.onCommit()).catch(() => undefined)
  }
  fuseTask.value = {
    id: seq++,
    message,
    onCommit,
    onCancel
  }
}

export function cancelFuseTask() {
  const cur = fuseTask.value
  fuseTask.value = null
  cur?.onCancel?.()
  toast.info('已撤销该操作')
}

export async function commitFuseTask() {
  const cur = fuseTask.value
  fuseTask.value = null
  if (!cur) return
  await cur.onCommit()
}

export function confirmAction(options: ConfirmOptions | string): Promise<boolean> {
  const normalized: ConfirmOptions =
    typeof options === 'string' ? { message: options } : options
  const resolvedMode: ConfirmMode =
    normalized.mode ?? (normalized.danger ? 'shred' : 'default')

  return new Promise((resolve) => {
    confirmState.value = {
      open: true,
      options: {
        title: normalized.title ?? '请确认操作',
        message: normalized.message,
        confirmText: normalized.confirmText ?? '确定',
        cancelText: normalized.cancelText ?? '取消',
        danger: normalized.danger ?? false,
        mode: resolvedMode,
        slideHint: normalized.slideHint ?? '向右滑动以确认',
        slideDoneText: normalized.slideDoneText ?? '已确认 ✓'
      },
      resolve
    }
  })
}

export function resolveConfirm(ok: boolean) {
  const resolver = confirmState.value.resolve
  confirmState.value.open = false
  confirmState.value.resolve = null
  resolver?.(ok)
}
