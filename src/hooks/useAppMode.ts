import { useAuth } from '@/context/AuthContext'
import { useServerAuth } from '@/context/ServerAuthContext'

/**
 * Which product the visitor is looking at:
 * - `server`: a real Supabase account, shared across devices.
 * - `demo`: the browser-only demo account, stored in localStorage.
 * - `guest`: signed out.
 * A real account always wins, so a leftover demo session can never hide it.
 */
export type AppMode = 'server' | 'demo' | 'guest'

export function useAppMode(): AppMode {
  const { user } = useAuth()
  const { account } = useServerAuth()
  if (account) return 'server'
  if (user) return 'demo'
  return 'guest'
}
