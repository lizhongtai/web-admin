import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { ApiError, clearToken, getToken, setRefreshToken, setToken, type ApiErrorKind } from '@/api/request'
import {
  accountLogin,
  getMe,
  getMyTenants,
  logout as logoutApi,
  switchTenant as switchTenantApi
} from '@/api/auth'
import { queryClient } from '@/lib/queryClient'
import type { CurrentUser, MyTenantItem } from '@/types/api'

export interface ProfileLoadError {
  kind: ApiErrorKind
  status?: number
  message: string
}

export const useUserStore = defineStore('user', () => {
  const token = ref(getToken())
  const profile = ref<CurrentUser | null>(null)
  const myTenants = ref<MyTenantItem[]>([])
  const profileLoaded = ref(false)
  const profileError = ref<ProfileLoadError | null>(null)

  /** 登录成功后待展示的欢迎信息；由欢迎弹窗消费一次后清空 */
  const welcomeInfo = ref<{ nickname: string; previousLoginTime?: string | null } | null>(null)

  const isLogin = computed(() => !!token.value)
  const isAdmin = computed(
    () =>
      profile.value?.isAdmin ??
      (profile.value?.roles ?? []).some((r) => r === 'SUPER_ADMIN' || r === 'TENANT_ADMIN')
  )
  const displayName = computed(() => profile.value?.realName || profile.value?.nickname || '未登录')
  const roles = computed(() => profile.value?.roles ?? [])

  /** 当前账号可见的后台菜单编码（后端按「角色 → 菜单分配」解析） */
  const menuCodes = computed(() => profile.value?.menuCodes ?? [])

  async function login(account: string, password: string) {
    const result = await accountLogin({ account, password })
    queryClient.clear()
    token.value = result.accessToken
    setToken(result.accessToken)
    if (result.refreshToken) {
      setRefreshToken(result.refreshToken)
    }

    welcomeInfo.value = { nickname: result.nickname, previousLoginTime: result.previousLoginTime }
    await loadProfile({ silent: true }).catch(() => undefined)
  }

  async function loadMyTenants(options?: { silent?: boolean }) {
    if (!token.value) {
      myTenants.value = []
      return []
    }
    try {
      const list = await getMyTenants({ silent: options?.silent ?? true })
      myTenants.value = Array.isArray(list) ? list : []
      return myTenants.value
    } catch {
      return myTenants.value
    }
  }

  async function loadProfile(options?: { silent?: boolean }) {
    if (!token.value) return null
    profileError.value = null
    try {
      const me = await getMe({ silent: options?.silent })
      profile.value = me
      profileLoaded.value = true
      await loadMyTenants({ silent: true })
      return me
    } catch (err) {
      profileLoaded.value = false
      if (err instanceof ApiError) {
        profileError.value = {
          kind: err.kind,
          status: err.status,
          message: err.message
        }
      } else {
        profileError.value = {
          kind: 'offline',
          status: 503,
          message: err instanceof Error ? err.message : '无法连接后端服务'
        }
      }
      throw err
    }
  }

  async function switchTenant(tenantId: number) {
    const result = await switchTenantApi(tenantId)
    token.value = result.accessToken
    setToken(result.accessToken)
    if (result.refreshToken) {
      setRefreshToken(result.refreshToken)
    }
    queryClient.clear()
    await loadProfile({ silent: true })
    return result
  }

  async function ensureProfile() {
    if (profileLoaded.value && profile.value) return profile.value
    if (!token.value) return null
    try {
      return await loadProfile({ silent: true })
    } catch {
      return null
    }
  }

  function clearProfileError() {
    profileError.value = null
  }

  function consumeWelcome() {
    const info = welcomeInfo.value
    welcomeInfo.value = null
    return info
  }

  async function logout() {
    if (getToken()) {
      await Promise.race([
        logoutApi().catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1500))
      ])
    }
    clearToken()
    queryClient.clear()
    token.value = ''
    profile.value = null
    myTenants.value = []
    profileLoaded.value = false
    profileError.value = null
    welcomeInfo.value = null
  }

  return {
    token,
    profile,
    myTenants,
    profileLoaded,
    profileError,
    welcomeInfo,
    isLogin,
    isAdmin,
    displayName,
    roles,
    menuCodes,
    login,
    loadProfile,
    loadMyTenants,
    switchTenant,
    ensureProfile,
    clearProfileError,
    consumeWelcome,
    logout
  }
})
