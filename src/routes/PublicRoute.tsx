import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import Spinner from '@/components/ui/Spinner'
import { useAuth } from '@/context/AuthContext'

export default function PublicRoute({ children }: { children?: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="grid min-h-screen place-items-center"><Spinner size="lg" /></div>
  if (user) {
    // Someone who signed in from a shared post link goes back to that post,
    // not to the top of the feed.
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/feed'} replace />
  }
  return <>{children}</>
}
