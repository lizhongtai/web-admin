export type MediaKind = 'image' | 'video' | 'audio' | 'pdf' | 'doc'

export interface RawAttachmentLike {
  id?: number | string
  fileName?: string
  name?: string
  fileUrl?: string
  viewUrl?: string
  url?: string
  mimeType?: string
  contentType?: string
  size?: number
  fileSize?: number
}

export interface MediaPreviewItem {
  id?: number | string
  url: string
  fileName: string
  kind: MediaKind
  mimeType?: string
  size?: number
  sizeText: string
}

export interface GroupedSubmissionMedia {
  visuals: MediaPreviewItem[]
  audios: MediaPreviewItem[]
  docs: MediaPreviewItem[]
  all: MediaPreviewItem[]
}

export const LIGHTBOX_MIN_SCALE = 0.2
export const LIGHTBOX_MAX_SCALE = 12

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

function getDefaultBaseUrl(): string {
  try {
    const meta = import.meta as unknown as { env?: Record<string, string | undefined> }
    return meta?.env?.VITE_API_BASE || ''
  } catch {
    return ''
  }
}

/**
 * 解析附件可访问地址：
 * - 绝对 URL（http/https/data/blob）原样返回
 * - 相对根路径（/uploads/...）在配置了 baseUrl 时拼接前缀
 */
export function resolveFileUrl(rawUrl?: string, baseUrl?: string): string {
  const url = String(rawUrl ?? '').trim()
  if (!url) return ''
  if (/^(https?:|data:|blob:)/i.test(url)) return url
  if (url.startsWith('/')) {
    const base = (baseUrl !== undefined ? baseUrl : getDefaultBaseUrl()).trim().replace(/\/+$/, '')
    return base ? `${base}${url}` : url
  }
  return url
}

function stripUrlQueryAndHash(url?: string): string {
  if (!url) return ''
  return url.split('#')[0].split('?')[0]
}

/**
 * 识别附件媒体类型（与 mini-program/utils/hw-media.js 保持一致，并细化 pdf）
 */
export function detectMediaKind(mimeType?: string, fileName?: string, url?: string): MediaKind {
  const mime = String(mimeType ?? '').trim().toLowerCase()
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  if (mime === 'application/pdf') return 'pdf'

  const candidates = [String(fileName ?? '').trim().toLowerCase(), stripUrlQueryAndHash(url).toLowerCase()]
  for (const s of candidates) {
    if (!s) continue
    if (/\.(png|jpe?g|gif|webp|bmp|svg|avif|heic|heif)$/.test(s)) return 'image'
    if (/\.(mp4|mov|m4v|webm|avi|mkv|3gp)$/.test(s)) return 'video'
    if (/\.(mp3|wav|m4a|aac|ogg|amr|flac|opus)$/.test(s)) return 'audio'
    if (/\.pdf$/.test(s)) return 'pdf'
  }
  return 'doc'
}

export function formatFileSize(bytes?: number): string {
  const n = Number(bytes) || 0
  if (n <= 0) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace(/\.0$/, '')} KB`
  return `${(n / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`
}

export function normalizeMediaItem(raw: RawAttachmentLike | null | undefined, fallbackName = '附件'): MediaPreviewItem | null {
  if (!raw) return null
  const url = resolveFileUrl(raw.viewUrl || raw.fileUrl || raw.url)
  if (!url) return null
  const mimeType = (raw.mimeType || raw.contentType || '').trim() || undefined
  const fileName = (raw.fileName || raw.name || '').trim() || fallbackName
  const size = Number(raw.size ?? raw.fileSize) || undefined
  return {
    id: raw.id,
    url,
    fileName,
    kind: detectMediaKind(mimeType, fileName, url),
    mimeType,
    size,
    sizeText: formatFileSize(size)
  }
}

export function groupSubmissionFiles(files?: RawAttachmentLike[] | null): GroupedSubmissionMedia {
  const visuals: MediaPreviewItem[] = []
  const audios: MediaPreviewItem[] = []
  const docs: MediaPreviewItem[] = []
  const all: MediaPreviewItem[] = []

  if (Array.isArray(files)) {
    files.forEach((raw, idx) => {
      const item = normalizeMediaItem(raw, `附件 ${idx + 1}`)
      if (!item) return
      all.push(item)
      if (item.kind === 'image' || item.kind === 'video') visuals.push(item)
      else if (item.kind === 'audio') audios.push(item)
      else docs.push(item)
    })
  }

  return { visuals, audios, docs, all }
}

/**
 * 计算单次滚轮/触控板捏合后的目标缩放倍率（指数步进，正负对称且顺滑）
 */
export function computeWheelNextScale(
  currentScale: number,
  deltaY: number,
  deltaMode = 0,
  ctrlKey = false,
  minScale = LIGHTBOX_MIN_SCALE,
  maxScale = LIGHTBOX_MAX_SCALE
): number {
  const dy = deltaMode === 1 ? deltaY * 32 : deltaMode === 2 ? deltaY * 400 : deltaY
  const clampedDy = Math.max(-240, Math.min(240, dy))
  const sensitivity = ctrlKey ? 0.008 : 0.0022
  const factor = Math.exp(-clampedDy * sensitivity)
  return clamp(currentScale * factor, minScale, maxScale)
}

/**
 * 以鼠标/双指中心点 (mx, my) 为不动点计算新平移量。
 * 约定坐标原点在舞台中心，CSS transform 顺序为：
 *   translate3d(tx, ty, 0) scale(scale) rotate(rotateDeg)
 *   transform-origin: center center
 * 因 translate 与 scale 位于 rotate 之外，该公式在任意旋转角度下均严格保持鼠标下方内容点静止。
 */
export function computeZoomToCursor(params: {
  scale: number
  tx: number
  ty: number
  nextScale: number
  mx: number
  my: number
}): { scale: number; tx: number; ty: number } {
  const { scale, tx, ty, nextScale, mx, my } = params
  if (scale <= 0 || Math.abs(nextScale - scale) < 1e-9) {
    return { scale, tx, ty }
  }
  const ratio = nextScale / scale
  return {
    scale: nextScale,
    tx: mx - (mx - tx) * ratio,
    ty: my - (my - ty) * ratio
  }
}

/**
 * 宽松防拖飞安全边界：允许任意缩放倍率（含 scale <= 1）自由拖动，
 * 同时确保图片至少有 minVisibleMargin 像素留在可视舞台内。
 */
export function clampPanOffset(params: {
  tx: number
  ty: number
  scale: number
  stageW: number
  stageH: number
  contentW: number
  contentH: number
  rotateDeg?: number
  minVisibleMargin?: number
}): { tx: number; ty: number } {
  const {
    tx,
    ty,
    scale,
    stageW,
    stageH,
    contentW,
    contentH,
    rotateDeg = 0,
    minVisibleMargin = 64
  } = params

  const normalizedRot = ((Math.abs(Math.round(rotateDeg)) % 180) + 180) % 180
  const isQuarterTurn = normalizedRot === 90
  const effW = isQuarterTurn ? contentH : contentW
  const effH = isQuarterTurn ? contentW : contentH

  const maxTx = Math.max(stageW * 0.48, (stageW + effW * scale) / 2 - minVisibleMargin)
  const maxTy = Math.max(stageH * 0.48, (stageH + effH * scale) / 2 - minVisibleMargin)

  return {
    tx: clamp(tx, -maxTx, maxTx),
    ty: clamp(ty, -maxTy, maxTy)
  }
}
