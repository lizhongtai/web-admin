import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

interface OverlayEntry {
  id: number
  zIndex: number
  onClose: () => void
}

const BASE_Z_INDEX = 100
const stack: OverlayEntry[] = []
let seq = 1
let listenersBound = false
let lastTouchY = 0

function handleGlobalKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  const top = stack[stack.length - 1]
  if (!top) return
  e.stopPropagation()
  top.onClose()
}

const OVERLAY_SCROLL_ROOT_SELECTOR = '[role="dialog"], [role="listbox"], [role="menu"], [data-overlay-scrollable]'

function findScrollableInDialog(target: EventTarget | null, deltaY: number): boolean {
  let el = target instanceof HTMLElement ? target : null
  const container = el?.closest(OVERLAY_SCROLL_ROOT_SELECTOR) as HTMLElement | null
  if (!container) return false

  while (el && el !== container.parentElement) {
    const style = window.getComputedStyle(el)
    const overflowY = style.overflowY
    const canScrollY = (overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1
    if (canScrollY) {
      const atTop = el.scrollTop <= 0
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1
      if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
        return true
      }
    }
    if (el === container) break
    el = el.parentElement
  }
  return false
}

function handleWheel(e: WheelEvent) {
  if (stack.length === 0) return
  if (e.ctrlKey) return
  // 横向滚动放行弹窗及下拉浮层内可横向滚动区域
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
    const el = e.target instanceof HTMLElement ? e.target : null
    if (el?.closest(OVERLAY_SCROLL_ROOT_SELECTOR)) return
  }
  if (!findScrollableInDialog(e.target, e.deltaY)) {
    e.preventDefault()
  }
}

function handleTouchStart(e: TouchEvent) {
  if (e.touches.length > 0) {
    lastTouchY = e.touches[0].clientY
  }
}

function handleTouchMove(e: TouchEvent) {
  if (stack.length === 0 || e.touches.length === 0) return
  const currentY = e.touches[0].clientY
  const deltaY = lastTouchY - currentY
  lastTouchY = currentY
  if (!findScrollableInDialog(e.target, deltaY)) {
    e.preventDefault()
  }
}

function syncOverlayListeners() {
  if (typeof window === 'undefined') return
  if (stack.length > 0 && !listenersBound) {
    window.addEventListener('keydown', handleGlobalKeydown)
    window.addEventListener('wheel', handleWheel, { passive: false })
    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchmove', handleTouchMove, { passive: false })
    listenersBound = true
  } else if (stack.length === 0 && listenersBound) {
    window.removeEventListener('keydown', handleGlobalKeydown)
    window.removeEventListener('wheel', handleWheel)
    window.removeEventListener('touchstart', handleTouchStart)
    window.removeEventListener('touchmove', handleTouchMove)
    listenersBound = false
  }
}

/**
 * 统一管理弹窗/抽屉叠层：
 * - 动态递增 z-index（从 100 起步）
 * - 仅栈顶叠层响应 Escape 键
 * - 通过事件拦截锁定背景滚动，不修改 html/body overflow，彻底杜绝滚动条消失引发的页面左右位移
 */
export function useOverlayStack(
  isOpen: Ref<boolean> | (() => boolean),
  onClose: () => void
): { zIndex: Ref<number> } {
  const id = seq++
  const zIndex = ref(BASE_Z_INDEX)

  function push() {
    const existing = stack.find((item) => item.id === id)
    if (existing) {
      zIndex.value = existing.zIndex
      return
    }
    const nextZ = stack.length > 0 ? stack[stack.length - 1].zIndex + 2 : BASE_Z_INDEX
    zIndex.value = nextZ
    stack.push({ id, zIndex: nextZ, onClose })
    syncOverlayListeners()
  }

  function pop() {
    const idx = stack.findIndex((item) => item.id === id)
    if (idx === -1) return
    stack.splice(idx, 1)
    syncOverlayListeners()
  }

  watch(
    isOpen,
    (open) => {
      if (open) push()
      else pop()
    },
    { immediate: true }
  )

  onBeforeUnmount(() => {
    pop()
  })

  return { zIndex }
}
