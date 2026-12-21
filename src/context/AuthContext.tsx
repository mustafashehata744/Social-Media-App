import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as authService from '@/services/auth.service'
import { restoreServerSession } from '@/services/auth.server'
import { updateUser as updateUserService } from '@/services/users.service'
import { getSettingsSync } from '@/services/settings.service'
import { SESSION_LOST_EVENT, markSessionExpired } from '@/lib/session'
import { useTheme } from './ThemeContext'
import type { RegisterInput } from '@/services/auth.service'
import type { User } from '@/types'

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => void
  updateProfile: (patch: Partial<User>) => Promise<void>
  refresh: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const { syncWithSettings } = useTheme()

  useEffect(() => {
    let alive = true
    const settle = (next: User | null) => {
      if (!alive) return
      setUser(next)
      if (next) syncWithSettings(getSettingsSync(next.id))
      setLoading(false)
    }
    const current = authService.getCurrentUser()
    // The browser demo keeps its own session in local storage and needs no check.
    if (current && !authService.isServerMode()) {
      settle(current)
      return () => { alive = false }
    }
    // A real account's profile is only a cache. Confirm the Supabase session
    // first: without it every server call runs unauthenticated and the app would
    // draw a signed-in shell over a feed it cannot read.
    void restoreServerSession()
      .then((restored) => {
        if (!restored && current) markSessionExpired()
        settle(restored)
      })
      .catch(() => settle(current))
    return () => { alive = false }
  }, [syncWithSettings])

  // A server call that comes back unauthenticated means the session ended while
  // the tab was open: sign out here, and the protected routes send the visitor to
  // the login page with a plain line instead of a raw server error.
  useEffect(() => {
    const onLost = () => {
      authService.logout()
      setUser(null)
    }
    window.addEventListener(SESSION_LOST_EVENT, onLost)
    return () => window.removeEventListener(SESSION_LOST_EVENT, onLost)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const next = await authService.login(email, password)
    setUser(next)
    syncWithSettings(getSettingsSync(next.id))
  }, [syncWithSettings])

  const register = useCallback(async (input: RegisterInput) => {
    const next = await authService.register(input)
    setUser(next)
    syncWithSettings(getSettingsSync(next.id))
  }, [syncWithSettings])

  const logout = useCallback(() => {
    authService.logout()
    setUser(null)
  }, [])

  const updateProfile = useCallback(async (patch: Partial<User>) => {
    if (!user) return
    setUser(await updateUserService(user.id, patch))
  }, [user])

  const refresh = useCallback(() => setUser(authService.getCurrentUser()), [])

  const value = useMemo(
    () => ({ user, loading, login, register, logout, updateProfile, refresh }),
    [user, loading, login, register, logout, updateProfile, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
