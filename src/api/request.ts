import axios, { type AxiosInstance, type AxiosRequestConfig } from 'axios'
import { toast } from '@/composables/useToast'
import type { ApiResult, LoginResult } from '@/types/api'

const TOKEN_KEY = 'teacherhub_admin_token'
const REFRESH_TOKEN_KEY = 'teacherhub_admin_refresh_token'

export const BASE_URL = import.meta.env.VITE_API_BASE || ''

export type ApiErrorKind = 'offline' | 'server' | 'notfound' | 'forbidden' | 'auth' | 'business'

export interface HttpConfig extends AxiosRequestConfig {
  silent?: boolean
  _retried?: boolean
}

export class ApiError extends Error {
  code?: number
  status?: number
  kind: ApiErrorKind
  constructor(message: string, code?: number, status?: number, kind: ApiErrorKind = 'business') {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.kind = kind
  }
}

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) || ''
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function getRefreshToken(): string {
  return localStorage.getItem(REFRESH_TOKEN_KEY) || ''
}

export function setRefreshToken(token: string): void {
  if (token) {
    localStorage.setItem(REFRESH_TOKEN_KEY, token)
  }
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
}

const instance: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 15000
})

instance.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  // 禁用浏览器/代理对 GET 接口的缓存（仅通过时间戳参数，避免强加 Cache-Control/Pragma 触发 CORS 预检）
  if ((config.method || 'get').toLowerCase() === 'get') {
    if (config.params instanceof URLSearchParams) {
      const cloned = new URLSearchParams(config.params)
      cloned.set('_t', String(Date.now()))
      config.params = cloned
    } else {
      const existingParams =
        config.params && typeof config.params === 'object'
          ? (config.params as Record<string, unknown>)
          : {}
      config.params = { ...existingParams, _t: Date.now() }
    }
  }
  return config
})

function sentAuthorization(headers: unknown): boolean {
  if (!headers || typeof headers !== 'object') return false
  if (typeof (headers as { get?: unknown }).get === 'function') {
    return Boolean((headers as { get: (k: string) => unknown }).get('Authorization'))
  }
  const record = headers as Record<string, unknown>
  return Boolean(record['Authorization'] || record['authorization'])
}

function setAuthorizationHeader(config: HttpConfig, token: string): void {
  if (!config.headers) {
    config.headers = { Authorization: `Bearer ${token}` }
  } else if (typeof (config.headers as { set?: unknown }).set === 'function') {
    ;(config.headers as { set: (k: string, v: string) => void }).set('Authorization', `Bearer ${token}`)
  } else {
    config.headers = { ...(config.headers as Record<string, string>), Authorization: `Bearer ${token}` }
  }
}

let authRedirecting = false
export function handleAuthExpired() {
  if (authRedirecting) return
  authRedirecting = true
  clearToken()
  toast.error('登录已过期，请重新登录')
  if (window.location.pathname !== '/login') {
    window.location.href = '/login'
  }
  window.setTimeout(() => {
    authRedirecting = false
  }, 1500)
}

let refreshPromise: Promise<string | null> | null = null

export async function refreshAccessToken(): Promise<string | null> {
  const rt = getRefreshToken()
  if (!rt) return null
  if (!refreshPromise) {
    refreshPromise = axios
      .post<ApiResult<LoginResult>>(`${BASE_URL}/api/auth/refresh`, { refreshToken: rt }, { timeout: 10000 })
      .then((res) => {
        const body = res.data
        if (body && body.code === 0 && body.data?.accessToken) {
          setToken(body.data.accessToken)
          if (body.data.refreshToken) {
            setRefreshToken(body.data.refreshToken)
          }
          return body.data.accessToken
        }
        return null
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

/** 从后端响应体中尽可能提取真实业务/框架报错文案（绝不用泛化提示覆盖） */
export function extractServerMessage(body: unknown): string {
  if (body == null) return ''

  if (typeof body === 'string') {
    const trimmed = body.trim()
    if (trimmed && !trimmed.startsWith('<')) {
      return trimmed.slice(0, 200)
    }
    return ''
  }

  if (typeof body === 'object') {
    const record = body as Record<string, unknown>

    // 1. 优先提取 message / msg
    for (const key of ['message', 'msg'] as const) {
      const val = record[key]
      if (typeof val === 'string' && val.trim()) {
        return val.trim()
      }
    }

    // 2. 支持 ASP.NET Core ValidationProblemDetails 的 errors 字段
    if (record.errors && typeof record.errors === 'object') {
      const parts: string[] = []
      const errorsVal = record.errors
      if (Array.isArray(errorsVal)) {
        for (const item of errorsVal) {
          if (typeof item === 'string' && item.trim()) {
            parts.push(item.trim())
          }
        }
      } else {
        for (const val of Object.values(errorsVal as Record<string, unknown>)) {
          if (typeof val === 'string' && val.trim()) {
            parts.push(val.trim())
          } else if (Array.isArray(val)) {
            for (const item of val) {
              if (typeof item === 'string' && item.trim()) {
                parts.push(item.trim())
              }
            }
          }
        }
      }
      if (parts.length > 0) {
        return parts.join('；')
      }
    }

    // 3. 其次提取 detail / title
    for (const key of ['detail', 'title'] as const) {
      const val = record[key]
      if (typeof val === 'string' && val.trim()) {
        return val.trim()
      }
    }
  }

  return ''
}

function getBodyCode(body: unknown): number | undefined {
  if (body && typeof body === 'object' && 'code' in body) {
    const c = (body as Record<string, unknown>).code
    return typeof c === 'number' ? c : undefined
  }
  return undefined
}

function classifyHttpError(error: any, status?: number, body?: unknown): { kind: ApiErrorKind; message: string } {
  const serverMsg = extractServerMessage(body)
  const isStructured = Boolean(body && typeof body === 'object' && 'code' in body)
  const rawCode = String(error?.code || '')
  const rawMsg = String(error?.message || '')

  // 1. 只要后端返回了真实错误文本，无论状态码是 400 / 401 / 403 / 404 / 500，一律优先透传显示
  if (serverMsg) {
    if (status === 401) return { kind: 'auth', message: serverMsg }
    if (status === 403) return { kind: 'forbidden', message: serverMsg }
    if (status === 404) return { kind: 'notfound', message: serverMsg }
    if (status && status >= 500) return { kind: 'server', message: serverMsg }
    return { kind: 'business', message: serverMsg }
  }

  // 2. 仅在真正无响应体（网络断开 / 502/503/504 / 无任何结构化或纯文本错误体的 500）时归类为 offline
  if (
    !status ||
    rawCode === 'ERR_NETWORK' ||
    rawCode === 'ECONNABORTED' ||
    rawCode === 'ECONNREFUSED' ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    (status === 500 && !isStructured)
  ) {
    return {
      kind: 'offline',
      message: '无法连接后端服务，请确认 web-api 已正常启动'
    }
  }

  if (status === 401) {
    return {
      kind: 'auth',
      message: '请先登录后再操作'
    }
  }

  if (status === 404) {
    return {
      kind: 'notfound',
      message: '请求的接口或资源不存在（404）'
    }
  }

  if (status === 403) {
    return {
      kind: 'forbidden',
      message: '暂无访问权限（403）'
    }
  }

  if (status >= 500) {
    return {
      kind: 'server',
      message: `服务器异常，请稍后重试（${status}）`
    }
  }

  return {
    kind: 'business',
    message: rawMsg || '请求失败'
  }
}

instance.interceptors.response.use(
  async (response) => {
    const body = response.data as ApiResult<unknown> | undefined
    const cfg = response.config as HttpConfig

    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 0) {
        return body.data as never
      }

      if ((body.code === 1000 || body.code === 1001) && sentAuthorization(response.config.headers)) {
        if (!cfg._retried && !String(cfg.url || '').includes('/api/auth/refresh')) {
          const newToken = await refreshAccessToken()
          if (newToken) {
            cfg._retried = true
            setAuthorizationHeader(cfg, newToken)
            return instance.request(cfg)
          }
        }
        handleAuthExpired()
        return Promise.reject(new ApiError(body.message || '登录已过期', body.code, 401, 'auth'))
      }

      if (!cfg?.silent) {
        toast.error(body.message || '请求失败')
      }
      return Promise.reject(new ApiError(body.message || `错误码 ${body.code}`, body.code, response.status, 'business'))
    }

    return response.data as never
  },
  async (error) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error)
    }

    const cfg = error?.config as HttpConfig | undefined
    const status = error?.response?.status as number | undefined
    let body: unknown = error?.response?.data
    if (body instanceof Blob) {
      try {
        const text = await body.text()
        try {
          body = JSON.parse(text) as ApiResult<unknown>
        } catch {
          body = text
        }
      } catch {
        body = undefined
      }
    }
    const bodyCode = getBodyCode(body)
    const hadToken = sentAuthorization(error?.config?.headers)
    const isAuthExpired = hadToken && (status === 401 || bodyCode === 1000 || bodyCode === 1001)

    if (isAuthExpired) {
      if (cfg && !cfg._retried && !String(cfg.url || '').includes('/api/auth/refresh')) {
        const newToken = await refreshAccessToken()
        if (newToken) {
          cfg._retried = true
          setAuthorizationHeader(cfg, newToken)
          return instance.request(cfg)
        }
      }
      handleAuthExpired()
      return Promise.reject(new ApiError(extractServerMessage(body) || '登录已过期', bodyCode, 401, 'auth'))
    }

    const classified = classifyHttpError(error, status, body)
    if (!cfg?.silent) {
      toast.error(classified.message)
    }
    return Promise.reject(new ApiError(classified.message, bodyCode, status, classified.kind))
  }
)

export const http = {
  get: <T>(url: string, params?: unknown, config?: HttpConfig) =>
    instance.get<never, T>(url, { ...(config || {}), params }),
  post: <T>(url: string, data?: unknown, config?: HttpConfig) =>
    instance.post<never, T>(url, data, config),
  put: <T>(url: string, data?: unknown, config?: HttpConfig) =>
    instance.put<never, T>(url, data, config),
  del: <T>(url: string, params?: unknown, config?: HttpConfig) =>
    instance.delete<never, T>(url, { ...(config || {}), params })
}
