'use client'

import { useCallback, useEffect, useState } from 'react'
import { DatabaseZap, RotateCcw } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'
import { serverConfigured } from '@/lib/supabase'
import { checkServerHealth, type ServerHealth } from '@/services/serverData'

/**
 * The project's database is on Supabase's free plan, which pauses after a week
 * with no use. A visitor arriving at a sleeping project should read that in one
 * line instead of a page that looks broken.
 */
export default function ServerStatusNotice() {
  const { t } = useLanguage()
  const [health, setHealth] = useState<ServerHealth | null>(null)
  const [checking, setChecking] = useState(false)

  const run = useCallback(async () => {
    setChecking(true)
    setHealth(await checkServerHealth())
    setChecking(false)
  }, [])

  useEffect(() => {
    if (serverConfigured) void run()
  }, [run])

  if (!serverConfigured || health === null || health === 'ok') return null

  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-start"
    >
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-600">
        <DatabaseZap size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-extrabold text-ink">
          {t('قاعدة البيانات نايمة دلوقتي', 'The database is asleep right now')}
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted">
          {health === 'unreachable'
            ? t(
              'مش قادر أوصل للسيرفر. اتأكد من الإنترنت وجرّب تاني.',
              'Could not reach the server. Check your connection and try again.',
            )
            : t(
              'الموقع على خطة مجانية، والمشروع بيدخل في سكون بعد أسبوع من غير استخدام. أول زيارة بتصحّيه وممكن تاخد دقيقة. جرّب تاني بعد شوية.',
              'The site runs on a free plan, and the project sleeps after a week without use. The first visit wakes it up, which can take a minute. Try again shortly.',
            )}
        </p>
      </div>
      <button type="button" onClick={() => void run()} className="btn-secondary shrink-0 !py-1.5 !text-[11px]" disabled={checking}>
        <RotateCcw size={13} className="inline" /> {checking ? t('بيتأكد...', 'Checking...') : t('حاول تاني', 'Try again')}
      </button>
    </div>
  )
}
