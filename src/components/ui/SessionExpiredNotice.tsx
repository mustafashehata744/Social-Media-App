import { useState } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { consumeSessionExpired } from '@/lib/session'

/** One plain line when the visitor was signed in and the session has ended. */
export default function SessionExpiredNotice() {
  const { t } = useLanguage()
  const [expired] = useState(consumeSessionExpired)
  if (!expired) return null
  return (
    <p role="status" className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-bold text-amber-700 dark:text-amber-300">
      {t('انتهت جلستك. سجّل الدخول تاني.', 'Your session ended. Sign in again.')}
    </p>
  )
}
