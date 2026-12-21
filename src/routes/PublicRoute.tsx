import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import Spinner from '@/components/ui/Spinner'
import { useAuth } from '@/context/AuthContext'
import { isServerMode } from '@/services/auth.service'

interface PublicRouteProps {
  children?: ReactNode
  /**
   * Keep this page reachable while a browser-demo session is open.
   *
   * The demo account lives in this browser only and is not an account, so a
   * visitor who tried the demo must still be able to open the sign-in and
   * sign-up pages and use a real one. Only a real account skips them.
   */
  allowDemo?: boolean
}

export default function PublicRoute({ children, allowDemo = false }: PublicRouteProps) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="grid min-h-screen place-items-center"><Spinner size="lg" /></div>

  const demoOnly = !!user && !isServerMode()
  if (user && !(allowDemo && demoOnly)) {
    // Someone who signed in from a shared post link goes back to that post,
    // not to the top of the feed.
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/feed'} replace />
  }
  return <>{children}</>
}
