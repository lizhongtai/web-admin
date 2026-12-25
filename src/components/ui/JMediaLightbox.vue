<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Film,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
  AlertCircle,
  Loader2
} from 'lucide-vue-next'
import { useOverlayStack } from '@/composables/useOverlayStack'
import {
  LIGHTBOX_MAX_SCALE,
  LIGHTBOX_MIN_SCALE,
  clampPanOffset,
  computeWheelNextScale,
  computeZoomToCursor,
  type MediaPreviewItem
} from '@/utils/media'

const props = withDefaults(
  defineProps<{
    open: boolean
    items: MediaPreviewItem[]
    initialIndex?: number
    title?: string
  }>(),
  {
    initialIndex: 0,
    title: ''
  }
)

const emit = defineEmits<{
  'update:open': [value: boolean]
  close: []
}>()

const stageRef = ref<HTMLElement | null>(null)
const imgRef = ref<HTMLImageElement | null>(null)
const videoRef = ref<HTMLVideoElement | null>(null)
const thumbStripRef = ref<HTMLElement | null>(null)

const currentIndex = ref(0)
const scale = ref(1)
const tx = ref(0)
const ty = ref(0)
const rotateDeg = ref(0)
const isAnimating = ref(false)
const isDragging = ref(false)
const imgLoading = ref(false)
const imgError = ref(false)
const naturalWidth = ref(0)
const naturalHeight = ref(0)
const downloading = ref(false)

const hudVisible = ref(false)
let hudTimer: number | null = null

const activePointers = new Map<number, { x: number; y: number }>()
let dragPointerId: number | null = null
let dragStartX = 0
let dragStartY = 0
let dragOriginTx = 0
let dragOriginTy = 0
let dragDistance = 0
let backdropPressEligible = false
let lastPinchDist = 0
let lastPinchMidX = 0
let lastPinchMidY = 0

const currentItem = computed<MediaPreviewItem | null>(() => {
  if (!props.items.length) return null
  const idx = Math.min(Math.max(0, currentIndex.value), props.items.length - 1)
  return props.items[idx] ?? null
})

const hasMultiple = computed(() => props.items.length > 1)
const scalePercent = computed(() => Math.round(scale.value * 100))

const imageStyle = computed(() => ({
  transform: `translate3d(${tx.value}px, ${ty.value}px, 0) scale(${scale.value}) rotate(${rotateDeg.value}deg)`,
  transformOrigin: 'center center',
  transition: isAnimating.value ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
  willChange: 'transform'
}))

function clearHudTimer() {
  if (hudTimer !== null) {
    window.clearTimeout(hudTimer)
    hudTimer = null
  }
}

function flashHud() {
  hudVisible.value = true
  clearHudTimer()
  hudTimer = window.setTimeout(() => {
    hudVisible.value = false
    hudTimer = null
  }, 850)
}

function stopVideoPlayback() {
  const v = videoRef.value
  if (v) {
    try {
      v.pause()
      v.currentTime = 0
    } catch {
      // 忽略已卸载元素的异常
    }
  }
}

function resetTransform(animate = false) {
  isAnimating.value = animate
  scale.value = 1
  tx.value = 0
  ty.value = 0
  rotateDeg.value = 0
  isDragging.value = false
  dragPointerId = null
  dragDistance = 0
  activePointers.clear()
  lastPinchDist = 0
}

function resetMediaLoadState() {
  const item = currentItem.value
  imgError.value = false
  naturalWidth.value = 0
  naturalHeight.value = 0
  imgLoading.value = item?.kind === 'image'
}

function scrollActiveThumbIntoView() {
  nextTick(() => {
    const strip = thumbStripRef.value
    if (!strip) return
    const activeEl = strip.querySelector<HTMLElement>('[data-active="true"]')
    activeEl?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  })
}

function close() {
  stopVideoPlayback()
  clearHudTimer()
  hudVisible.value = false
  isDragging.value = false
  dragPointerId = null
  activePointers.clear()
  emit('update:open', false)
  emit('close')
}

const { zIndex } = useOverlayStack(() => props.open, close)

function getStageRect(): DOMRect | null {
  return stageRef.value?.getBoundingClientRect() ?? null
}

function getContentBaseSize(): { w: number; h: number } {
  const img = imgRef.value
  if (img && img.offsetWidth > 0 && img.offsetHeight > 0) {
    return { w: img.offsetWidth, h: img.offsetHeight }
  }
  const rect = getStageRect()
  return {
    w: Math.max(1, (rect?.width ?? window.innerWidth) * 0.6),
    h: Math.max(1, (rect?.height ?? window.innerHeight) * 0.6)
  }
}

function applyClampedPan(nextTx: number, nextTy: number, nextScale: number) {
  const rect = getStageRect()
  if (!rect) {
    tx.value = nextTx
    ty.value = nextTy
    return
  }
  const base = getContentBaseSize()
  const clamped = clampPanOffset({
    tx: nextTx,
    ty: nextTy,
    scale: nextScale,
    stageW: rect.width,
    stageH: rect.height,
    contentW: base.w,
    contentH: base.h,
    rotateDeg: rotateDeg.value
  })
  tx.value = clamped.tx
  ty.value = clamped.ty
}

function zoomAtPoint(nextScaleRaw: number, mx: number, my: number, animate = false) {
  const nextScale = Math.min(LIGHTBOX_MAX_SCALE, Math.max(LIGHTBOX_MIN_SCALE, nextScaleRaw))
  const res = computeZoomToCursor({
    scale: scale.value,
    tx: tx.value,
    ty: ty.value,
    nextScale,
    mx,
    my
  })
  isAnimating.value = animate
  scale.value = res.scale
  applyClampedPan(res.tx, res.ty, res.scale)
  flashHud()
}

function zoomByFactor(factor: number) {
  if (currentItem.value?.kind !== 'image' || imgError.value) return
  zoomAtPoint(scale.value * factor, 0, 0, true)
}

function fitToScreen() {
  if (currentItem.value?.kind !== 'image') return
  isAnimating.value = true
  scale.value = 1
  tx.value = 0
  ty.value = 0
  flashHud()
}

function zoomToOriginalSize() {
  if (currentItem.value?.kind !== 'image' || imgError.value) return
  const img = imgRef.value
  const baseW = img?.offsetWidth || 0
  const natW = naturalWidth.value || img?.naturalWidth || 0
  if (baseW > 0 && natW > 0) {
    const targetScale = natW / baseW
    zoomAtPoint(targetScale, 0, 0, true)
  } else {
    zoomAtPoint(2, 0, 0, true)
  }
}

function rotateBy(deltaDeg: number) {
  if (currentItem.value?.kind !== 'image') return
  isAnimating.value = true
  rotateDeg.value += deltaDeg
  applyClampedPan(tx.value, ty.value, scale.value)
}

function goToIndex(targetIdx: number) {
  if (!props.items.length) return
  const total = props.items.length
  const next = ((targetIdx % total) + total) % total
  if (next === currentIndex.value) return
  stopVideoPlayback()
  currentIndex.value = next
  resetTransform(false)
  resetMediaLoadState()
  scrollActiveThumbIntoView()
}

function prevItem() {
  goToIndex(currentIndex.value - 1)
}

function nextItem() {
  goToIndex(currentIndex.value + 1)
}

function onImageLoad(e: Event) {
  const img = e.target as HTMLImageElement | null
  imgLoading.value = false
  imgError.value = false
  if (img) {
    naturalWidth.value = img.naturalWidth || 0
    naturalHeight.value = img.naturalHeight || 0
  }
}

function onImageError() {
  imgLoading.value = false
  imgError.value = true
}

function onStageWheel(e: WheelEvent) {
  if (currentItem.value?.kind !== 'image' || imgError.value) return
  const rect = getStageRect()
  if (!rect) return
  const mx = e.clientX - (rect.left + rect.width / 2)
  const my = e.clientY - (rect.top + rect.height / 2)
  const nextScale = computeWheelNextScale(scale.value, e.deltaY, e.deltaMode, e.ctrlKey)
  zoomAtPoint(nextScale, mx, my, false)
}

function isMediaElementTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return Boolean(target.closest('img, video, iframe, button, a'))
}

function updatePinchBaseline() {
  const pts = Array.from(activePointers.values())
  if (pts.length < 2) {
    lastPinchDist = 0
    return
  }
  const dx = pts[1].x - pts[0].x
  const dy = pts[1].y - pts[0].y
  lastPinchDist = Math.hypot(dx, dy)
  lastPinchMidX = (pts[0].x + pts[1].x) / 2
  lastPinchMidY = (pts[0].y + pts[1].y) / 2
}

function onStagePointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  const stage = stageRef.value
  if (!stage) return

  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  backdropPressEligible = !isMediaElementTarget(e.target) && activePointers.size === 1
  dragDistance = 0

  if (currentItem.value?.kind !== 'image' || imgError.value) return

  if (activePointers.size === 2) {
    // 切换为双指捏合缩放模式
    isDragging.value = false
    dragPointerId = null
    backdropPressEligible = false
    updatePinchBaseline()
    try {
      stage.setPointerCapture(e.pointerId)
    } catch {
      // 忽略
    }
    return
  }

  if (activePointers.size === 1) {
    dragPointerId = e.pointerId
    dragStartX = e.clientX
    dragStartY = e.clientY
    dragOriginTx = tx.value
    dragOriginTy = ty.value
    isAnimating.value = false
    isDragging.value = true
    try {
      stage.setPointerCapture(e.pointerId)
    } catch {
      // 忽略
    }
  }
}

function onStagePointerMove(e: PointerEvent) {
  if (!activePointers.has(e.pointerId)) return
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY })

  if (currentItem.value?.kind !== 'image' || imgError.value) return

  // 双指捏合缩放 + 平移
  if (activePointers.size >= 2) {
    const pts = Array.from(activePointers.values())
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
    const midX = (pts[0].x + pts[1].x) / 2
    const midY = (pts[0].y + pts[1].y) / 2
    const rect = getStageRect()

    if (lastPinchDist > 10 && dist > 10 && rect) {
      const ratio = dist / lastPinchDist
      const nextScale = Math.min(LIGHTBOX_MAX_SCALE, Math.max(LIGHTBOX_MIN_SCALE, scale.value * ratio))
      const mx = midX - (rect.left + rect.width / 2)
      const my = midY - (rect.top + rect.height / 2)
      const res = computeZoomToCursor({
        scale: scale.value,
        tx: tx.value + (midX - lastPinchMidX),
        ty: ty.value + (midY - lastPinchMidY),
        nextScale,
        mx,
        my
      })
      isAnimating.value = false
      scale.value = res.scale
      applyClampedPan(res.tx, res.ty, res.scale)
      flashHud()
    }
    lastPinchDist = dist
    lastPinchMidX = midX
    lastPinchMidY = midY
    dragDistance = 999
    return
  }

  // 单指 / 鼠标拖拽平移
  if (isDragging.value && dragPointerId === e.pointerId) {
    const dx = e.clientX - dragStartX
    const dy = e.clientY - dragStartY
    dragDistance = Math.max(dragDistance, Math.hypot(dx, dy))
    isAnimating.value = false
    applyClampedPan(dragOriginTx + dx, dragOriginTy + dy, scale.value)
  }
}

function releasePointer(e: PointerEvent, allowBackdropClose: boolean) {
  const stage = stageRef.value
  if (stage?.hasPointerCapture?.(e.pointerId)) {
    try {
      stage.releasePointerCapture(e.pointerId)
    } catch {
      // 忽略
    }
  }
  activePointers.delete(e.pointerId)

  if (activePointers.size === 1) {
    const [remainId, remainPt] = Array.from(activePointers.entries())[0]
    dragPointerId = remainId
    dragStartX = remainPt.x
    dragStartY = remainPt.y
    dragOriginTx = tx.value
    dragOriginTy = ty.value
    lastPinchDist = 0
    isDragging.value = currentItem.value?.kind === 'image' && !imgError.value
    return
  }

  const shouldCloseBackdrop =
    allowBackdropClose && backdropPressEligible && dragDistance < 4 && !isMediaElementTarget(e.target)

  if (dragPointerId === e.pointerId || activePointers.size === 0) {
    isDragging.value = false
    dragPointerId = null
    lastPinchDist = 0
  }
  backdropPressEligible = false

  if (shouldCloseBackdrop) {
    close()
  }
}

function onStagePointerUp(e: PointerEvent) {
  releasePointer(e, true)
}

function onStagePointerCancel(e: PointerEvent) {
  releasePointer(e, false)
}

function onImageDoubleClick(e: MouseEvent) {
  if (currentItem.value?.kind !== 'image' || imgError.value) return
  const rect = getStageRect()
  if (!rect) return
  const nearDefault = Math.abs(scale.value - 1) < 0.06 && Math.abs(tx.value) < 8 && Math.abs(ty.value) < 8
  if (nearDefault) {
    const mx = e.clientX - (rect.left + rect.width / 2)
    const my = e.clientY - (rect.top + rect.height / 2)
    zoomAtPoint(2.5, mx, my, true)
  } else {
    isAnimating.value = true
    scale.value = 1
    tx.value = 0
    ty.value = 0
    flashHud()
  }
}

async function handleDownload() {
  const item = currentItem.value
  if (!item || downloading.value) return
  downloading.value = true
  try {
    const resp = await fetch(item.url)
    if (!resp.ok) throw new Error('download failed')
    const blob = await resp.blob()
    const blobUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = item.fileName || 'attachment'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500)
  } catch {
    window.open(item.url, '_blank', 'noopener')
  } finally {
    downloading.value = false
  }
}

function isEditableFocused(): boolean {
  const el = document.activeElement as HTMLElement | null
  if (!el) return false
  const tag = el.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable
}

function onWindowKeydown(e: KeyboardEvent) {
  if (!props.open || isEditableFocused()) return
  if (e.key === 'ArrowLeft') {
    if (hasMultiple.value) {
      e.preventDefault()
      prevItem()
    }
  } else if (e.key === 'ArrowRight') {
    if (hasMultiple.value) {
      e.preventDefault()
      nextItem()
    }
  } else if (e.key === '+' || e.key === '=') {
    if (currentItem.value?.kind === 'image') {
      e.preventDefault()
      zoomByFactor(1.25)
    }
  } else if (e.key === '-' || e.key === '_') {
    if (currentItem.value?.kind === 'image') {
      e.preventDefault()
      zoomByFactor(1 / 1.25)
    }
  } else if (e.key === '0') {
    if (currentItem.value?.kind === 'image') {
      e.preventDefault()
      resetTransform(true)
      flashHud()
    }
  } else if (e.key === 'r' || e.key === 'R') {
    if (currentItem.value?.kind === 'image') {
      e.preventDefault()
      rotateBy(90)
    }
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      const total = props.items.length
      currentIndex.value = total > 0 ? Math.min(Math.max(0, props.initialIndex), total - 1) : 0
      resetTransform(false)
      resetMediaLoadState()
      scrollActiveThumbIntoView()
      window.addEventListener('keydown', onWindowKeydown)
    } else {
      window.removeEventListener('keydown', onWindowKeydown)
      stopVideoPlayback()
      clearHudTimer()
      hudVisible.value = false
    }
  },
  { immediate: true }
)

watch(
  () => props.initialIndex,
  (idx) => {
    if (!props.open || !props.items.length) return
    const clamped = Math.min(Math.max(0, idx), props.items.length - 1)
    if (clamped !== currentIndex.value) {
      goToIndex(clamped)
    }
  }
)

watch(
  () => props.items.length,
  (len) => {
    if (!props.open) return
    if (len === 0) {
      close()
    } else if (currentIndex.value >= len) {
      currentIndex.value = len - 1
      resetTransform(false)
      resetMediaLoadState()
    }
  }
)

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onWindowKeydown)
  stopVideoPlayback()
  clearHudTimer()
})
</script>

<template>
  <Teleport to="body">
    <Transition name="fade-backdrop">
      <div
        v-if="open && currentItem"
        role="dialog"
        aria-modal="true"
        :aria-label="currentItem.fileName || title || '媒体预览'"
        :style="{ zIndex }"
        class="fixed inset-0 select-none overflow-hidden bg-[#12100e]/92 backdrop-blur-md"
      >
        <!-- 全屏互动舞台 -->
        <div
          ref="stageRef"
          class="absolute inset-0 flex touch-none items-center justify-center overflow-hidden"
          :class="
            currentItem.kind === 'image' && !imgError
              ? isDragging
                ? 'cursor-grabbing'
                : 'cursor-grab'
              : 'cursor-default'
          "
          @wheel.prevent.stop="onStageWheel"
          @touchmove.stop
          @pointerdown="onStagePointerDown"
          @pointermove="onStagePointerMove"
          @pointerup="onStagePointerUp"
          @pointercancel="onStagePointerCancel"
        >
          <!-- 图片模式 -->
          <template v-if="currentItem.kind === 'image'">
            <div
              v-if="imgLoading && !imgError"
              class="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <div class="flex items-center gap-2 rounded-full border border-white/12 bg-black/45 px-4 py-2 text-xs font-medium text-white/85 backdrop-blur-md">
                <Loader2 class="h-4 w-4 animate-spin text-amber-300" />
                正在加载高清原图…
              </div>
            </div>

            <div
              v-if="imgError"
              class="flex flex-col items-center gap-3 rounded-2xl border border-white/12 bg-white/8 px-8 py-6 text-center text-white/85 backdrop-blur-md"
              @pointerdown.stop
            >
              <AlertCircle class="h-8 w-8 text-rose-400" />
              <div class="text-sm font-semibold">图片加载失败或已失效</div>
              <a
                :href="currentItem.url"
                target="_blank"
                rel="noopener"
                class="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
              >
                <ExternalLink class="h-3.5 w-3.5" />
                在新窗口尝试打开
              </a>
            </div>

            <img
              v-else
              ref="imgRef"
              :key="currentItem.url"
              :src="currentItem.url"
              :alt="currentItem.fileName"
              draggable="false"
              :style="imageStyle"
              class="max-h-[82vh] max-w-[90vw] select-none rounded-sm object-contain shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
              @load="onImageLoad"
              @error="onImageError"
              @dblclick.stop="onImageDoubleClick"
            />
          </template>

          <!-- 视频模式 -->
          <video
            v-else-if="currentItem.kind === 'video'"
            ref="videoRef"
            :key="currentItem.url"
            :src="currentItem.url"
            controls
            autoplay
            playsinline
            class="max-h-[82vh] max-w-[90vw] rounded-2xl bg-black shadow-[0_24px_80px_rgba(0,0,0,0.65)] outline-none"
            @pointerdown.stop
          />

          <!-- PDF 文档预览 -->
          <iframe
            v-else-if="currentItem.kind === 'pdf'"
            :key="currentItem.url"
            :src="currentItem.url"
            :title="currentItem.fileName"
            class="h-[80vh] w-[90vw] max-w-5xl rounded-2xl border border-white/15 bg-white shadow-[0_24px_80px_rgba(0,0,0,0.6)]"
            @pointerdown.stop
          />
        </div>

        <!-- 缩放倍率 HUD 浮标 -->
        <Transition name="fade-backdrop">
          <div
            v-if="hudVisible && currentItem.kind === 'image'"
            class="pointer-events-none fixed left-1/2 top-20 z-30 -translate-x-1/2 rounded-full border border-white/15 bg-black/65 px-3.5 py-1 font-mono text-xs font-bold tracking-wide text-white shadow-lg backdrop-blur-md"
          >
            {{ scalePercent }}%
          </div>
        </Transition>

        <!-- 顶部悬浮工具栏 -->
        <header
          class="fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-4 bg-gradient-to-b from-black/72 via-black/40 to-transparent px-4 pb-6 pt-4 sm:px-6"
          @wheel.prevent.stop
          @pointerdown.stop
          @click.stop
        >
          <div class="flex min-w-0 items-center gap-3">
            <span
              class="shrink-0 rounded-full border border-white/18 bg-white/12 px-2.5 py-1 font-mono text-xs font-bold text-white backdrop-blur-md"
            >
              {{ currentIndex + 1 }} / {{ items.length }}
            </span>
            <div class="min-w-0">
              <div class="truncate text-sm font-bold text-white" :title="currentItem.fileName">
                {{ currentItem.fileName }}
              </div>
              <div class="mt-0.5 flex items-center gap-2 text-[11px] text-white/65">
                <span v-if="title" class="truncate">{{ title }}</span>
                <span v-if="title && (currentItem.sizeText || naturalWidth)">·</span>
                <span v-if="currentItem.sizeText">{{ currentItem.sizeText }}</span>
                <span v-if="currentItem.kind === 'image' && naturalWidth && naturalHeight" class="font-mono">
                  {{ naturalWidth }} × {{ naturalHeight }}
                </span>
              </div>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <a
              :href="currentItem.url"
              target="_blank"
              rel="noopener"
              class="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white/90 backdrop-blur-md transition hover:border-white/30 hover:bg-white/20"
              title="在新窗口打开"
            >
              <ExternalLink class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">新窗口打开</span>
            </a>
            <button
              type="button"
              :disabled="downloading"
              class="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white/90 backdrop-blur-md transition hover:border-white/30 hover:bg-white/20 disabled:opacity-50"
              title="下载文件"
              @click="handleDownload"
            >
              <Loader2 v-if="downloading" class="h-3.5 w-3.5 animate-spin" />
              <Download v-else class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">下载</span>
            </button>
            <button
              type="button"
              class="group flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/12 text-white backdrop-blur-md transition hover:border-rose-300/60 hover:bg-rose-500/80 active:scale-95"
              title="关闭预览 (ESC)"
              aria-label="关闭预览"
              @click="close"
            >
              <X class="h-4 w-4 transition-transform duration-200 group-hover:rotate-90" />
            </button>
          </div>
        </header>

        <!-- 左右切换按钮 -->
        <button
          v-if="hasMultiple"
          type="button"
          class="fixed left-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/18 bg-black/48 text-white/90 shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-black/72 active:scale-95 sm:left-5"
          title="上一张 (←)"
          aria-label="上一张"
          @wheel.prevent.stop
          @pointerdown.stop
          @click.stop="prevItem"
        >
          <ChevronLeft class="h-5 w-5" />
        </button>
        <button
          v-if="hasMultiple"
          type="button"
          class="fixed right-3 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/18 bg-black/48 text-white/90 shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-black/72 active:scale-95 sm:right-5"
          title="下一张 (→)"
          aria-label="下一张"
          @wheel.prevent.stop
          @pointerdown.stop
          @click.stop="nextItem"
        >
          <ChevronRight class="h-5 w-5" />
        </button>

        <!-- 底部悬浮控制坞 + 缩略图胶片条 -->
        <footer
          class="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2.5 bg-gradient-to-t from-black/76 via-black/38 to-transparent px-4 pb-4 pt-8"
          @wheel.stop
          @pointerdown.stop
          @click.stop
        >
          <!-- 图片操作工具栏 -->
          <div
            v-if="currentItem.kind === 'image' && !imgError"
            class="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-white/16 bg-[#1d1916]/82 px-2.5 py-1.5 text-white shadow-[0_14px_36px_rgba(0,0,0,0.45)] backdrop-blur-md"
          >
            <button
              type="button"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
              title="缩小 (-)"
              @click="zoomByFactor(1 / 1.25)"
            >
              <ZoomOut class="h-4 w-4" />
            </button>

            <button
              type="button"
              class="min-w-[54px] cursor-pointer rounded-full px-2 py-1 font-mono text-xs font-bold text-white/95 transition hover:bg-white/15"
              title="点击重置为适应屏幕 (0)"
              @click="fitToScreen"
            >
              {{ scalePercent }}%
            </button>

            <button
              type="button"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
              title="放大 (+)"
              @click="zoomByFactor(1.25)"
            >
              <ZoomIn class="h-4 w-4" />
            </button>

            <span class="mx-1 h-4 w-px bg-white/18" />

            <button
              type="button"
              class="flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
              title="适应屏幕 (0)"
              @click="fitToScreen"
            >
              <Minimize2 class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">适应</span>
            </button>
            <button
              type="button"
              class="flex h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
              title="原始尺寸 1:1"
              @click="zoomToOriginalSize"
            >
              <Maximize2 class="h-3.5 w-3.5" />
              <span>1:1</span>
            </button>

            <span class="mx-1 h-4 w-px bg-white/18" />

            <button
              type="button"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
              title="向左旋转 90°"
              @click="rotateBy(-90)"
            >
              <RotateCcw class="h-4 w-4" />
            </button>
            <button
              type="button"
              class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white active:scale-95"
              title="向右旋转 90° (R)"
              @click="rotateBy(90)"
            >
              <RotateCw class="h-4 w-4" />
            </button>
          </div>

          <div
            v-if="currentItem.kind === 'image' && !imgError"
            class="pointer-events-none hidden text-[11px] text-white/55 sm:block"
          >
            滚轮在鼠标位置缩放 · 按住随意拖动 · 双击放大 / 复位
          </div>

          <!-- 缩略图胶片条 -->
          <div
            v-if="hasMultiple"
            ref="thumbStripRef"
            data-overlay-scrollable
            class="pointer-events-auto flex max-w-[92vw] items-center gap-2 overflow-x-auto rounded-2xl border border-white/12 bg-black/52 px-2.5 py-2 backdrop-blur-md"
          >
            <button
              v-for="(item, idx) in items"
              :key="`${item.id ?? idx}-${item.url}`"
              type="button"
              :data-active="idx === currentIndex"
              class="relative h-12 w-14 shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition"
              :class="
                idx === currentIndex
                  ? 'border-amber-300 ring-2 ring-amber-300/35 opacity-100 scale-105'
                  : 'border-white/18 opacity-60 hover:opacity-95'
              "
              :title="item.fileName"
              @click="goToIndex(idx)"
            >
              <img
                v-if="item.kind === 'image'"
                :src="item.url"
                :alt="item.fileName"
                class="h-full w-full object-cover"
              />
              <div
                v-else-if="item.kind === 'video'"
                class="flex h-full w-full flex-col items-center justify-center bg-purple-950/75 text-purple-200"
              >
                <Film class="h-4 w-4" />
                <span class="mt-0.5 text-[9px] font-bold">视频</span>
              </div>
              <div
                v-else
                class="flex h-full w-full flex-col items-center justify-center bg-rose-950/75 text-rose-200"
              >
                <FileText class="h-4 w-4" />
                <span class="mt-0.5 text-[9px] font-bold">PDF</span>
              </div>
            </button>
          </div>
        </footer>
      </div>
    </Transition>
  </Teleport>
</template>
