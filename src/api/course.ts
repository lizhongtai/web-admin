import { http } from './request'
import type { CourseItem, PagedQuery, PagedResult } from '@/types/api'

export interface CourseStatDayLesson {
  scheduleId: number
  courseId: number
  courseName: string
  teacherId: number
  teacherName?: string | null
  teacherGender?: number
  startTime: string
  endTime: string
  status: number
  hours: number
  unitPrice: number
  amount: number
  studentCount: number
  studentNames: string[]
}

export interface CourseStatDay {
  date: string
  lessonCount: number
  completedCount: number
  hours: number
  amount: number
  lessons: CourseStatDayLesson[]
}

export interface CourseStatStudent {
  studentId: number
  studentNo?: string
  realName: string
  gender?: number
  avatarUrl?: string | null
  grade?: string | null
  schoolName?: string | null
  mobile?: string | null
  lessonCount: number
  completedCount: number
  hours: number
  amount: number
  estimatedAmount: number
  remainingHours: number
  lowHours: boolean
  courseNames: string[]
}

export interface CourseStatCourse {
  courseId: number
  courseName: string
  teacherId: number
  teacherName?: string | null
  teacherGender?: number
  unitPrice: number
  lessonCount: number
  hours: number
  amount: number
  studentCount: number
}

export interface CourseStatistics {
  from: string
  to: string
  completedAmount: number
  estimatedAmount: number
  totalHours: number
  completedHours: number
  upcomingHours: number
  teachingDays: number
  totalLessons: number
  completedLessons: number
  upcomingLessons: number
  cancelledLessons: number
  avgUnitPrice: number
  attendanceRate: number
  lowHoursStudentCount: number
  days: CourseStatDay[]
  students: CourseStatStudent[]
  courses: CourseStatCourse[]
}

export function getCourses(params: PagedQuery & { status?: number; teacherId?: number; teacherIds?: string }) {
  return http.get<PagedResult<CourseItem>>('/api/courses', params as Record<string, unknown>)
}

export function getCourseOptions() {
  return http.get<
    Array<{
      id: number
      courseName: string
      durationMinutes: number
      location?: string
      teacherId?: number
      teacherName?: string
      teacherIds?: number[]
      teachers?: Array<{ teacherId: number; teacherName: string; isPrimary?: boolean }>
    }>
  >('/api/courses/options')
}

export function getCourseStatistics(params: { from?: string; to?: string; teacherId?: number; teacherIds?: string }) {
  return http.get<CourseStatistics>('/api/courses/statistics', params as Record<string, unknown>)
}

export function getCourse(id: number) {
  return http.get<CourseItem>(`/api/courses/${id}`)
}

export function createCourse(data: Record<string, unknown>) {
  return http.post<number>('/api/courses', data)
}

export function updateCourse(id: number, data: Record<string, unknown>) {
  return http.put<number>(`/api/courses/${id}`, data)
}

export function deleteCourse(id: number) {
  return http.del<boolean>(`/api/courses/${id}`)
}

/**
 * 把学生加入课程（课程-学员关系 `CRS_COURSE_STUDENT`）。
 *
 * 加入后：小程序「新建排课」在该老师名下就能选到这个学生
 * （`/api/students/options` 对老师只返回自己课程里的学生）。
 * `openAccount=true` 且 `totalHours>0` 时会同时开通课时账户（`EDU_STUDENT_COURSE_ACCOUNT`）。
 */
export function addCourseStudent(
  id: number,
  data: { studentId: number; openAccount?: boolean; totalHours?: number; startDate?: string; remark?: string }
) {
  return http.post<boolean>(`/api/courses/${id}/students`, data)
}

/** 把学生移出课程（软删除关系；**不会**删除该学生的课时账户） */
export function removeCourseStudent(id: number, studentId: number) {
  return http.del<boolean>(`/api/courses/${id}/students/${studentId}`)
}
