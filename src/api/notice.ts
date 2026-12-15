import { http } from './request'
import type {
  NoticeAudienceOption,
  NoticeItem,
  PagedQuery,
  PagedResult,
  PublishNoticePayload
} from '@/types/api'

/** 发布弹窗的可见范围选项（含当前登录人是否有权投递各角色） */
export function getNoticeAudienceOptions() {
  return http.get<NoticeAudienceOption[]>('/api/notices/audience-options')
}

/** 我的通知列表（按当前账号角色过滤，学生 / 家长 / 老师都能取） */
export function getMyNotices(params: PagedQuery & { targetRole?: string }) {
  return http.get<PagedResult<NoticeItem>>('/api/notices', params as Record<string, unknown>)
}

/** 管理端通知列表（管理员全量，老师仅自己发布的） */
export function getManageNotices(params: PagedQuery & { targetRole?: string; mineOnly?: boolean }) {
  return http.get<PagedResult<NoticeItem>>('/api/notices/manage', params as Record<string, unknown>)
}

/** 通知详情（富文本正文） */
export function getNotice(id: number) {
  return http.get<NoticeItem>(`/api/notices/${id}`)
}

/** 发布通知 */
export function publishNotice(payload: PublishNoticePayload) {
  return http.post<number>('/api/notices', payload)
}

/** 撤回通知 */
export function revokeNotice(id: number) {
  return http.del<boolean>(`/api/notices/${id}`)
}

/** 置顶 / 取消置顶（发布之后可反复改，各端列表顺序即时生效） */
export function setNoticeTop(id: number, isTop: boolean) {
  return http.put<boolean>(`/api/notices/${id}/top`, { isTop })
}
