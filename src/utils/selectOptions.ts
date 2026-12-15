import type { SelectOption } from '@/components/ui/JSelect.vue'
import type { JAvatarTone } from '@/components/ui/JAvatar.vue'

interface TeacherOptionLike {
  id: number | string
  realName: string
  teacherNo?: string | null
  gender?: number | null
}

interface StudentOptionLike {
  id: number | string
  realName: string
  studentNo?: string | null
  gender?: number | null
}

interface CourseOptionLike {
  id: number | string
  courseName: string
  courseNo?: string | null
  subject?: string | null
  teacherName?: string | null
}

export function genderAvatarTone(gender?: number | null, fallback: JAvatarTone = 'male'): JAvatarTone {
  if (Number(gender) === 2) return 'female'
  if (Number(gender) === 1) return 'male'
  return fallback
}

/** 统一老师下拉选项：姓名 + 工号 + 按性别区分头像色阶 */
export function toTeacherSelectOptions(list?: TeacherOptionLike[] | null): SelectOption[] {
  return (list ?? []).map((t) => ({
    label: t.realName,
    value: t.id,
    hint: t.teacherNo || '未编工号',
    avatarName: t.realName,
    avatarTone: genderAvatarTone(t.gender, 'male'),
    avatarFallback: '师'
  }))
}

/** 统一学生下拉选项：姓名 + 学号 + 按性别区分头像色阶 */
export function toStudentSelectOptions(list?: StudentOptionLike[] | null): SelectOption[] {
  return (list ?? []).map((s) => ({
    label: s.realName,
    value: s.id,
    hint: s.studentNo || undefined,
    avatarName: s.realName,
    avatarTone: genderAvatarTone(s.gender, 'sky'),
    avatarFallback: '学'
  }))
}

/** 统一课程下拉选项：课程名 + 编号/学科/主讲老师提示 */
export function toCourseSelectOptions(list?: CourseOptionLike[] | null): SelectOption[] {
  return (list ?? []).map((c) => {
    const meta = [c.courseNo, c.subject, c.teacherName].filter(Boolean).join(' · ')
    return {
      label: c.courseName,
      value: c.id,
      hint: meta || undefined,
      dotTone: 'accent'
    }
  })
}

export const COURSE_STATUS_OPTIONS: SelectOption[] = [
  { label: '正常开课', value: 1, dotTone: 'green' },
  { label: '已停课', value: 0, dotTone: 'neutral' }
]

export const STUDENT_STATUS_OPTIONS: SelectOption[] = [
  { label: '在读', value: 1, dotTone: 'green' },
  { label: '停读', value: 0, dotTone: 'neutral' }
]

export const TEACHER_STATUS_OPTIONS: SelectOption[] = [
  { label: '在职', value: 1, dotTone: 'green' },
  { label: '停用', value: 0, dotTone: 'red' }
]

export const NOTICE_ROLE_OPTIONS: SelectOption[] = [
  { label: '老师', value: 'TEACHER', dotTone: 'blue' },
  { label: '学生', value: 'STUDENT', dotTone: 'green' },
  { label: '家长', value: 'PARENT', dotTone: 'yellow' }
]

export const LOG_RESULT_OPTIONS: SelectOption[] = [
  { label: '成功', value: 'true', dotTone: 'green' },
  { label: '失败', value: 'false', dotTone: 'red' }
]

export const POINTS_SOURCE_OPTIONS: SelectOption[] = [
  { label: '课后反馈打分', value: 1, dotTone: 'blue' },
  { label: '手动加分', value: 2, dotTone: 'green' },
  { label: '手动减分', value: 3, dotTone: 'red' },
  { label: '兑换礼物', value: 4, dotTone: 'yellow' }
]

/** 家长/监护人头像色阶：女性长辈(母亲/奶奶/外婆/姑姑/阿姨)=蔷薇粉，男性长辈(父亲/爷爷/外公/叔叔/舅舅)=晴空蓝，监护人/其他=暖琥珀 */
export function parentRelationAvatarTone(relation?: string | null): JAvatarTone {
  const r = String(relation ?? '').trim()
  if (/(母|妈|奶|婆|姑|姨)/.test(r)) return 'female'
  if (/(父|爸|爷|公|叔|舅)/.test(r)) return 'male'
  return 'warm'
}

export function genderBadgeText(gender?: number | null): string {
  if (Number(gender) === 2) return '女'
  if (Number(gender) === 1) return '男'
  return ''
}

export function genderBadgeTone(gender?: number | null): 'red' | 'blue' | 'neutral' {
  if (Number(gender) === 2) return 'red'
  if (Number(gender) === 1) return 'blue'
  return 'neutral'
}
