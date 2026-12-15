import type { Component } from 'vue'

/** 侧栏菜单项（由路由 meta 派生，只承载展示信息，不参与权限判断） */
export interface SideNavItem {
  path: string
  title: string
  icon: Component
  /** 计数徽标（未读 / 待办）；0 或未定义时不显示 */
  badge?: number
}

/** 侧栏分组：分组标题 + 组内菜单项 */
export interface SideNavGroup {
  title: string
  items: SideNavItem[]
}
