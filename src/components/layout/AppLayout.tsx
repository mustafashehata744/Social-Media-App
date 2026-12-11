import { useCallback, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import TopBar from './TopBar'
import MobileNav from './MobileNav'
import RightSidebar from './RightSidebar'
import AIChatWidget from '@/components/ai/AIChatWidget'
import { useAuth } from '@/context/AuthContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { useScheduler } from '@/hooks/useScheduler'
import { useToast } from '@/context/ToastContext'
import { useLanguage } from '@/context/LanguageContext'
import { getSettingsSync } from '@/services/settings.service'

export default function AppLayout() {
  const { user } = useAuth()
  const { toast } = useToast()
  const { t } = useLanguage()
  const version = useDataVersion()
  const userId = user?.id
  const { pathname } = useLocation()
  // The floating assistant overlaps the message composer on small screens,
  // so it stays available on every page except the messages view.
  const hideAssistant = pathname.startsWith('/messages')

  const onScheduledPublished = useCallback((count: number) => {
    toast(count > 1
      ? t(`تم نشر ${count} منشورات مجدولة`, `${count} scheduled posts are now live`)
      : t('تم نشر منشورك المجدول', 'Your scheduled post is live'))
  }, [toast, t])
  useScheduler(userId, onScheduledPublished)

  useEffect(() => {
    const selected = userId ? getSettingsSync(userId).background ?? 'default' : 'default'
    Array.from(document.body.classList)
      .filter((name) => name.startsWith('bg-'))
      .forEach((name) => document.body.classList.remove(name))
    if (selected !== 'default') document.body.classList.add(`bg-${selected}`)
  }, [userId, version])

  return (
    <div className="min-h-screen">
      <TopBar />
      <div className="mx-auto flex max-w-6xl items-start gap-5 px-3 pb-28 pt-4 sm:px-5 md:pb-12">
        <main className="min-w-0 flex-1 animate-fade-in">
          <Outlet />
        </main>
        <aside className="sticky top-20 hidden w-[300px] shrink-0 lg:block">
          <RightSidebar />
        </aside>
      </div>
      <MobileNav />
      {!hideAssistant && <AIChatWidget />}
    </div>
  )
}
