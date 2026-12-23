export type BadgeTone = 'neutral' | 'accent' | 'red' | 'green' | 'blue' | 'yellow' | 'dashed'

export interface DictItem {
  label: string
  tone: BadgeTone
}

export const SCHEDULE_STATUS_MAP: Record<number, DictItem> = {
  1: { label: '已排课', tone: 'blue' },
  2: { label: '进行中', tone: 'yellow' },
  3: { label: '已完成', tone: 'green' },
  4: { label: '已取消', tone: 'neutral' },
  5: { label: '已调课', tone: 'accent' }
}

export const ATTENDANCE_STATUS_MAP: Record<number, DictItem> = {
  0: { label: '未签到', tone: 'neutral' },
  1: { label: '已签到', tone: 'green' },
  2: { label: '迟到', tone: 'yellow' },
  3: { label: '请假', tone: 'blue' },
  4: { label: '缺勤', tone: 'red' }
}

export const SIGN_IN_TYPE_MAP: Record<number, DictItem> = {
  1: { label: '老师签到', tone: 'yellow' },
  2: { label: '学生扫码', tone: 'green' },
  3: { label: '学生自助', tone: 'neutral' },
  4: { label: '家长扫码', tone: 'blue' }
}

export const ROLE_NAME_MAP: Record<string, string> = {
  SUPER_ADMIN: '超级管理员',
  TENANT_ADMIN: '机构管理员',
  TEACHER: '任课老师',
  STUDENT: '学生',
  PARENT: '家长'
}

export function getScheduleStatus(status?: number): DictItem {
  return SCHEDULE_STATUS_MAP[status ?? 0] ?? { label: '未知', tone: 'neutral' }
}

export function getAttendanceStatus(status?: number): DictItem {
  return ATTENDANCE_STATUS_MAP[status ?? 0] ?? { label: '未知', tone: 'neutral' }
}

export function getSignInType(type?: number, fallbackName?: string): DictItem | null {
  if (type && SIGN_IN_TYPE_MAP[type]) {
    const item = SIGN_IN_TYPE_MAP[type]
    return fallbackName ? { ...item, label: fallbackName } : item
  }
  if (fallbackName) {
    return { label: fallbackName, tone: 'neutral' }
  }
  return null
}
