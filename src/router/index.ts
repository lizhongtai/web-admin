import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { getToken } from '@/api/request'
import { useUserStore } from '@/stores/user'

const Layout = () => import('@/layouts/BasicLayout.vue')

/**
 * 菜单与路由一一对应（doc 3 管理后台菜单）。
 *
 * meta.menuCode 与后端 MenuCatalog 的编码一一对应，是「菜单分配给角色」的契约：
 * - 侧边栏只渲染当前账号 menuCode 命中的项；
 * - 路由守卫拦截未分配页面的直接访问（避免手输地址绕过菜单）。
 * - 后端未启动/网络中断/500/404 统一路由到对应动态报错页，不再误判为 403 无权限。
 */
export const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/login/index.vue'),
    meta: { title: '登录', public: true }
  },
  {
    path: '/403',
    name: 'Forbidden',
    component: () => import('@/views/error/403.vue'),
    meta: { title: '无访问权限', errorPage: true }
  },
  {
    path: '/404',
    name: 'NotFound',
    component: () => import('@/views/error/404.vue'),
    meta: { title: '页面走丢了 · 404', public: true, errorPage: true }
  },
  {
    path: '/500',
    name: 'ServerError',
    component: () => import('@/views/error/500.vue'),
    meta: { title: '服务器异常 · 500', public: true, errorPage: true }
  },
  {
    path: '/503',
    name: 'ServiceUnavailable',
    component: () => import('@/views/error/503.vue'),
    meta: { title: '服务暂未连接 · 503', public: true, errorPage: true }
  },
  {
    path: '/',
    component: Layout,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/dashboard/index.vue'),
        meta: { title: '数据概览', icon: 'DataLine', menuCode: 'dashboard' }
      },
      {
        path: 'ai-chat',
        name: 'AiChat',
        component: () => import('@/views/ai-chat/index.vue'),
        meta: { title: 'AI对话', icon: 'MagicStick', menuCode: 'ai.chat' }
      },
      {
        path: 'ai-usage',
        name: 'AiUsage',
        component: () => import('@/views/ai-usage/index.vue'),
        meta: { title: 'AI用量', icon: 'DataAnalysis', menuCode: 'ai.usage' }
      },
      {
        path: 'teachers',
        name: 'Teachers',
        component: () => import('@/views/teacher/index.vue'),
        meta: { title: '老师管理', icon: 'Avatar', menuCode: 'teachers' }
      },
      {
        path: 'students',
        name: 'Students',
        component: () => import('@/views/student/index.vue'),
        meta: { title: '学生管理', icon: 'User', menuCode: 'students' }
      },
      {
        path: 'parents',
        name: 'Parents',
        component: () => import('@/views/parent/index.vue'),
        meta: { title: '家长管理', icon: 'UserFilled', menuCode: 'parents' }
      },
      {
        path: 'courses',
        name: 'Courses',
        component: () => import('@/views/course/index.vue'),
        meta: { title: '课程管理', icon: 'Collection', menuCode: 'courses' }
      },
      {
        path: 'schedules',
        name: 'Schedules',
        component: () => import('@/views/schedule/index.vue'),
        meta: { title: '排课管理', icon: 'Calendar', menuCode: 'schedules' }
      },
      {
        path: 'attendance',
        name: 'Attendance',
        component: () => import('@/views/attendance/index.vue'),
        meta: { title: '签到管理', icon: 'CircleCheck', menuCode: 'attendance' }
      },
      {
        path: 'homework',
        name: 'Homework',
        component: () => import('@/views/homework/index.vue'),
        meta: { title: '作业管理', icon: 'Document', menuCode: 'homework' }
      },
      {
        path: 'reports',
        name: 'Reports',
        component: () => import('@/views/report/index.vue'),
        meta: { title: '学习报告', icon: 'TrendCharts', menuCode: 'reports' }
      },
      {
        path: 'points',
        name: 'Points',
        component: () => import('@/views/points/index.vue'),
        meta: { title: '积分管理', icon: 'Award', menuCode: 'points' }
      },
      {
        path: 'notices',
        name: 'Notices',
        component: () => import('@/views/notice/index.vue'),
        meta: { title: '通知管理', icon: 'Bell', menuCode: 'notices' }
      },
      {
        path: 'messages',
        name: 'Messages',
        component: () => import('@/views/message/index.vue'),
        meta: { title: '消息中心', icon: 'ChatDotRound', menuCode: 'messages' }
      },
      {
        path: 'system/tenants',
        name: 'SystemTenants',
        component: () => import('@/views/system/tenant.vue'),
        meta: { title: '机构管理', icon: 'OfficeBuilding', menuCode: 'system.tenants' }
      },
      {
        path: 'system/users',
        name: 'SystemUsers',
        component: () => import('@/views/system/user.vue'),
        meta: { title: '用户管理', icon: 'Setting', menuCode: 'system.users' }
      },
      {
        path: 'system/roles',
        name: 'SystemRoles',
        component: () => import('@/views/system/role.vue'),
        meta: { title: '角色管理', icon: 'Key', menuCode: 'system.roles' }
      },
      {
        path: 'system/jobs',
        name: 'SystemJobs',
        component: () => import('@/views/system/jobs.vue'),
        meta: { title: '任务中心', icon: 'Clock', menuCode: 'system.jobs' }
      },
      {
        path: 'system/logs',
        name: 'SystemLogs',
        component: () => import('@/views/system/log.vue'),
        meta: { title: '操作日志', icon: 'Tickets', menuCode: 'system.logs' }
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'CatchAllNotFound',
    component: () => import('@/views/error/404.vue'),
    meta: { title: '页面走丢了 · 404', public: true, errorPage: true }
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

/** 当前账号可访问的第一个菜单路径（用于「未分配当前页面」时兜底跳转） */
function firstAllowedPath(): string {
  const layout = routes.find((x) => x.children?.length)
  const menus = useUserStore().menuCodes
  const hit = layout?.children?.find((child) => {
    const code = child.meta?.menuCode as string | undefined
    return Boolean(code) && menus.includes(code!)
  })
  return hit ? `/${hit.path}` : ''
}

router.beforeEach(async (to) => {
  if (to.meta.public || to.meta.errorPage) {
    return true
  }

  if (!getToken()) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  const userStore = useUserStore()

  // 刷新页面时拉取 profile，区分「后端未启动/网络错误/500/404」与「真正没有菜单权限」
  await userStore.ensureProfile()

  if (userStore.profileError) {
    const err = userStore.profileError
    if (err.kind === 'auth') {
      return { path: '/login', query: { redirect: to.fullPath } }
    }
    if (err.kind === 'offline') {
      return {
        path: '/503',
        query: { from: to.fullPath, code: String(err.status || 503), msg: err.message }
      }
    }
    if (err.kind === 'notfound') {
      return {
        path: '/404',
        query: { from: to.fullPath, msg: err.message }
      }
    }
    if (err.kind === 'forbidden') {
      return { path: '/403' }
    }
    if (err.kind === 'server' || err.kind === 'business') {
      return {
        path: '/500',
        query: { from: to.fullPath, code: String(err.status || 500), msg: err.message }
      }
    }
  }

  const menuCode = to.meta.menuCode as string | undefined
  if (!menuCode) {
    return true
  }

  // 仅当确实成功拉取到后端菜单列表时，才做菜单权限判定
  if (!userStore.profileLoaded) {
    return { path: '/503', query: { from: to.fullPath } }
  }

  if (userStore.isAdmin || userStore.menuCodes.includes(menuCode)) {
    return true
  }

  // 未分配该页面：跳到第一个可用菜单；一个都没有则提示联系管理员
  const fallback = firstAllowedPath()
  if (fallback && fallback !== to.path) {
    return { path: fallback }
  }

  return { path: '/403' }
})

export default router
