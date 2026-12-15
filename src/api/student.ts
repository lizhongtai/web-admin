import { http } from './request'
import type { PagedQuery, PagedResult, StudentItem } from '@/types/api'

export function getStudents(params: PagedQuery & { courseId?: number; grade?: string; status?: number }) {
  return http.get<PagedResult<StudentItem>>('/api/students', params as Record<string, unknown>)
}

export function getStudentOptions(keyword?: string) {
  return http.get<Array<{ id: number; studentNo: string; realName: string; gender?: number }>>('/api/students/options', { keyword })
}

export function createStudent(data: Record<string, unknown>) {
  return http.post<number>('/api/students', data)
}

export function updateStudent(id: number, data: Record<string, unknown>) {
  return http.put<number>(`/api/students/${id}`, data)
}

export function deleteStudent(id: number) {
  return http.del<boolean>(`/api/students/${id}`)
}

/**
 * 学生档案绑定微信（doc 23）。
 *
 * code 是小程序 `uni.login` 得到的登录凭证：后端用它换 OpenId，据此创建/复用一个
 * 「学生」类型的登录账号（`SYS_USER`），再回填到学生档案（`BIZ_STUDENT.UserId`）。
 * 因此绑定后该学生就会出现在「系统 → 用户管理」里（用户类型：学生）。
 */
export function bindStudentWechat(id: number, code: string) {
  return http.post<boolean>(`/api/students/${id}/bind-wechat`, { code })
}
