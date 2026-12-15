import { http } from './request'
import type { PagedQuery, PagedResult } from '@/types/api'

export interface ExportRequest {
  businessType?: string
  from?: string
  to?: string
  studentId?: number
  courseId?: number
}

export interface ExportTaskItem {
  id: number
  businessType: string
  status: number
  fileName?: string
  fileUrl?: string
  rowCount: number
  finishedTime?: string
  errorMessage?: string
  createdTime: string
}

/** 异步导出：提交任务 → Hangfire 生成文件 → 消息中心通知（doc 18） */
export function requestAttendanceExport(data: ExportRequest) {
  return http.post<number>('/api/export/attendance', data)
}

export function requestHomeworkExport(data: ExportRequest) {
  return http.post<number>('/api/export/homework', data)
}

export function getExportTasks(params: PagedQuery) {
  return http.get<PagedResult<ExportTaskItem>>('/api/export/tasks', params as Record<string, unknown>)
}

export function getExportTask(id: number) {
  return http.get<ExportTaskItem>(`/api/export/tasks/${id}`)
}
