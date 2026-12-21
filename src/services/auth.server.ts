import { pick } from '@/lib/lang'
import { read, remove } from '@/lib/storage'
import { KEYS } from './db'
import { cacheApiUsers } from './users.service'
import { serverProfile } from './serverData'
import { serverConfigured, supabase } from '@/lib/supabase'
import { clearApiSession, getCachedApiUser, setCachedApiUser } from '@/lib/api'
import type { User } from '@/types'
import type { RegisterInput } from './auth.service'

/**
 * Real accounts on Vynk's own Supabase project: sign-in, sign-up, session
 * restore and the password-reset mail. The Supabase client keeps its session in
 * this browser's storage; the app's own cache is only the display copy.
 */
function serverUser(
  row: { id: string; display_name: string; username: string | null; bio: string; avatar_url: string | null; location: string; work: string; created_at: string },
  email: string,
): User {
  const previous = getCachedApiUser()
  return {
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

/** Sends Supabase's own password-reset mail, which returns to `redirectTo`. */
export async function sendPasswordResetEmail(email: string, redirectTo: string): Promise<void> {
  if (!supabase) throw new Error(pick('النسخة دي مش متوصلة بالسيرفر.', 'This build is not connected to the server.'))
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
  if (error) {
    const message = error.message.toLowerCase()
    if (message.includes('rate limit') || message.includes('too many')) {
      throw new Error(pick('بعتنالك رسائل كتير دلوقتي. جرّب تاني بعد شوية.', 'Too many emails just now. Try again in a little while.'))
    }
    throw new Error(pick('مش قادر أبعت إيميل استرجاع كلمة المرور دلوقتي. جرّب تاني.', 'Could not send the reset email right now. Try again.'))
  }
}

/** True when this build has a Supabase project to talk to. */
export function serverAuthConfigured(): boolean {
  return serverConfigured && !!supabase
}

/** Opens a recovery session from the link Supabase mailed, in either link shape. */
export async function openRecoverySession(params: {
  accessToken?: string | null
  refreshToken?: string | null
  tokenHash?: string | null
  code?: string | null
}): Promise<boolean> {
  if (!supabase) return false
  if (params.accessToken && params.refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: params.accessToken,
      refresh_token: params.refreshToken,
    })
    return !error
  }
  if (params.tokenHash) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: params.tokenHash, type: 'recovery' })
    return !error
  }
  if (params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code)
    return !error
  }
  return false
}

/** Sets the new password on the recovery session the link opened. */
export async function updateServerPassword(password: string): Promise<void> {
  if (!supabase) throw new Error(pick('النسخة دي مش متوصلة بالسيرفر.', 'This build is not connected to the server.'))
  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    const message = error.message.toLowerCase()
    if (message.includes('password')) {
      throw new Error(pick('كلمة المرور ضعيفة. استخدم ٨ أحرف على الأقل فيها حرف كبير وصغير ورقم ورمز.', 'Weak password. Use 8+ characters with uppercase, lowercase, a number and a symbol.'))
    }
    throw new Error(pick('مش قادر أغيّر كلمة المرور دلوقتي. افتح اللينك اللي في الإيميل تاني.', 'Could not change the password now. Open the link in the email again.'))
  }
}
