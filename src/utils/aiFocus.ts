import type { RouteLocationNormalized, Router } from 'vue-router'
import type { AiTodo } from '@/api/ai'

/**
 * AI 待办卡「去处理」的定位交接包。
 * query 里那份 JSON 是瞬时的：页面认领后由布局统一抹掉，刷新不能重放一次跳转。
 */
export interface AiFocus {
  action: string
  title: string
  anchor: string
  /** 后端解析出来的业务主键（schedule / homework / …），空就是定位不到那一条 */
  ids: Record<string, string>
  /** 英文规范键，给页面做匹配和预填用 */
  params: Record<string, string>
  /** 中文标签，给人看的那一份 —— 翻译表只在后端存在，前端不再抄一份 */
  fields: Record<string, string>
  from: string
  to: string
}

export const AI_FOCUS_KEY = 'ai'

/** 什么都不用带时就不挂参数，别每次跳转都拖一坨空对象进地址栏 */
export function buildFocusQuery(todo: AiTodo): Record<string, string> {
  const ids = todo.ids ?? {}
  const params = todo.params ?? {}
  const fields = todo.fields ?? {}
  const anchor = todo.anchor ?? ''
  const from = todo.from ?? ''
  const to = todo.to ?? ''

  if (!anchor && !from && !to && !Object.keys(ids).length && !Object.keys(params).length) {
    return {}
  }

  return {
    [AI_FOCUS_KEY]: JSON.stringify({
      action: todo.action,
      title: todo.title,
      anchor,
      ids,
      params,
      fields,
      from,
      to
    })
  }
}

/** 坏 JSON 只当没带参数：地址栏可能被用户自己改过，不能让整页崩在这里 */
export function readAiFocus(route: RouteLocationNormalized): AiFocus | null {
  const raw = typeof route.query[AI_FOCUS_KEY] === 'string' ? route.query[AI_FOCUS_KEY] : ''
  if (!raw) return null

  let parsed: Partial<AiFocus>
  try {
    parsed = JSON.parse(raw) as Partial<AiFocus>
  } catch {
    console.warn(`[ai-focus] 交接参数解析失败，已忽略：${raw.slice(0, 120)}`)
    return null
  }

  return {
    action: parsed.action ?? '',
    title: parsed.title ?? '',
    anchor: parsed.anchor ?? '',
    ids: parsed.ids ?? {},
    params: parsed.params ?? {},
    fields: parsed.fields ?? {},
    from: parsed.from ?? '',
    to: parsed.to ?? ''
  }
}

/**
 * 页面真的处理了这份交接，就来这里认领 —— 认领这个动作就是把地址栏参数抹掉。
 * 参数没了，布局稍后检查时自然不再重复出声；
 * 只读了一眼却什么都没做的页面不许调用：参数留着，让布局把话说明白。
 */
export function claimAiFocus(route: RouteLocationNormalized, router: Router): void {
  if (typeof route.query[AI_FOCUS_KEY] !== 'string') return
  const nextQuery = { ...route.query }
  delete nextQuery[AI_FOCUS_KEY]
  void router.replace({ path: route.path, query: nextQuery })
}

/** 交接提示的正文：只说后端确实知道的那几项，说不清的宁可不说 */
export function describeAiFocus(focus: AiFocus): string {
  const bits = Object.values(focus.fields).filter(Boolean).slice(0, 3)
  if (focus.from) {
    bits.push(focus.to && focus.to !== focus.from ? `${focus.from} ~ ${focus.to}` : focus.from)
  }
  return bits.join(' · ')
}
