'use client'

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Info } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { isServerMode } from '@/services/auth.service'

/**
 * A demo session is not an account. When one is open, the sign-in and sign-up
 * pages say so, and offer the way back into the demo.
 */
export default function DemoSessionNotice() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const [demo, setDemo] = useState(false)

  // Read in an effect: the demo session lives in browser storage, so the first
  // paint must not depend on it.
  useEffect(() => {
    setDemo(!!user && !isServerMode())
  }, [user])

  if (!demo) return null

  return (
    <div className="mb-4 flex items-start gap-2 rounded-xl border border-line bg-surface-2 px-4 py-3 text-xs font-medium leading-6 text-muted">
      <Info size={15} className="mt-0.5 shrink-0" />
      <span>
        {t(
          'انت داخل بحساب تجريبي في المتصفح ده. سجّل دخول أو اعمل حساب حقيقي من هنا، أو ',
          'You are using the browser demo. Sign in or create a real account right here, or ',
        )}
        <Link to="/feed" className="link">{t('كمّل بالحساب التجريبي', 'keep using the demo')}</Link>
      </span>
    </div>
  )
}
