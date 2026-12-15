import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

interface OverlayEntry {
  id: number
  zIndex: number
  onClose: () => void
}

const BASE_Z_INDEX = 100
const stack: OverlayEntry[] = []
let seq = 1
let savedBodyOverflow: string | null = null
let keydownBound = false

function handleGlobalKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  const top = stack[stack.length - 1]
  if (!top) return
  e.stopPropagation()
  top.onClose()
}

function syncBodyScrollLock() {
  if (typeof document === 'undefined') return
  if (stack.length > 0) {
    if (savedBodyOverflow === null) {
      savedBodyOverflow = document.body.style.overflow
    }
    document.body.style.overflow = 'hidden'
  } else if (savedBodyOverflow !== null) {
    document.body.style.overflow = savedBodyOverflow
    savedBodyOverflow = null
  }
}

function syncKeydownListener() {
  if (typeof window === 'undefined') return
  if (stack.length > 0 && !keydownBound) {
    window.addEventListener('keydown', handleGlobalKeydown)
    keydownBound = true
  } else if (stack.length === 0 && keydownBound) {
    window.removeEventListener('keydown', handleGlobalKeydown)
    keydownBound = false
  }
}

/**
 * 统一管理弹窗/抽屉叠层：
 * - 动态递增 z-index（从 100 起步）
 * - 仅栈顶叠层响应 Escape 键
 * - 存在打开叠层时锁定 body 滚动，全部关闭后恢复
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
    syncBodyScrollLock()
    syncKeydownListener()
  }

  function pop() {
    const idx = stack.findIndex((item) => item.id === id)
    if (idx === -1) return
    stack.splice(idx, 1)
    syncBodyScrollLock()
    syncKeydownListener()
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
