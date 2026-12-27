import { http } from './request'
import type {
  LeaveRequestItem,
  PagedQuery,
  PagedResult,
  RescheduleRecordItem,
  ScheduleDetailItem,
  ScheduleItem
} from '@/types/api'

export interface ScheduleQuery extends PagedQuery {
  from?: string
  to?: string
  courseId?: number
  studentId?: number
  studentIds?: string
  teacherId?: number
  teacherIds?: string
  status?: number
  desc?: boolean
}

export function getSchedules(params: ScheduleQuery) {
  return http.get<PagedResult<ScheduleItem>>('/api/schedules', params as Record<string, unknown>)
}

/** 今日排课（后端按本地自然日 00:00~次日 00:00 转 UTC 查询） */
export function getTodaySchedules() {
  return http.get<ScheduleItem[]>('/api/schedules/today')
}

export function getCalendar(
  from: string,
  to: string,
  options?: { teacherId?: number; teacherIds?: string; courseId?: number }
) {
  return http.get<Array<{ date: string; dateLabel: string; schedules: ScheduleItem[] }>>('/api/schedules/calendar', {
    from,
    to,
    teacherId: options?.teacherId,
    teacherIds: options?.teacherIds,
    courseId: options?.courseId
  })
}

export function getSchedule(id: number) {
  return http.get<ScheduleDetailItem>(`/api/schedules/${id}`)
}

/** 挪课记录（操作人 / 操作时间 / 挪课前后的排课信息） */
export function getRescheduleRecords(params: PagedQuery) {
  return http.get<PagedResult<RescheduleRecordItem>>('/api/schedules/reschedule-records', params as Record<string, unknown>)
}

export function createSchedule(data: {
  courseId: number
  teacherId?: number
  studentIds: number[]
  startTime: string
  endTime: string
  location?: string
  remark?: string
}) {
  return http.post<{ scheduleId: number; scheduleNo: string }>('/api/schedules', data)
}

export function updateSchedule(id: number, data: Record<string, unknown>) {
  return http.put<number>(`/api/schedules/${id}`, data)
}

export function cancelSchedule(id: number, reason: string) {
  return http.post<boolean>(`/api/schedules/${id}/cancel`, { reason })
}

/** 开始上课（doc 30.4）：待上课 → 进行中；开始后学生才能扫码/自助签到 */
export function startSchedule(id: number) {
  return http.post<boolean>(`/api/schedules/${id}/start`)
}

/** 结束上课：进行中 → 已完成；默认 markAbsent=true 为未签到学员补齐缺勤记录 */
export function completeSchedule(id: number, data: { markAbsent?: boolean; remark?: string } = { markAbsent: true }) {
  return http.post<boolean>(`/api/schedules/${id}/complete`, data)
}

export function reschedule(id: number, data: { newStartTime: string; newEndTime: string; location?: string; reason: string }) {
  return http.post<{ scheduleId: number; scheduleNo: string }>(`/api/schedules/${id}/reschedule`, data)
}

export function makeup(
  id: number,
  data: { studentId: number; newStartTime: string; newEndTime: string; reason?: string }
) {
  return http.post<{ scheduleId: number; scheduleNo: string }>(`/api/schedules/${id}/makeup`, data)
}

export function getLeaveRequests(params: PagedQuery & { status?: number }) {
  return http.get<PagedResult<LeaveRequestItem>>('/api/schedules/leave-requests', params as Record<string, unknown>)
}

export function approveLeave(requestId: number, data: { approved: boolean; approveRemark?: string }) {
  return http.post<boolean>(`/api/schedules/leave-requests/${requestId}/approve`, data)
}

export function getRules() {
  return http.get<Array<Record<string, unknown>>>('/api/schedules/rules')
}

export function saveRule(data: Record<string, unknown>) {
  return http.post<number>('/api/schedules/rules', data)
}

export function deleteRule(id: number) {
  return http.del<boolean>(`/api/schedules/rules/${id}`)
}

export function generateSchedules(params?: { days?: number }) {
  return http.post<number>('/api/schedules/generate', undefined, { params })
}
