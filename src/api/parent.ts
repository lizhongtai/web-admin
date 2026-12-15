import { http } from './request'
import type { PagedQuery, PagedResult, ParentItem } from '@/types/api'

export function getParents(params: PagedQuery) {
  return http.get<PagedResult<ParentItem>>('/api/parents', params as Record<string, unknown>)
}

export function createParent(data: { realName: string; mobile?: string; relationDefault?: string; studentIds?: number[] }) {
  return http.post<number>('/api/parents', data)
}

/** 编辑家长资料 */
export function updateParent(id: number, data: { realName: string; mobile?: string; relationDefault?: string }) {
  return http.put<number>(`/api/parents/${id}`, data)
}

/** 删除家长（亲子绑定关系一并解绑） */
export function deleteParent(id: number) {
  return http.del<boolean>(`/api/parents/${id}`)
}

export function bindStudent(parentId: number, data: { studentId: number; relation: string; isDefault?: boolean }) {
  return http.post<boolean>(`/api/parents/${parentId}/students`, data)
}

export function unbindStudent(parentId: number, studentId: number) {
  return http.del<boolean>(`/api/parents/${parentId}/students/${studentId}`)
}

export interface ParentBoundStudent {
  studentId: number
  realName: string
  studentNo?: string
  gender?: number | null
  avatarUrl?: string | null
  grade?: string
  schoolName?: string
  mobile?: string
  relation: string
  isDefault: boolean
}

/** 获取家长当前已绑定的孩子列表 */
export function getParentStudents(parentId: number) {
  return http.get<ParentBoundStudent[]>(`/api/parents/${parentId}/students`)
}
