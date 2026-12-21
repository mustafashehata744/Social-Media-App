import { pick } from '@/lib/lang'
import { delay, read, uid, write } from '@/lib/storage'
import { emailIsValid } from '@/lib/utils'
import { hashPassword, verifyPassword } from '@/lib/security'
import { DEMO_RESET_CODE } from '@/data/demo'
import { defaultSettings } from '@/data/seed'
import { KEYS, ensureDB } from './db'
import { clearApiSession } from '@/lib/api'
import { demoAvatars } from '@/lib/assets'
import type { Credential, User, UserSettings } from '@/types'
import type { RegisterInput } from './auth.service'

/**
 * The browser-demo accounts: seeded people plus anyone who signs up while the
 * site runs without a server. Passwords are hashed and kept in `vynk:*` storage;
 * nothing here talks to a network.
 */
interface PasswordReset {
  userId: string
  code: string
  expiresAt: string
}

export function findLocalUser(email: string): User | undefined {
  return read<User[]>(KEYS.users, []).find((item) =>
    item.email.toLowerCase() === email.trim().toLowerCase())
}

function credentialsFor(userId: string): Credential | undefined {
  return read<Credential[]>(KEYS.credentials, []).find((item) => item.userId === userId)
}

export function localCredentialsMatch(email: string, password: string): boolean {
  const user = findLocalUser(email)
  if (!user) return false
  const credential = credentialsFor(user.id)
  return !!credential && verifyPassword(password, credential.hash, credential.salt)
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

/** Demo-only reset flow. A real account resets through the server instead. */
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
