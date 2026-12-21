import { pick } from '@/lib/lang'
import { delay, read, remove } from '@/lib/storage'
import { emailIsValid } from '@/lib/utils'
import { KEYS, ensureDB } from './db'
import { persistCachedApiUser } from './users.service'
import { serverConfigured, supabase } from '@/lib/supabase'
import { getApiToken, getCachedApiUser, clearApiSession } from '@/lib/api'
import * as local from './auth.local'
import * as api from './auth.api'
import * as server from './auth.server'
import type { User } from '@/types'

/**
 * Which sign-in provider answers depends on the build and the account:
 *
 * - `auth.server.ts`  Vynk's own Supabase project (the deployed site),
 * - `auth.api.ts`     the course API, when there is no Vynk server to talk to,
 * - `auth.local.ts`   the browser demo (no account needed at all).
 *
 * This file validates input, picks a provider, and keeps the app's cached
 * identity in step. Each provider owns its own protocol.
 */
export interface RegisterInput {
  name: string
  username?: string
  email: string
  password: string
  confirmPassword: string
  dateOfBirth?: string
  gender?: 'male' | 'female'
}

export { loginLocal, registerLocal, requestPasswordReset, resetPassword } from './auth.local'
export { loginWithApi, registerWithApi } from './auth.api'
export {
  loadServerUser, loginWithServer, registerWithServer, restoreServerSession,
  sendPasswordResetEmail, openRecoverySession, updateServerPassword, serverAuthConfigured,
} from './auth.server'

export function getCurrentUser(): User | null {
  ensureDB()
  const session = read<{ userId: string } | null>(KEYS.session, null)
  if (session) {
    const user = read<User[]>(KEYS.users, []).find((item) => item.id === session.userId)
    if (user) return user
  }
  if (getApiToken()) {
    persistCachedApiUser()
    return getCachedApiUser()
  }
  // A real Vynk account keeps its identity in this cache; the Supabase session
  // itself lives in browser storage and is re-read on every page load.
  return getCachedApiUser()
}

export async function login(email: string, password: string): Promise<User> {
  if (process.env.NODE_ENV === 'test') return local.loginLocal(email, password)

  ensureDB()
  // A demo account stored in this browser always wins: it is the visitor's own.
  if (local.localCredentialsMatch(email, password)) return local.loginLocal(email, password)

  if (serverConfigured) return server.loginWithServer(email, password)

  try {
    return await api.loginWithApi(email, password)
  } catch (error) {
    if (local.localCredentialsMatch(email, password)) return local.loginLocal(email, password)
    throw error
  }
}

export async function register(input: RegisterInput): Promise<User> {
  if (process.env.NODE_ENV === 'test') return local.registerLocal(input)

  const name = input.name.trim()
  const username = (input.username || name).trim().toLowerCase()
  const email = input.email.trim().toLowerCase()
  if (!name) throw new Error(pick('الاسم الكامل مطلوب', 'Full name is required'))
  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    throw new Error(pick(
      'اسم المستخدم يجب أن يكون 3–30 حرفًا ويحتوي أحرفًا إنجليزية صغيرة وأرقامًا وشرطة سفلية فقط',
      'Username must be 3–30 characters using lowercase letters, numbers, and underscores only',
    ))
  }
  if (!input.dateOfBirth) throw new Error(pick('تاريخ الميلاد مطلوب', 'Date of birth is required'))
  if (input.gender !== 'male' && input.gender !== 'female') {
    throw new Error(pick('اختر النوع', 'Select a gender'))
  }
  if (!emailIsValid(email)) throw new Error(pick('صيغة البريد الإلكتروني غير صحيحة', 'Invalid email address'))
  if (!/^(?=.*?[A-Z])(?=.*?[a-z])(?=.*?[0-9])(?=.*?[#?!@$%^&*-]).{8,}$/.test(input.password)) {
    throw new Error(pick(
      'كلمة المرور ٨ أحرف على الأقل وتحتوي حرفًا كبيرًا وصغيرًا ورقمًا ورمزًا',
      'Password must be 8+ characters with uppercase, lowercase, a number, and a symbol',
    ))
  }
  if (input.password !== input.confirmPassword) throw new Error(pick('تأكيد كلمة المرور غير مطابق', 'Passwords do not match'))

  if (serverConfigured) return server.registerWithServer(input)
  return api.registerWithApi(input)
}

/** True when the active session is a real account rather than the browser demo. */
export function isApiMode(): boolean {
  return !read<{ userId: string } | null>(KEYS.session, null) && !!getCachedApiUser()
}

/** True when that real account lives on Vynk's own Supabase project. */
export function isServerMode(): boolean {
  return serverConfigured && isApiMode()
}

export function logout(): void {
  // Local scope only: signing out of a real account must never touch the demo data.
  if (supabase) void supabase.auth.signOut({ scope: 'local' })
  clearApiSession()
  remove(KEYS.session)
}

/** Kept so callers that waited on the demo's small delay still behave the same. */
export { delay }
