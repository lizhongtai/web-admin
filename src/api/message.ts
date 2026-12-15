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
