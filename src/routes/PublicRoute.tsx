import { Navigate, Outlet, useLocation } from 'react-router-dom'
import Spinner from '@/components/ui/Spinner'
import { useAuth } from '@/context/AuthContext'
import { useServerAuth } from '@/context/ServerAuthContext'

export default function PublicRoute() {
  const { user, loading } = useAuth()
  const { account, ready } = useServerAuth()
  const location = useLocation()
  if (loading || !ready) return <div className="grid min-h-screen place-items-center"><Spinner size="lg" /></div>
  if (account || user) {
    // Someone who signed in from a shared post link goes back to that post,
    // not to the top of the feed.
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/feed'} replace />
  }
  return <Outlet />
}
