import { http } from './request'
import type { MessageItem, PagedQuery, PagedResult } from '@/types/api'

export function getMessages(params: PagedQuery & { type?: number; isRead?: boolean }) {
  return http.get<PagedResult<MessageItem>>('/api/messages', params as Record<string, unknown>)
}

export function getUnreadCount() {
  return http.get<number>('/api/messages/unread-count')
}

export function readMessage(id: number) {
  return http.post<boolean>(`/api/messages/${id}/read`)
}

export function readAllMessages() {
  return http.post<number>('/api/messages/read-all')
}

export function getSubscriptions() {
  return http.get<Array<{ templateCode: string; enabled: boolean }>>('/api/notification/subscriptions')
}

export function saveSubscriptions(templateCodes: string[]) {
  return http.post<boolean>('/api/notification/subscriptions', { templateCodes })
}

export interface AppUpdatePendingPlan {
  taskId: number
  releaseKey: string
  content: string
  tip: string
  createdAt?: string | null
}

export interface AppUpdateStatus {
  subscriberCount: number
  templateId?: string | null
  lastReleaseKey?: string | null
  lastContent?: string | null
  lastTip?: string | null
  lastTargetCount: number
  lastSentCount: number
  lastFailedCount: number
  lastSentAt?: string | null
  lastAutoTrigger?: boolean
  pendingRelease?: AppUpdatePendingPlan | null
}

export interface AppUpdateBroadcastResult {
  alreadySent: boolean
  releaseKey: string
  content: string
  tip: string
  targetCount: number
  sentCount: number
  failedCount: number
  sentAt?: string | null
  message?: string | null
}

export function getAppUpdateStatus() {
  return http.get<AppUpdateStatus>('/api/notification/app-update/status')
}

export function saveAppUpdatePlan(payload: { releaseKey: string; content: string; tip?: string }) {
  return http.post<AppUpdatePendingPlan>('/api/notification/app-update/plan', payload)
}

export function cancelAppUpdatePlan() {
  return http.del<boolean>('/api/notification/app-update/plan')
}

export function broadcastAppUpdate(payload: { releaseKey?: string; content: string; tip?: string; autoTrigger?: boolean }) {
  return http.post<AppUpdateBroadcastResult>('/api/notification/app-update/broadcast', payload)
}
