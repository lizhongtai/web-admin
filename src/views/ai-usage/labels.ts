/**
 * 工具 / 动作的中文短名。
 *
 * ═══ 为什么不用 /api/ai/capabilities 动态取 ═══
 * 那个端点按**当前角色**裁剪：老师看不到「我的孩子」「学习首页」这些学生侧工具。
 * 而用量报表统计的是**整个机构**的调用，学生问的那些也在账上 ——
 * 用角色子集做字典必然把一半的行显示成裸英文码。
 *
 * 后端加工具/动作时这里要跟一行。漏了不会崩：查不到就回到原码，
 * 报表里出现一个 `student_feedback` 也比出现一个空白格子强。
 */

const TOOL_LABELS: Record<string, string> = {
  teacher_overview: '今日概览',
  today_schedule: '某天课表',
  range_schedule: '区间课表',
  student_hours: '课时余额',
  student_attendance: '出勤',
  student_homework: '作业情况',
  student_feedback: '课堂反馈',
  homework_board: '作业看板',
  leave_board: '请假待批',
  student_list: '学员名单',
  course_list: '课程清单',
  parent_children: '我的孩子',
  my_dashboard: '学习首页',
  query: '组合查询'
}

const ACTION_LABELS: Record<string, string> = {
  'message.read_all': '消息全部已读',
  'notification.subscribe': '保存订阅提醒',
  'schedule.cancel': '取消一节课',
  'schedule.reschedule': '调课',
  'schedule.makeup': '补课',
  'schedule.start': '开始上课',
  'schedule.complete': '结束本节课',
  'schedule.create': '安排一节课',
  'schedule.leave': '请假申请',
  'schedule.generate': '生成周期排课',
  'schedule.rule.save': '周期规则',
  'leave.approve': '审批请假',
  'homework.review': '批改作业',
  'homework.publish': '布置作业',
  'homework.assign': '作业指派',
  'homework.update': '修改作业',
  'homework.delete': '删除作业',
  'homework.submit': '提交作业',
  'homework.complete': '标记作业完成',
  'feedback.write': '写课次反馈',
  'notice.publish': '发布通知',
  'attendance.sign_in': '签到',
  'attendance.qrcode': '生成签到码',
  'attendance.qrcode.sign': '扫码签到',
  'confirmation.handle': '处理确认单',
  'course.manage': '课程增改删',
  'course.students': '课程加减学员',
  'student.manage': '学员增改删',
  'profile.update': '改头像昵称'
}

export function getAiToolLabels(): Record<string, string> {
  return TOOL_LABELS
}

export function getAiActionLabels(): Record<string, string> {
  return ACTION_LABELS
}
