import { Navigate, Outlet, useLocation } from 'react-router-dom'
import Spinner from '@/components/ui/Spinner'
import { useAuth } from '@/context/AuthContext'
import { useServerAuth } from '@/context/ServerAuthContext'
import { useLanguage } from '@/context/LanguageContext'

/**
 * Keeps every signed-in route reachable for both products: a real Supabase
 * account (server mode) or the browser demo account (demo mode).
 */
export default function SessionRoute() {
  const { user, loading } = useAuth()
  const { account, ready } = useServerAuth()
  const { t } = useLanguage()
  const location = useLocation()

  if (loading || !ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas">
        <div className="flex flex-col items-center gap-3 text-muted">
          <Spinner size="lg" />
          <p className="text-sm font-bold">{t('جارٍ تحميل تواصل...', 'Loading Tawasol...')}</p>
        </div>
      </div>
    )
  }

  if (!account && !user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  return <Outlet />
}
