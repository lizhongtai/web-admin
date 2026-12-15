import { http } from './request'
import type {
  KnowledgeMastery,
  ReportTrendPoint,
  StudentReport,
  TeacherReport,
  TenantReport
} from '@/types/api'

export interface ReportPeriodParams {
  periodType?: number
  from?: string
  to?: string
}

/* ========== 学生报告（doc 16） ========== */

export function getStudentReport(studentId: number, params: ReportPeriodParams = {}) {
  return http.get<StudentReport>(`/api/reports/students/${studentId}/overview`, params as Record<string, unknown>)
}

export function getStudentAttendanceReport(studentId: number, params: ReportPeriodParams = {}) {
  return http.get<Array<Record<string, unknown>>>(`/api/reports/students/${studentId}/attendance`, params as Record<string, unknown>)
}

export function getStudentHomeworkReport(studentId: number, params: ReportPeriodParams = {}) {
  return http.get<Array<Record<string, unknown>>>(`/api/reports/students/${studentId}/homework`, params as Record<string, unknown>)
}

export function getStudentKnowledge(studentId: number) {
  return http.get<KnowledgeMastery[]>(`/api/reports/students/${studentId}/knowledge`)
}

export function getStudentTrend(studentId: number, from: string, to: string) {
  return http.get<ReportTrendPoint[]>(`/api/reports/students/${studentId}/trend`, { from, to })
}

export function generateStudentReport(studentId: number, periodType = 2) {
  return http.post<{ reportId: number; generatedTime: string }>(
    `/api/reports/students/${studentId}/generate?periodType=${periodType}`
  )
}

/* ========== 老师报告 ========== */

export function getTeacherReport(teacherId: number, params: ReportPeriodParams = {}) {
  return http.get<TeacherReport>(`/api/reports/teachers/${teacherId}/overview`, params as Record<string, unknown>)
}

export function getTeacherStudents(teacherId: number, params: ReportPeriodParams = {}) {
  return http.get<Array<Record<string, unknown>>>(`/api/reports/teachers/${teacherId}/students`, params as Record<string, unknown>)
}

export function getTeacherAttendanceReport(teacherId: number, params: ReportPeriodParams = {}) {
  return http.get<Array<Record<string, unknown>>>(`/api/reports/teachers/${teacherId}/attendance`, params as Record<string, unknown>)
}

export function getTeacherHomeworkReport(teacherId: number, params: ReportPeriodParams = {}) {
  return http.get<Array<Record<string, unknown>>>(`/api/reports/teachers/${teacherId}/homework`, params as Record<string, unknown>)
}

/* ========== 机构报告 ========== */

export function getTenantReport(params: ReportPeriodParams = {}) {
  return http.get<TenantReport>('/api/reports/tenant/overview', params as Record<string, unknown>)
}

export function getTenantCourseReport(params: ReportPeriodParams = {}) {
  return http.get<Array<Record<string, unknown>>>('/api/reports/tenant/course', params as Record<string, unknown>)
}

export function getTenantAttendanceReport(params: ReportPeriodParams = {}) {
  return http.get<Array<Record<string, unknown>>>('/api/reports/tenant/attendance', params as Record<string, unknown>)
}

export function getTenantHomeworkReport(params: ReportPeriodParams = {}) {
  return http.get<Array<Record<string, unknown>>>('/api/reports/tenant/homework', params as Record<string, unknown>)
}
