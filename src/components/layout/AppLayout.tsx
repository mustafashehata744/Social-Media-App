import { useCallback, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import TopBar from './TopBar'
import ServerStatusNotice from '@/components/system/ServerStatusNotice'
import MobileNav from './MobileNav'
import ScrollTopButton from '@/components/ui/ScrollTopButton'
import RightSidebar from './RightSidebar'
import { useAuth } from '@/context/AuthContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { useScheduler } from '@/hooks/useScheduler'
import { useToast } from '@/context/ToastContext'
import { useLanguage } from '@/context/LanguageContext'
import { getSettingsSync } from '@/services/settings.service'

const TABS = ['/feed', '/friends', '/messages', '/notifications']

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number
  cancelIdleCallback?: (handle: number) => void
}

export default function AppLayout({ children }: { children?: ReactNode }) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { toast } = useToast()
  const { t } = useLanguage()
  const version = useDataVersion()
  const userId = user?.id
  const { pathname } = useLocation()
  const touchStart = useRef<{ x: number; y: number; skip: boolean } | null>(null)

  // Swiping across the page moves between the main tabs, in the reading direction.
  const onTouchStart = useCallback((event: React.TouchEvent) => {
    const touch = event.touches[0]
    const target = event.target as HTMLElement
    const skip = Boolean(target.closest('.no-scrollbar, [data-no-swipe]'))
    touchStart.current = { x: touch.clientX, y: touch.clientY, skip }
  }, [])

  const onTouchEnd = useCallback((event: React.TouchEvent) => {
    const start = touchStart.current
    touchStart.current = null
    if (!start || start.skip) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.x
    const dy = touch.clientY - start.y
    if (Math.abs(dx) < 80 || Math.abs(dy) > 60) return
    const index = TABS.indexOf(pathname)
    if (index === -1) return
    const rtl = document.documentElement.dir === 'rtl'
    const forward = rtl ? dx > 0 : dx < 0
    const next = TABS[index + (forward ? 1 : -1)]
    if (next) navigate(next)
  }, [navigate, pathname])

  const onScheduledPublished = useCallback((count: number) => {
    toast(count > 1
      ? t(`تم نشر ${count} منشورات مجدولة`, `${count} scheduled posts are now live`)
      : t('تم نشر منشورك المجدول', 'Your scheduled post is live'))
  }, [toast, t])
  useScheduler(userId, onScheduledPublished)

  // Warm the profile screen once the page is idle: a tap on an author's photo or
  // name should render the profile straight away, with no spinner in between.
  useEffect(() => {
    const warm = () => { void import('@/screens/ProfilePage') }
    const idle = (window as IdleWindow).requestIdleCallback
    if (typeof idle === 'function') {
      const handle = idle(warm, { timeout: 4000 })
      return () => (window as IdleWindow).cancelIdleCallback?.(handle)
    }
    const timer = window.setTimeout(warm, 1500)
    return () => window.clearTimeout(timer)
  }, [])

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
      <MobileNav />
      <ScrollTopButton />
      <div
        className="mx-auto flex max-w-6xl items-start gap-5 px-3 pb-10 pt-4 sm:px-5"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <main className="min-w-0 flex-1 animate-fade-in">
          <ServerStatusNotice />
          {children}
        </main>
        <aside className="sticky top-20 hidden w-[300px] shrink-0 lg:block">
          <RightSidebar />
        </aside>
      </div>
    </div>
  )
}
