import { pick } from '@/lib/lang'
import { delay, read, remove, uid, write } from '@/lib/storage'
import { emailIsValid } from '@/lib/utils'
import { hashPassword, verifyPassword } from '@/lib/security'
import { firstString, isRecord } from '@/lib/validate'
import { DEMO_RESET_CODE } from '@/data/demo'
import { defaultSettings } from '@/data/seed'
import { KEYS, ensureDB } from './db'
import { cacheApiUsers, persistCachedApiUser } from './users.service'
import { serverProfile } from './serverData'
import { serverConfigured, supabase } from '@/lib/supabase'
import type { Credential, User, UserSettings } from '@/types'
import { demoAvatars } from '@/lib/assets'
import {
  apiRequest, clearApiSession, getApiToken, getCachedApiUser, setApiToken, setCachedApiUser,
} from '@/lib/api'

interface PasswordReset {
  userId: string
  code: string
  expiresAt: string
}

/** One normalised user from the auth response, validated field by field. */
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

export interface RegisterInput {
  name: string
  username?: string
  email: string
  password: string
  confirmPassword: string
  dateOfBirth?: string
  gender?: 'male' | 'female'
}

function findLocalUser(email: string): User | undefined {
  return read<User[]>(KEYS.users, []).find((item) =>
    item.email.toLowerCase() === email.trim().toLowerCase())
}

function credentialsFor(userId: string): Credential | undefined {
  return read<Credential[]>(KEYS.credentials, []).find((item) => item.userId === userId)
}

function localCredentialsMatch(email: string, password: string): boolean {
  const user = findLocalUser(email)
  if (!user) return false
  const credential = credentialsFor(user.id)
  return !!credential && verifyPassword(password, credential.hash, credential.salt)
}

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
  // itself lives in session storage and is re-read on every page load.
  return getCachedApiUser()
}

function mergeApiUser(apiUser: User, cachedUser: User | null): User {
  // Locally saved edits survive logout, so they take precedence over the
  // server's copy of the same account.
  const storedUser = read<User[]>(KEYS.users, []).find((item) => item.id === apiUser.id) || null
  const base = storedUser ? { ...apiUser, ...storedUser, id: apiUser.id } : apiUser
  if (!cachedUser || cachedUser.id !== apiUser.id) return base
  return { ...base, ...cachedUser, id: apiUser.id }
}

export async function login(email: string, password: string): Promise<User> {
  if (process.env.NODE_ENV === 'test') return loginLocal(email, password)

  ensureDB()
  if (localCredentialsMatch(email, password)) return loginLocal(email, password)

  if (serverConfigured) return loginWithServer(email, password)

  try {
    return await loginWithApi(email, password)
  } catch (error) {
    if (localCredentialsMatch(email, password)) return loginLocal(email, password)
    throw error
  }
}

/** The account row Vynk keeps on its own server, as the app's `User`. */
function serverUser(
  row: { id: string; display_name: string; username: string | null; bio: string; avatar_url: string | null; location: string; work: string; created_at: string },
  email: string,
): User {
  const previous = getCachedApiUser()
  const user: User = {
    id: row.id,
    name: row.display_name,
    email,
    avatar: row.avatar_url ?? '',
    bio: row.bio ?? '',
    location: row.location ?? '',
    work: row.work ?? '',
    cover: previous?.id === row.id ? previous.cover : 'from-sky-400 via-indigo-500 to-violet-600',
    joinedAt: row.created_at ?? new Date().toISOString(),
  }
  return user
}

/** Reads the signed-in account's profile from Vynk's server and caches it. */
export async function loadServerUser(id: string, email: string): Promise<User | null> {
  const row = await serverProfile(id)
  if (!row) return null
  const user = serverUser(row, email)
  setCachedApiUser(user)
  cacheApiUsers([user])
  return user
}

/** Signs in against Vynk's own Supabase project. */
export async function loginWithServer(email: string, password: string): Promise<User> {
  if (!supabase) throw new Error(pick('النسخة دي مش متوصلة بالسيرفر.', 'This build is not connected to the server.'))
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) {
    const message = error.message.toLowerCase()
    if (message.includes('email not confirmed')) {
      throw new Error(pick('لازم تأكد بريدك الإلكتروني الأول من اللينك اللي وصلك.', 'Confirm your email from the link we sent first.'))
    }
    throw new Error(pick('البريد الإلكتروني أو كلمة المرور غير صحيحة', 'Wrong email or password'))
  }
  remove(KEYS.session)
  const user = await loadServerUser(data.user.id, data.user.email ?? email.trim())
  if (!user) throw new Error(pick('الحساب موجود بس بروفايله لسه مش جاهز. جرّب تاني بعد لحظة.', 'Your account exists but its profile is not ready yet. Try again in a moment.'))
  return user
}

/**
 * Re-reads the stored Supabase session on start-up. Returns the signed-in person,
 * or null when this browser has no real account (the demo keeps its own session).
 */
export async function restoreServerSession(): Promise<User | null> {
  if (!supabase) return null
  if (read<{ userId: string } | null>(KEYS.session, null)) return null
  const { data } = await supabase.auth.getSession()
  const session = data.session
  if (!session?.user) {
    clearApiSession()
    return null
  }
  try {
    return await loadServerUser(session.user.id, session.user.email ?? '')
  } catch {
    // Offline: keep showing the account we already know instead of logging out.
    return getCachedApiUser()
  }
}

/** Signs in against the remote API and caches the returned session. Exported for direct API-path tests. */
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

/** True when the active session came from the remote API rather than the local demo data. */
/** True when the active session is a real account rather than the browser demo. */
export function isApiMode(): boolean {
  return !read<{ userId: string } | null>(KEYS.session, null) && !!getCachedApiUser()
}

/** True when that real account lives on Vynk's own Supabase project. */
export function isServerMode(): boolean {
  return serverConfigured && isApiMode()
}

export async function loginLocal(email: string, password: string): Promise<User> {
  ensureDB()
  await delay(500)
  const user = findLocalUser(email)
  if (!user) throw new Error(pick('لا يوجد حساب مسجّل بهذا البريد الإلكتروني', 'No account is registered with this email'))
  if (!localCredentialsMatch(email, password)) {
    throw new Error(pick('كلمة المرور غير صحيحة، حاول مرة أخرى', 'Incorrect password, please try again'))
  }

  clearApiSession()
  write(KEYS.session, { userId: user.id, loginAt: new Date().toISOString() })
  return user
}

export async function register(input: RegisterInput): Promise<User> {
  if (process.env.NODE_ENV === 'test') return registerLocal(input)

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

  if (serverConfigured) return registerWithServer(input)
  return registerWithApi(input)
}

/** Creates a real account on Vynk's own server. */
export async function registerWithServer(input: RegisterInput): Promise<User> {
  if (!supabase) throw new Error(pick('النسخة دي مش متوصلة بالسيرفر.', 'This build is not connected to the server.'))
  const name = input.name.trim()
  const username = (input.username || name).trim().toLowerCase()
  const email = input.email.trim().toLowerCase()
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: {
      data: {
        display_name: name,
        username,
        date_of_birth: input.dateOfBirth ?? '',
        gender: input.gender ?? '',
      },
    },
  })
  if (error) {
    const message = error.message.toLowerCase()
    if (message.includes('already registered') || message.includes('already been registered')) {
      throw new Error(pick('هذا البريد الإلكتروني مستخدم بالفعل', 'This email is already in use'))
    }
    if (message.includes('password')) {
      throw new Error(pick('كلمة المرور ضعيفة. استخدم ٨ أحرف على الأقل فيها حرف كبير وصغير ورقم ورمز.', 'Weak password. Use 8+ characters with uppercase, lowercase, a number and a symbol.'))
    }
    if (message.includes('database error')) {
      throw new Error(pick('اسم المستخدم ده محجوز، جرّب اسم تاني.', 'That username is taken, try another one.'))
    }
    throw new Error(error.message)
  }
  if (!data.session || !data.user) {
    throw new Error(pick('الحساب اتكريت. افتح اللينك اللي وصلك على البريد عشان تفعّله.', 'Account created. Open the link we emailed you to activate it.'))
  }
  remove(KEYS.session)
  const user = await loadServerUser(data.user.id, data.user.email ?? email)
  if (user) return user
  // The profile row is created by a trigger; build the same shape if it is not back yet.
  const fallback: User = {
    id: data.user.id,
    name,
    email,
    avatar: '',
    bio: '',
    location: '',
    work: '',
    cover: 'from-sky-400 via-indigo-500 to-violet-600',
    joinedAt: new Date().toISOString(),
  }
  setCachedApiUser(fallback)
  cacheApiUsers([fallback])
  return fallback
}

/** Registers against the remote API. Exported for direct API-path tests. */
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

export async function registerLocal(input: RegisterInput): Promise<User> {
  ensureDB()
  await delay(650)

  const name = input.name.trim()
  const email = input.email.trim().toLowerCase()
  if (!name) throw new Error(pick('الاسم الكامل مطلوب', 'Full name is required'))
  if (!emailIsValid(email)) throw new Error(pick('صيغة البريد الإلكتروني غير صحيحة', 'Invalid email address'))
  if (input.password.length < 6) throw new Error(pick('كلمة المرور يجب أن تكون ٦ أحرف على الأقل', 'Password must be at least 6 characters'))
  if (input.password !== input.confirmPassword) throw new Error(pick('تأكيد كلمة المرور غير مطابق', 'Passwords do not match'))

  const users = read<User[]>(KEYS.users, [])
  if (users.some((user) => user.email.toLowerCase() === email)) {
    throw new Error(pick('هذا البريد الإلكتروني مستخدم بالفعل', 'This email is already in use'))
  }

  const user: User = {
    id: uid('u'),
    name,
    email,
    avatar: demoAvatars[0],
    bio: 'عضو جديد في Vynk 👋',
    location: '',
    work: '',
    cover: 'from-sky-400 via-indigo-500 to-violet-600',
    joinedAt: new Date().toISOString(),
  }

  const credentials = read<Credential[]>(KEYS.credentials, [])
  write(KEYS.credentials, [...credentials, {
    userId: user.id, salt: 'tawasol-demo-v1', hash: hashPassword(input.password),
  }])
  write(KEYS.users, [...users, user])
  const settings = read<Record<string, UserSettings>>(KEYS.settings, {})
  settings[user.id] = defaultSettings(user.id)
  write(KEYS.settings, settings)
  clearApiSession()
  write(KEYS.session, { userId: user.id, loginAt: new Date().toISOString() })

  return user
}

/** Demo-only reset flow. A real instance must delegate this to the server. */
export function requestPasswordReset(email: string): { local: boolean; code: string } {
  ensureDB()
  const user = findLocalUser(email)
  if (!user) return { local: false, code: '' }
  write(KEYS.passwordResets, [
    ...read<PasswordReset[]>(KEYS.passwordResets, []).filter((item) => item.userId !== user.id),
    { userId: user.id, code: DEMO_RESET_CODE, expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() },
  ])
  return { local: true, code: DEMO_RESET_CODE }
}

export function resetPassword(email: string, code: string, newPassword: string): void {
  ensureDB()
  const user = findLocalUser(email)
  const reset = read<PasswordReset[]>(KEYS.passwordResets, []).find((item) => item.userId === user?.id)
  if (!user || !reset) throw new Error(pick('طلب إعادة التعيين غير موجود', 'No reset request found'))
  if (reset.expiresAt < new Date().toISOString()) throw new Error(pick('انتهت صلاحية رمز إعادة التعيين', 'The reset code has expired'))
  if (reset.code !== code.trim()) throw new Error(pick('رمز إعادة التعيين غير صحيح', 'Incorrect reset code'))
  if (newPassword.length < 6) throw new Error(pick('كلمة المرور يجب أن تكون ٦ أحرف على الأقل', 'Password must be at least 6 characters'))

  const credentials = read<Credential[]>(KEYS.credentials, [])
  const index = credentials.findIndex((item) => item.userId === user.id)
  const updated = { userId: user.id, salt: 'tawasol-demo-v1', hash: hashPassword(newPassword) }
  if (index === -1) credentials.push(updated)
  else credentials[index] = updated
  write(KEYS.credentials, credentials)
  write(KEYS.passwordResets, read<PasswordReset[]>(KEYS.passwordResets, []).filter((item) => item.userId !== user.id))
}

export function logout(): void {
  // Local scope only: signing out of a real account must never touch the demo data.
  if (supabase) void supabase.auth.signOut({ scope: 'local' })
  clearApiSession()
  remove(KEYS.session)
}
