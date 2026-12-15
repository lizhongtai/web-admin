import { http, type HttpConfig } from './request'
import type { CurrentUser, LoginResult } from '@/types/api'

export function accountLogin(data: { account: string; password: string }) {
  return http.post<LoginResult>('/api/auth/login', data)
}

export function wechatLogin(data: { code: string }) {
  return http.post<LoginResult>('/api/auth/wechat-login', data)
}

export function refreshToken(refreshToken: string) {
  return http.post<LoginResult>('/api/auth/refresh', { refreshToken })
}

export function getMe(config?: HttpConfig) {
  return http.get<CurrentUser>('/api/auth/me', undefined, config)
}

export function updateProfile(data: { nickname?: string; avatar?: string; mobile?: string }) {
  return http.put<boolean>('/api/auth/profile', data)
}

export function changePassword(data: { oldPassword: string; newPassword: string }) {
  return http.post<boolean>('/api/auth/change-password', data)
}

export function logout() {
  return http.post<unknown>('/api/auth/logout')
}
