import { http } from './request'
import type { HomeworkItem, PagedQuery, PagedResult } from '@/types/api'

export interface HomeworkFileDto {
  id: number
  fileName: string
  fileUrl?: string
  viewUrl?: string
  mimeType?: string
  size?: number
}

export interface HomeworkSubmissionItem {
  id: number
  submissionId?: number
  homeworkStudentId: number
  studentId: number
  studentName: string
  content?: string
  submitTime?: string
  status: number
  score?: number | null
  isLate?: boolean
  comment?: string
  signatureData?: string
  hasFlower?: boolean
  isOffline?: boolean
  teacherName?: string
  reviewedTime?: string
  files?: HomeworkFileDto[]
  [key: string]: unknown
}

export interface HomeworkDetailItem extends HomeworkItem {
  content?: string
  maxScore?: number
  scoreEnabled?: boolean
  files?: HomeworkFileDto[]
  students?: Array<{ studentId: number; realName: string; status: number }>
}

export function getHomeworks(params: PagedQuery & { courseId?: number; status?: number }) {
  return http.get<PagedResult<HomeworkItem>>('/api/homeworks', params as Record<string, unknown>)
}

export function getHomework(id: number) {
  return http.get<HomeworkDetailItem>(`/api/homeworks/${id}`)
}

export function createHomework(data: Record<string, unknown>) {
  return http.post<number>('/api/homeworks', data)
}

export function updateHomework(id: number, data: Record<string, unknown>) {
  return http.put<number>(`/api/homeworks/${id}`, data)
}

export function assignHomework(id: number, data: { studentIds: number[]; deadline?: string }) {
  return http.post<number>(`/api/homeworks/${id}/assign`, data)
}

export function getSubmissions(id: number) {
  return http.get<HomeworkSubmissionItem[]>(`/api/homeworks/${id}/submissions`)
}

export function reviewSubmission(
  submissionId: number,
  data: { score?: number; comment?: string; signatureData?: string; hasFlower?: boolean; offlineSubmitted?: boolean }
) {
  return http.post<boolean>(`/api/homeworks/submissions/${submissionId}/review`, data)
}

export function reviewStudentHomework(
  homeworkId: number,
  studentId: number,
  data: { score?: number; comment?: string; signatureData?: string; hasFlower?: boolean; offlineSubmitted?: boolean }
) {
  return http.post<number>(`/api/homeworks/${homeworkId}/students/${studentId}/review`, data)
}

/** 删除作业（老师本人或管理员）：整链软删 */
export function deleteHomework(id: number) {
  return http.del<boolean>(`/api/homeworks/${id}`)
}
