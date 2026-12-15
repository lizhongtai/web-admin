import { http } from './request'

export interface StudentPointSummary {
  studentId: number
  studentNo: string
  realName: string
  gender?: number
  avatarUrl?: string
  totalPoints: number
  feedbackPoints: number
  manualPoints: number
  redeemedPoints: number
  redeemedCount: number
  canRedeem: boolean
  progressPercent: number
  lastChangeTime?: string
  lastRemark?: string
}

export interface PointOverview {
  totalStudents: number
  redeemableCount: number
  totalPoints: number
  totalRedeemedCount: number
  redeemThreshold: number
  items: StudentPointSummary[]
}

export interface StudentPointRecord {
  id: number
  studentId: number
  studentName: string
  studentNo: string
  studentGender?: number
  sourceType: number
  sourceTypeName: string
  points: number
  balanceAfter: number
  remark?: string
  signatureUrl?: string
  operatorName: string
  scheduleId?: number
  courseName?: string
  subject?: string
  scheduleNo?: string
  lessonStartTime?: string
  lessonEndTime?: string
  teacherName?: string
  rating?: number
  createdTime: string
}

export interface StudentPointLedger {
  studentId: number
  studentNo: string
  realName: string
  gender?: number
  totalPoints: number
  canRedeem: boolean
  redeemThreshold: number
  redeemedCount: number
  total: number
  items: StudentPointRecord[]
}

export interface PagedPointRecords {
  total: number
  items: StudentPointRecord[]
}

export interface PointMutationResult {
  recordId: number
  totalPoints: number
  canRedeem: boolean
}

export const getPointOverview = (params?: { keyword?: string; onlyRedeemable?: boolean }) =>
  http.get<PointOverview>('/api/points/students', params)

export const getAllPointRecords = (params?: {
  studentId?: number
  sourceType?: number
  keyword?: string
  page?: number
  pageSize?: number
}) => http.get<PagedPointRecords>('/api/points/records', params)

export const getStudentPointRecords = (studentId: number, params?: { page?: number; pageSize?: number }) =>
  http.get<StudentPointLedger>(`/api/points/students/${studentId}/records`, params)

export const adjustStudentPoints = (payload: { studentId: number; points: number; remark: string }) =>
  http.post<PointMutationResult>('/api/points/adjust', payload)

export const redeemStudentGift = (payload: {
  studentId: number
  giftName?: string
  remark?: string
  signatureUrl: string
}) => http.post<PointMutationResult>('/api/points/redeem', payload)
