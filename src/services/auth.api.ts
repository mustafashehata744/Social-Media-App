import { pick } from '@/lib/lang'
import { read, remove } from '@/lib/storage'
import { firstString, isRecord } from '@/lib/validate'
import { KEYS } from './db'
import {
  apiRequest, getCachedApiUser, setApiToken, setCachedApiUser,
} from '@/lib/api'
import type { User } from '@/types'
import type { RegisterInput } from './auth.service'

/**
 * Accounts that live on the course API (route-posts.routemisr.com), used when the
 * site runs without Vynk's own server. The API's sign-in response nests
 * differently per endpoint, so every accepted shape is read in one place here.
 */
function toApiUser(value: unknown): User | null {
  if (!isRecord(value)) return null
  const id = firstString(value, ['_id', 'id'])
  const name = firstString(value, ['name', 'username'])
  if (!id || !name) return null
  return {
    id,
    name,
    email: firstString(value, ['email']) ?? '',
    avatar: firstString(value, ['profilePhoto', 'photo', 'avatar', 'image']) ?? '',
    bio: firstString(value, ['bio']) ?? '',
    location: firstString(value, ['location']) ?? '',
    work: firstString(value, ['work']) ?? '',
    cover: firstString(value, ['cover']) ?? 'from-sky-400 via-indigo-500 to-violet-600',
    joinedAt: firstString(value, ['joinedAt', 'createdAt']) ?? new Date().toISOString(),
  }
}

/**
 * Sign-in and sign-up responses nest differently across the API (`data`, a bare
 * user, `token` vs `accessToken`). This reads every accepted shape once and
 * returns either a real user and token or nulls.
 */
function parseAuthResponse(raw: unknown): { token: string | null; user: User | null } {
  if (!isRecord(raw)) return { token: null, user: null }
  const nested = isRecord(raw.data) ? raw.data : undefined
  const token = firstString(raw, ['token', 'accessToken'])
    ?? (nested ? firstString(nested, ['token', 'accessToken']) : undefined)
    ?? null
  const user = toApiUser(raw.user)
    ?? (nested ? toApiUser(nested.user) : null)
    ?? (nested && !nested.token && !nested.accessToken ? toApiUser(nested) : null)
    ?? toApiUser(raw)
  return { token, user }
}

function cacheApiUser(user: User): User {
  setCachedApiUser(user)
  return user
}

function mergeApiUser(apiUser: User, cachedUser: User | null): User {
  // Locally saved edits survive logout, so they take precedence over the
  // server's copy of the same account.
  const storedUser = read<User[]>(KEYS.users, []).find((item) => item.id === apiUser.id) || null
  const base = storedUser ? { ...apiUser, ...storedUser, id: apiUser.id } : apiUser
  if (!cachedUser || cachedUser.id !== apiUser.id) return base
  return { ...base, ...cachedUser, id: apiUser.id }
}

/** Signs in against the remote API and caches the returned session. */
export async function loginWithApi(email: string, password: string): Promise<User> {
  const { token, user: serverUser } = parseAuthResponse(await apiRequest('/users/signin', {
    method: 'POST',
    body: JSON.stringify({ login: email.trim(), email: email.trim(), password }),
  }))
  if (!token) throw new Error(pick('لم يرجع الخادم رمز تسجيل الدخول', 'The server did not return a login token'))
  if (!serverUser) throw new Error(pick('لم يرجع الخادم بيانات المستخدم', 'The server did not return user data'))
  const cachedUser = getCachedApiUser()
  setApiToken(token)
  remove(KEYS.session)
  return cacheApiUser(mergeApiUser(serverUser, cachedUser))
}

/** Registers against the remote API. */
export async function registerWithApi(input: RegisterInput): Promise<User> {
  const name = input.name.trim()
  const username = (input.username || name).trim().toLowerCase()
  const email = input.email.trim().toLowerCase()
  const { token, user: serverUser } = parseAuthResponse(await apiRequest('/users/signup', {
    method: 'POST',
    body: JSON.stringify({
      name,
      username,
      email,
      password: input.password,
      rePassword: input.confirmPassword,
      dateOfBirth: input.dateOfBirth,
      gender: input.gender,
    }),
  }))
  if (!token) throw new Error(pick('لم يرجع الخادم رمز تسجيل الدخول', 'The server did not return a login token'))
  if (!serverUser) throw new Error(pick('لم يرجع الخادم بيانات المستخدم', 'The server did not return user data'))
  const cachedUser = getCachedApiUser()
  setApiToken(token)
  remove(KEYS.session)
  return cacheApiUser(mergeApiUser(serverUser, cachedUser))
}
