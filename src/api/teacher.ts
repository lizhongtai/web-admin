import { http } from './request'
import type { PagedQuery, PagedResult, TeacherDashboard, TeacherItem } from '@/types/api'

export function getTeachers(params: PagedQuery & { status?: number }) {
  return http.get<PagedResult<TeacherItem>>('/api/teachers', params as Record<string, unknown>)
}

/** 教师工作台聚合：侧栏「今日还剩几节课」与后续老师端概览共用同一份数据 */
export function getTeacherDashboard() {
  return http.get<TeacherDashboard>('/api/teacher/dashboard')
}

export function getTeacherOptions() {
  return http.get<TeacherItem[]>('/api/teachers/options')
}

export function createTeacher(data: Record<string, unknown>) {
  return http.post<number>('/api/teachers', data)
}

export function updateTeacher(id: number, data: Record<string, unknown>) {
  return http.put<number>(`/api/teachers/${id}`, data)
}

export function deleteTeacher(id: number) {
  return http.del<boolean>(`/api/teachers/${id}`)
}
