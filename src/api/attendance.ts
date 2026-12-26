import { http } from './request'
import type { AttendanceItem } from '@/types/api'

export function getScheduleAttendance(scheduleId: number) {
  return http.get<AttendanceItem[]>(`/api/attendance/schedule/${scheduleId}`)
}

export function signIn(data: { scheduleId: number; studentId?: number; status?: number; signInTime?: string }) {
  return http.post<AttendanceItem>('/api/attendance/sign-in', data)
}

export function signOut(data: { scheduleId: number; studentId?: number }) {
  return http.post<AttendanceItem>('/api/attendance/sign-out', data)
}

export function updateAttendance(id: number, data: { status: number; remark?: string; reason?: string; signInTime?: string }) {
  return http.put<AttendanceItem>(`/api/attendance/${id}`, data)
}

export function getStatistics(params: { studentId?: number; from?: string; to?: string }) {
  return http.get<Array<Record<string, unknown>>>('/api/attendance/statistics', params as Record<string, unknown>)
}

/* ================= 二维码签到（doc 7.5） ================= */

export function createQrCode(data: { scheduleId: number; expireSeconds?: number; maxUseCount?: number }) {
  return http.post<{
    id: number
    scheduleId: number
    token: string
    expireTime: string
    maxUseCount: number
    usedCount: number
    status: number
    qrText: string
  }>('/api/attendance/qrcode', data)
}

export function resolveQrCode(token: string) {
  return http.post<{
    qrCodeId: number
    scheduleId: number
    courseName: string
    teacherName: string
    startTime: string
    endTime: string
    location?: string
    studentId: number
    studentName: string
    canSign: boolean
    message: string
    usedCount: number
  }>('/api/attendance/qrcode/resolve', { token })
}

export function signByQrCode(token: string) {
  return http.post<AttendanceItem>('/api/attendance/qrcode/sign', { token })
}

export function disableQrCode(qrCodeId: number) {
  return http.post<boolean>('/api/attendance/qrcode/disable', { qrCodeId })
}

export function getQrCode(id: number) {
  return http.get<{ id: number; token: string; expireTime: string; status: number; qrText: string }>(`/api/attendance/qrcode/${id}`)
}
