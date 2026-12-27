/** 统一返回结构（后端 ApiResult） */
export interface ApiResult<T> {
  code: number
  message: string
  data: T
}

export interface PagedResult<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPage: number
}

export interface PagedQuery {
  page?: number
  pageSize?: number
  keyword?: string
}

export interface LoginResult {
  accessToken: string
  refreshToken: string
  accessTokenExpires: string
  refreshTokenExpires: string
  userId: number
  tenantId: number
  userType: number
  nickname: string
  roles: string[]
  teacherId?: number
  studentId?: number
  isNewUser: boolean
  /**
   * 上次登录时间（本次登录之前的最后一次登录）。
   * - 有值：上次登录时间
   * - 显式 null：本人首次登录（后端会强制输出该字段）
   * - undefined：响应里根本没有这个字段（服务端为旧版本）
   */
  previousLoginTime?: string | null
}

export interface CurrentUser {
  id: number
  tenantId: number
  /** 所属机构名称 */
  tenantName?: string
  nickname: string
  mobile?: string
  userType: number
  /** 身份中文名（超级管理员 / 机构管理员 / 教师 / 学生 / 家长） */
  userTypeName?: string
  /** 账号状态：1 启用 / 0 停用 */
  status?: number
  statusName?: string
  /** 加入时间 */
  createdTime?: string
  /** 最近登录时间 */
  lastLoginTime?: string
  roles: string[]
  /** 角色中文名 */
  roleNames?: string[]
  /** 是否管理员（超级管理员 / 工作室管理员） */
  isAdmin?: boolean
  /** 当前账号可见的后台菜单编码（侧边栏与路由守卫据此过滤） */
  menuCodes?: string[]
  teacherId?: number
  studentId?: number
  realName?: string
  avatarUrl?: string
}

export interface StudentParentItem {
  parentId: number
  realName: string
  mobile?: string
  relation: string
  isDefault?: boolean
  wechatBound?: boolean
  avatarUrl?: string
}

export interface StudentItem {
  id: number
  studentNo: string
  realName: string
  gender: number
  mobile?: string
  schoolName?: string
  grade?: string
  status: number
  bound: boolean
  /** 家长列文案：最多两位、斜杠分隔（后端组装） */
  parents?: string
  parentList?: StudentParentItem[]
  remainingHours?: number
  createdTime: string
}

export interface TeacherItem {
  id: number
  userId: number
  teacherNo: string
  realName: string
  gender: number
  mobile?: string
  introduction?: string
  defaultDuration: number
  status: number
  studentCount: number
  courseCount: number
  createdTime: string
}

export interface ParentItem {
  id: number
  userId: number
  realName: string
  mobile?: string
  relationDefault?: string
  studentCount: number
  createdTime: string
}

/** 课程下的学员（GET /api/courses/{id} 的 students 字段） */
export interface CourseStudentItem {
  studentId: number
  studentNo?: string
  realName: string
  gender?: number
  grade?: string | null
  mobile?: string | null
  totalHours?: number
  usedHours?: number
  remainingHours: number
  status: number
}

export interface CourseTeacherItem {
  teacherId: number
  teacherNo?: string
  realName: string
  gender?: number
  mobile?: string | null
  isPrimary?: boolean
}

export interface CourseItem {
  id: number
  teacherId?: number
  teacherName?: string
  teachers?: CourseTeacherItem[]
  courseNo: string
  courseName: string
  subject?: string
  courseType: number
  durationMinutes: number
  price: number
  location?: string
  status: number
  studentCount: number
  /** 仅「课程详情」接口返回（列表接口没有） */
  students?: CourseStudentItem[]
  createdTime: string
}

export interface ScheduleItem {
  id: number
  scheduleNo: string
  courseId: number
  courseName: string
  teacherId: number
  teacherName: string
  startTime: string
  endTime: string
  location?: string
  status: number
  sourceType: number
  /** 调课/补课产生的父课次 id（层级关系，null=原始排课） */
  parentScheduleId?: number | null
  remark?: string
  studentCount: number
  signedCount: number
  homeworkId?: number | null
  students: Array<{
    id: number
    studentNo: string
    realName: string
    gender?: number
    avatarUrl?: string | null
    grade?: string | null
    schoolName?: string | null
    mobile?: string | null
  }>
}

/** 课程详情（含学员明细与变更记录） */
export interface ScheduleDetailItem extends ScheduleItem {
  actualStartTime?: string | null
  actualEndTime?: string | null
  ruleId?: number | null
  studentDetails: Array<{
    studentId: number
    realName: string
    status: number
    attendanceStatus: number
    signInTime?: string | null
    signInType?: number
    signInTypeName?: string
  }>
  changeLogs: Array<{
    changeType: number
    changeTypeName: string
    oldStartTime?: string | null
    newStartTime?: string | null
    oldEndTime?: string | null
    newEndTime?: string | null
    oldLocation?: string | null
    newLocation?: string | null
    reason?: string | null
    operatorName?: string | null
    createdTime: string
  }>
}

/** 挪课记录（谁 / 何时 / 挪课前后的排课信息） */
export interface RescheduleRecordItem {
  id: number
  scheduleId: number
  scheduleNo: string
  courseName: string
  operatorName?: string | null
  oldStartTime?: string | null
  oldEndTime?: string | null
  newStartTime?: string | null
  newEndTime?: string | null
  oldLocation?: string | null
  newLocation?: string | null
  reason?: string | null
  createdTime: string
}

export interface LeaveRequestItem {
  id: number
  scheduleId: number
  scheduleStartTime: string
  studentId: number
  studentName: string
  reason: string
  status: number
  approveRemark?: string
  createdTime: string
}

export interface AttendanceItem {
  id: number
  scheduleId: number
  studentId: number
  studentName: string
  status: number
  statusName: string
  signInTime?: string
  signOutTime?: string
  signInType: number
  signInTypeName?: string
  remark?: string
}

export interface HomeworkStudentPreviewItem {
  studentId: number
  realName: string
  avatarUrl?: string | null
  /** 1=未交, 2=已交待批, 3=已批改 */
  status: number
  isLate?: boolean
  submitTime?: string | null
}

export interface HomeworkItem {
  id: number
  title: string
  courseId: number
  courseName: string
  deadline?: string
  status: number
  submittedCount: number
  reviewedCount?: number
  lateCount?: number
  studentCount: number
  createdTime: string
  scheduleId?: number | null
  scheduleStartTime?: string | null
  scheduleEndTime?: string | null
  scheduleTeacherName?: string | null
  teacherName?: string | null
  scoreEnabled?: boolean
  maxScore?: number | null
  contentPreview?: string | null
  fileCount?: number
  studentPreviews?: HomeworkStudentPreviewItem[]
}

export interface KnowledgeMastery {
  tagId: number
  name: string
  status: number
  statusName: string
  occurrenceCount: number
  masteryScore: number
}

export interface ReportMetric {
  metricCode: string
  metricName: string
  metricValue: number
  metricValueText?: string
  unit?: string
}

export interface ReportTrendPoint {
  date: string
  courseCount: number
  attendanceCount: number
  homeworkSubmitCount: number
  averageScore: number
}

export interface StudentReport {
  studentId: number
  studentName: string
  periodType: number
  startDate: string
  endDate: string
  periodLabel: string
  courseTotal: number
  courseCompleted: number
  courseCancelled: number
  courseLeave: number
  courseMakeup: number
  totalHours: number
  attendancePresent: number
  attendanceLate: number
  attendanceAbsent: number
  attendanceLeave: number
  attendanceRate: number
  homeworkAssigned: number
  homeworkSubmitted: number
  homeworkOverdue: number
  averageScore: number
  maxScore?: number
  minScore?: number
  knowledge: KnowledgeMastery[]
  trend: ReportTrendPoint[]
  metrics: ReportMetric[]
  teacherComment?: string
  suggestion?: string
}

export interface TeacherReport {
  teacherId: number
  teacherName: string
  periodLabel: string
  courseTotal: number
  studentCount: number
  attendanceRate: number
  homeworkSubmitRate: number
  continuousAbsentCount: number
  continuousMissingHomeworkCount: number
  scoreDeclinedCount: number
  pendingStudyRecordCount: number
  focusStudentNames: string[]
}

export interface TenantReport {
  periodLabel: string
  teacherCount: number
  studentCount: number
  courseTotal: number
  courseCompleted: number
  courseCancelled: number
  attendanceRate: number
  homeworkSubmitRate: number
  totalHours: number
  metrics: ReportMetric[]
}

export interface TrendPoint {
  date: string
  courseCount: number
  attendanceCount: number
  homeworkSubmitCount: number
}

export interface AdminDashboard {
  todayCourseCount: number
  todaySignInCount: number
  pendingHomeworkCount: number
  pendingLeaveCount: number
  teacherCount: number
  studentCount: number
  attendanceRate: number
  homeworkSubmitRate: number
  attendanceTrend: TrendPoint[]
  homeworkTrend: TrendPoint[]
  todaySchedules: ScheduleItem[]
  pendingLeaves: LeaveRequestItem[]
}

/** 教师工作台聚合（/api/teacher/dashboard）。侧栏「今日还剩几节课」只用 todaySchedules + todayCourseCount */
export interface TeacherDashboard {
  todayCourseCount: number
  pendingAttendanceCount: number
  pendingHomeworkCount: number
  pendingLeaveCount: number
  nextSchedule?: ScheduleItem | null
  todaySchedules: ScheduleItem[]
}

export interface UserItem {
  id: number
  tenantId: number
  nickname: string
  mobile?: string
  userType: number
  userTypeName: string
  status: number
  lastLoginTime?: string
  createdTime: string
  /** 性别（1=男，2=女；由关联老师/学生或家长称谓推断） */
  gender?: number | null
  /** 家长档案默认关系（父亲/母亲），仅 userType=5（家长）有值 */
  relationDefault?: string
  roles: string[]
}

export interface MyTenantItem {
  tenantId: number
  tenantCode: string
  tenantName: string
  status: number
  isCurrent: boolean
  userType: number
  userTypeName: string
}

export interface TenantItem {
  id: number
  tenantCode: string
  tenantName: string
  contactName?: string | null
  contactPhone?: string | null
  status: number
  expireTime?: string | null
  createdTime: string
}

export interface TenantInput {
  tenantCode?: string
  tenantName: string
  contactName?: string
  contactPhone?: string
  status?: number
  expireTime?: string
  adminName?: string
  adminMobile?: string
}

/** 新建 / 编辑用户（system/user 页弹窗）。家长身份额外带默认关系。 */
export interface SysUserInput {
  nickname: string
  mobile?: string
  userType: number
  /** 仅 userType=5 时生效；取值「父亲」/「母亲」 */
  relationDefault?: string
  status: number
}

export interface RoleItem {
  id: number
  roleCode: string
  roleName: string
  status: number
  description?: string
  permissions: string[]
}

export interface OperationLogItem {
  id: number
  userId: number
  /** 操作人昵称（后端左连用户表带出） */
  userName?: string
  module: string
  action: string
  businessType?: string
  businessId?: number
  requestPath?: string
  requestMethod?: string
  requestIp?: string
  userAgent?: string
  /** 变更前/后快照（JSON 字符串，详情弹窗里格式化展示） */
  oldValue?: string
  newValue?: string
  result?: boolean
  errorMessage?: string
  createdTime: string
}

export interface MessageItem {
  id: number
  type: number
  typeName: string
  /** 消息类型中文名（后端提供；旧版本可能没有，前端有兜底） */
  typeLabel?: string
  title: string
  content?: string
  /** 出处（后端拼好的中文，如「系统自动 · 公告栏」） */
  sourceText?: string
  /** 关联业务类型：5 = 通知公告（可跳转通知详情） */
  relatedType?: number
  relatedId?: number
  isRead: boolean
  createdTime: string
}

/** ============ 通知公告 ============ */

/** 发布通知时可选的可见范围（按角色） */
export interface NoticeAudienceOption {
  roleCode: string
  roleName: string
  /** 可见端说明 */
  description: string
  /** 当前登录人是否有权投递该角色 */
  allowed: boolean
  defaultSelected: boolean
}

export interface NoticeItem {
  id: number
  title: string
  /** 富文本正文（HTML） */
  content?: string
  /** 纯文本摘要 */
  summary?: string
  targetRoles: string[]
  /** 可见范围中文，如「学生、家长」 */
  targetRoleText: string
  publisherId: number
  publisherName: string
  publisherRole: string
  publisherRoleName: string
  isTop: boolean
  status: number
  statusName: string
  receiverCount: number
  publishTime: string
  createdTime: string
  canDelete: boolean
  isForMe: boolean
}

export interface PublishNoticePayload {
  title: string
  content: string
  targetRoles: string[]
  isTop: boolean
}

/** ============ 菜单 / 角色 ============ */

/** 菜单节点（角色管理页勾选树） */
export interface MenuNode {
  code: string
  name: string
  path: string
  icon: string
  group: string
  groupName: string
  defaultRoles: string[]
}

/** 角色已分配的菜单 */
export interface RoleMenuAssignment {
  roleId: number
  roleCode: string
  roleName: string
  /** 是否已显式配置（false 表示正在使用默认可见范围） */
  configured: boolean
  menuCodes: string[]
}

/** SignalR 事件（doc 9.3） */
export interface RealtimeEventPayload {
  eventId: string
  eventType: string
  occurredAt: string
  tenantId: number
  targetType: string
  targetId: number | null
  payload: Record<string, unknown>
}
