import { http } from './request'
import type { AdminDashboard, PagedResult, ScheduleItem, TrendPoint } from '@/types/api'

/** 管理后台首页聚合（doc 5 / doc 16） */
export function getDashboard() {
  return http.get<AdminDashboard>('/api/admin/dashboard')
}

export function getTodaySchedules() {
  return http.get<ScheduleItem[]>('/api/admin/dashboard/today-schedules')
}

export function getAttendanceTrend(days = 7) {
  return http.get<TrendPoint[]>('/api/admin/dashboard/attendance', { days })
}

export function getHomeworkStats(params: Record<string, unknown>) {
  return http.get<PagedResult<Record<string, unknown>>>('/api/admin/dashboard/homework', params)
}
