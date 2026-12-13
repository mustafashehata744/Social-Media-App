import { Navigate } from 'react-router-dom'
import { useServerAuth } from '@/context/ServerAuthContext'
import ServerLoginPage from './ServerLoginPage'

/**
 * The pilot link he may have shared: `#/server-chat`. It still works, and now
 * lands in the merged app instead of a side page.
 */
export default function ServerEntryPage() {
  const { account } = useServerAuth()
  if (account) return <Navigate to="/feed" replace />
  return <ServerLoginPage entry />
}
