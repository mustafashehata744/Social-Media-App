import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'

/** A real (cross-device) account held by Supabase Auth. */
export interface ServerAccount {
  id: string
  email: string
}

/** The server-side profile row that every account gets on sign-up. */
export interface ServerProfile {
  display_name: string
  bio: string
  contact_code: string
}

export type ServerAuthError = 'invalid' | 'exists' | 'weak' | 'confirmation' | 'offline' | 'failed'

interface ServerAuthValue {
  /** False until the stored session has been read once. */
  ready: boolean
  account: ServerAccount | null
  profile: ServerProfile | null
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, displayName: string) => Promise<void>
  signOut: () => Promise<void>
  reloadProfile: () => Promise<void>
  applyProfile: (profile: ServerProfile) => void
}

const ServerAuthContext = createContext<ServerAuthValue | null>(null)

function fromSession(session: Session | null): ServerAccount | null {
  if (!session?.user) return null
  return { id: session.user.id, email: session.user.email ?? '' }
}

function fail(error: { message?: string } | null): ServerAuthError {
  const message = (error?.message ?? '').toLowerCase()
  if (message.includes('already registered') || message.includes('already been registered')) return 'exists'
  if (message.includes('password')) return 'weak'
  return 'failed'
}

export function ServerAuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!supabase)
  const [account, setAccount] = useState<ServerAccount | null>(null)
  const [profile, setProfile] = useState<ServerProfile | null>(null)

  const reloadProfile = useCallback(async () => {
    if (!supabase || !account) return
    const { data, error } = await supabase
      .from('chat_profiles')
      .select('display_name,bio,contact_code')
      .eq('id', account.id)
      .maybeSingle()
    if (!error) setProfile((data as ServerProfile | null) ?? null)
  }, [account])

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      setAccount(fromSession(data.session))
      setReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return
      setAccount(fromSession(session))
      setReady(true)
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!account) {
      setProfile(null)
      return
    }
    void reloadProfile()
  }, [account, reloadProfile])

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('offline')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) throw new Error('invalid')
  }, [])

  const signUp = useCallback(async (email: string, password: string, displayName: string) => {
    if (!supabase) throw new Error('offline')
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: displayName.trim() } },
    })
    if (error) throw new Error(fail(error))
    // With "Confirm email" off the account is usable immediately. If a project
    // ever turns confirmation back on, say so instead of pretending it worked.
    if (!data.session) throw new Error('confirmation')
    setAccount(fromSession(data.session))
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    // Local scope: the demo session in localStorage is a different thing and
    // must survive a real-account sign-out.
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) throw new Error('failed')
    setAccount(null)
    setProfile(null)
  }, [])

  const applyProfile = useCallback((next: ServerProfile) => setProfile(next), [])

  const value = useMemo(
    () => ({ ready, account, profile, signIn, signUp, signOut, reloadProfile, applyProfile }),
    [ready, account, profile, signIn, signUp, signOut, reloadProfile, applyProfile],
  )

  return <ServerAuthContext.Provider value={value}>{children}</ServerAuthContext.Provider>
}

export function useServerAuth(): ServerAuthValue {
  const context = useContext(ServerAuthContext)
  if (!context) throw new Error('useServerAuth must be used inside ServerAuthProvider')
  return context
}
