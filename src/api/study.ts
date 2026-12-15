import { http } from './request'
import type { PagedQuery, PagedResult } from '@/types/api'

export interface StudyRecordItem {
  id: number
  studentId: number
  studentName?: string
  scheduleId?: number
  summary?: string
  performance?: string
  weakness?: string
  nextPlan?: string
  courseName?: string
  scheduleStartTime?: string
  scheduleEndTime?: string
  rating: number
  hasFlower?: boolean
  createdTime: string
}

export interface StudyTagItem {
  id: number
  name: string
  type: number
}

export interface WrongQuestionItem {
  id: number
  studentId: number
  studentName?: string
  subject?: string
  title: string
  content?: string
  analysis?: string
  mastered?: boolean
  createdTime: string
}

/** 学习记录（课后反馈评语 + 评分）分页 */
export function getStudyRecords(params: PagedQuery & { studentId?: number; scheduleId?: number }) {
  return http.get<PagedResult<StudyRecordItem>>('/api/study-records', params as Record<string, unknown>)
}

export function getStudyRecord(id: number) {
  return http.get<StudyRecordItem>(`/api/study-records/${id}`)
}

/** 为某个学生写课后反馈：评分（1~5 星）+ 评语四段 */
export function createStudyRecord(data: {
  studentId: number
  scheduleId?: number
  rating: number
  hasFlower?: boolean
  summary?: string
  performance?: string
  weakness?: string
  nextPlan?: string
}) {
  return http.post<number>('/api/study-records', data)
}

/** 修改已有反馈 */
export function updateStudyRecord(
  id: number,
  data: {
    studentId: number
    scheduleId?: number
    rating: number
    hasFlower?: boolean
    summary?: string
    performance?: string
    weakness?: string
    nextPlan?: string
  }
) {
  return http.put<number>(`/api/study-records/${id}`, data)
}

/** 按课次批量/快速提交课堂记录 */
export function createClassRecord(scheduleId: number, data: Record<string, unknown>) {
  return http.post<number>(`/api/study-records/class-record/${scheduleId}`, data)
}

export function getStudyTags() {
  return http.get<StudyTagItem[]>('/api/study-records/tags')
}

export function createStudyTag(data: { name: string; type: number }) {
  return http.post<number>('/api/study-records/tags', data)
}

export function getWrongQuestions(params: PagedQuery & { studentId?: number; subject?: string }) {
  return http.get<PagedResult<WrongQuestionItem>>('/api/wrong-questions', params as Record<string, unknown>)
}

export function createWrongQuestion(data: Record<string, unknown>) {
  return http.post<number>('/api/wrong-questions', data)
}

export function updateWrongQuestion(id: number, data: Record<string, unknown>) {
  return http.put<number>(`/api/wrong-questions/${id}`, data)
}

export function deleteWrongQuestion(id: number) {
  return http.del<boolean>(`/api/wrong-questions/${id}`)
}
