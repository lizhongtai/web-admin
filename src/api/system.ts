import { http } from './request'
import type {
  MenuNode,
  OperationLogItem,
  PagedQuery,
  PagedResult,
  RoleItem,
  RoleMenuAssignment,
  SysUserInput,
  TenantInput,
  TenantItem,
  UserItem
} from '@/types/api'

export function getUsers(params: PagedQuery & { userType?: number; status?: number }) {
  return http.get<PagedResult<UserItem>>('/api/system/users', params as Record<string, unknown>)
}

/** 添加用户：初始密码为全局默认值，按身份自动挂默认角色 */
export function createUser(input: SysUserInput) {
  return http.post<number>('/api/system/users', input as unknown as Record<string, unknown>)
}

/** 编辑用户：后端返回更新后的用户 ID */
export function updateUser(id: number, input: SysUserInput) {
  return http.put<number>(`/api/system/users/${id}`, input as unknown as Record<string, unknown>)
}

export function getRoles() {
  return http.get<RoleItem[]>('/api/system/roles')
}

export function createRole(input: {
  roleCode: string
  roleName: string
  status: number
  description?: string
}) {
  return http.post<number>('/api/system/roles', input as unknown as Record<string, unknown>)
}

export function updateRole(
  id: number,
  input: {
    roleCode: string
    roleName: string
    status: number
    description?: string
  }
) {
  return http.put<number>(`/api/system/roles/${id}`, input as unknown as Record<string, unknown>)
}

export function assignRoles(userId: number, roleIds: number[]) {
  return http.post<boolean>(`/api/system/users/${userId}/roles`, { roleIds })
}

export function getOperationLogs(params: PagedQuery & { module?: string; result?: boolean }) {
  return http.get<PagedResult<OperationLogItem>>('/api/system/operation-logs', params as Record<string, unknown>)
}

export function getMenus() {
  return http.get<MenuNode[]>('/api/system/menus')
}

export function getRoleMenus() {
  return http.get<RoleMenuAssignment[]>('/api/system/role-menus')
}

export function assignRoleMenus(roleId: number, menuCodes: string[]) {
  return http.put<boolean>(`/api/system/roles/${roleId}/menus`, { menuCodes })
}

export function getCurrentTenant() {
  return http.get<TenantItem>('/api/system/tenant')
}

export function updateCurrentTenant(input: TenantInput) {
  return http.put<TenantItem>('/api/system/tenant', input as unknown as Record<string, unknown>)
}

export function getTenants(params?: { keyword?: string }) {
  return http.get<TenantItem[]>('/api/system/tenants', (params ?? {}) as Record<string, unknown>)
}

export function createTenant(input: TenantInput) {
  return http.post<number>('/api/system/tenants', input as unknown as Record<string, unknown>)
}

export function updateTenant(id: number, input: TenantInput) {
  return http.put<number>(`/api/system/tenants/${id}`, input as unknown as Record<string, unknown>)
}
