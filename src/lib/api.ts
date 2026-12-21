import type { User } from '@/types'
import { pick } from '@/lib/lang'
import { STORAGE_PREFIX, migrateLegacyStorageKeys } from '@/lib/legacy-storage'

const DEFAULT_API_BASE_URL = 'https://route-posts.routemisr.com'

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/$/, '')

migrateLegacyStorageKeys()

export const API_TOKEN_KEY = `${STORAGE_PREFIX}api-token`
export const API_USER_KEY = `${STORAGE_PREFIX}api-user`

/** How long a single API call may take before the user is told it failed. */
export const API_TIMEOUT_MS = 15000

export type ApiErrorKind = 'network' | 'timeout' | 'auth' | 'server' | 'client' | 'response'

/**
 * Every failed request is one of these, so screens can tell "you are offline"
 * apart from "the server is down" and show the right message and retry.
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number

  constructor(message: string, kind: ApiErrorKind, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}

function isCachedApiUser(value: unknown): value is User {
  return typeof value === 'object' && value !== null &&
    'id' in value && typeof value.id === 'string' &&
    'name' in value && typeof value.name === 'string' &&
    'email' in value && typeof value.email === 'string' &&
    'avatar' in value && typeof value.avatar === 'string' &&
    'bio' in value && typeof value.bio === 'string' &&
    'location' in value && typeof value.location === 'string' &&
    'work' in value && typeof value.work === 'string' &&
    'cover' in value && typeof value.cover === 'string' &&
    'joinedAt' in value && typeof value.joinedAt === 'string'
}

/** Reads an expiry claim without verifying the signature. Only avoids using obviously stale tokens. */
function tokenExpiry(token: string): number | null {
  try {
    const part = token.split('.')[1]
    if (!part) return null
    const normalized = part.replace(/-/g, '+').replace(/_/g, '/')
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='))
    const payload = JSON.parse(decoded) as { exp?: unknown }
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

/** Tokens live in session storage so they disappear when the browser tab is closed. */
function readToken(): string | null {
  const sessionToken = sessionStorage.getItem(API_TOKEN_KEY)
  if (sessionToken) return sessionToken
  const legacyToken = localStorage.getItem(API_TOKEN_KEY)
  if (legacyToken) {
    sessionStorage.setItem(API_TOKEN_KEY, legacyToken)
    localStorage.removeItem(API_TOKEN_KEY)
    return legacyToken
  }
  return null
}

export function getCachedApiUser(): User | null {
  const cached = localStorage.getItem(API_USER_KEY)
  if (!cached) return null

  try {
    const user: unknown = JSON.parse(cached)
    if (isCachedApiUser(user)) return user
  } catch {
    // fall through to the cleanup below
  }

  localStorage.removeItem(API_USER_KEY)
  return null
}

export function setCachedApiUser(user: User): void {
  try {
    localStorage.setItem(API_USER_KEY, JSON.stringify(user))
  } catch (error) {
    const isQuotaError = error instanceof DOMException && (
      error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    )
    throw new Error(isQuotaError
      ? pick('مساحة التخزين في المتصفح ممتلئة. احذف بعض الصور أو امسح بيانات تجريبية ثم حاول مرة أخرى.', 'Browser storage is full. Remove some photos or reset the demo data, then try again.')
      : pick('تعذّر حفظ البيانات في المتصفح. تأكد من السماح بالتخزين المحلي ثم حاول مرة أخرى.', 'Could not save data in the browser. Make sure local storage is allowed and try again.'), { cause: error })
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vynk:changed', { detail: { key: API_USER_KEY } }))
  }
}

export function getApiToken(): string | null {
  const token = readToken()
  if (!token) return null
  const expiry = tokenExpiry(token)
  if (expiry !== null && expiry <= Date.now()) {
    clearApiSession()
    return null
  }
  return token
}

export function setApiToken(token: string | null): void {
  localStorage.removeItem(API_TOKEN_KEY)
  if (token) sessionStorage.setItem(API_TOKEN_KEY, token)
  else sessionStorage.removeItem(API_TOKEN_KEY)
}

export function clearApiSession(): void {
  setApiToken(null)
  localStorage.removeItem(API_USER_KEY)
  sessionStorage.removeItem(API_USER_KEY)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vynk:changed', { detail: { key: 'session' } }))
  }
}

interface ApiEnvelope {
  success?: boolean
  message?: string
  data?: unknown
  errors?: unknown
}

export interface ApiResult {
  /** Raw `data` from the envelope. Callers validate it before using it. */
  data: unknown
  meta?: Record<string, unknown>
  message?: string
}

/**
 * Performs one API call. The response body is returned as `unknown`: nothing
 * downstream may assume a shape the server did not prove. Each service parses
 * it once, at the boundary.
 */
export async function apiRequest(
  path: string,
  options: RequestInit = {},
): Promise<unknown> {
  const result = await apiRequestWithMeta(path, options)
  return result.data
}

export async function apiRequestWithMeta(
  path: string,
  options: RequestInit = {},
  timeoutMs: number = API_TIMEOUT_MS,
): Promise<ApiResult> {
  const token = getApiToken()
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const controller = new AbortController()
  const external = options.signal
  const abortFromCaller = () => controller.abort()
  external?.addEventListener('abort', abortFromCaller)
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, {
      ...options,
      headers,
      signal: controller.signal,
    })
  } catch (error) {
    if (external?.aborted) throw error
    if (controller.signal.aborted) {
      throw new ApiError(
        pick('الخادم استغرق وقتًا طويلًا للرد. جرّب تاني.', 'The server took too long to respond. Try again.'),
        'timeout',
      )
    }
    throw new ApiError(
      pick('مش قادر أوصل للخادم. اتأكد من الإنترنت وجرّب تاني.', 'Cannot reach the server. Check your connection and try again.'),
      'network',
    )
  } finally {
    clearTimeout(timer)
    external?.removeEventListener('abort', abortFromCaller)
  }

  const text = await response.text()
  let payload: ApiEnvelope | null = null
  if (text) {
    try {
      const parsed: unknown = JSON.parse(text)
      payload = typeof parsed === 'object' && parsed !== null ? parsed as ApiEnvelope : null
    } catch {
      payload = null
    }
  }

  if (response.status === 401) clearApiSession()

  if (!response.ok || payload?.success === false) {
    const details = payload?.errors
    const detailMessage = Array.isArray(details)
      ? details.filter((item): item is string => typeof item === 'string').join(', ')
      : typeof details === 'string'
        ? details
        : undefined
    throw new ApiError(
      detailMessage || payload?.message || failureMessage(response.status),
      kindForStatus(response.status),
      response.status,
    )
  }

  if (text && payload === null) {
    // A 2xx that is not JSON: the page cannot render anything useful from it.
    throw new ApiError(
      pick('رد غير متوقع من الخادم. جرّب تاني.', 'Unexpected response from the server. Try again.'),
      'response',
      response.status,
    )
  }

  return {
    data: payload?.data ?? payload ?? null,
    meta: payload && typeof payload === 'object' && 'meta' in payload && typeof payload.meta === 'object' && payload.meta !== null
      ? payload.meta as Record<string, unknown>
      : undefined,
    message: payload?.message,
  }
}

function kindForStatus(status: number): ApiErrorKind {
  if (status === 401) return 'auth'
  if (status >= 500) return 'server'
  return 'client'
}

function failureMessage(status: number): string {
  if (status === 401) {
    return pick('انتهت الجلسة. سجّل الدخول من جديد.', 'Your session expired. Sign in again.')
  }
  if (status >= 500) {
    return pick(
      `الخادم عليه مشكلة دلوقتي (${status}). جرّب تاني بعد شوية.`,
      `The server is having problems (${status}). Try again shortly.`,
    )
  }
  return pick(`الطلب مرفوض (${status}).`, `The request was rejected (${status}).`)
}
