import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Bell, CalendarDays, Globe2, Home, LogOut, MessageCircle, Settings, Store, UserRound, Users } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import LanguageToggle from '@/components/ui/LanguageToggle'
import Logo from '@/components/ui/Logo'
import ThemeToggle from '@/components/ui/ThemeToggle'
import { useLanguage } from '@/context/LanguageContext'
import { useServerAuth } from '@/context/ServerAuthContext'
import { listConversations, unreadMessagesCount } from '@/services/messages.service'
import { loadServerNotifications, subscribeServerNotifications } from '@/services/notifications.server'
import { cn } from '@/lib/utils'

const links = [
  { to: '/feed', icon: Home, label: ['الرئيسية', 'Home'] },
  { to: '/friends', icon: Users, label: ['الأصدقاء', 'Friends'] },
  { to: '/messages', icon: MessageCircle, label: ['الرسائل', 'Messages'] },
  { to: '/notifications', icon: Bell, label: ['الإشعارات', 'Notifications'] },
  { to: '/marketplace', icon: Store, label: ['السوق', 'Marketplace'] },
  { to: '/events', icon: CalendarDays, label: ['الإيفنتات', 'Events'] },
]

/** Unread counts for the real-account shell: notifications, plus unread messages. */
function useBadges(accountId: string | undefined) {
  const [counts, setCounts] = useState({ notices: 0, messages: 0 })
  const revision = useRef(0)
  const refresh = useCallback(async () => {
    if (!accountId) return
    const ticket = ++revision.current
    try {
      const notices = await loadServerNotifications(accountId)
      await listConversations(accountId)
      if (ticket !== revision.current) return
      setCounts({
        notices: notices.filter((notice) => !notice.read).length,
        messages: unreadMessagesCount(accountId),
      })
    } catch {
      /* A badge is not worth an error banner. */
    }
  }, [accountId])
  useEffect(() => {
    if (!accountId) return
    void refresh()
    const timer = window.setInterval(() => void refresh(), 30_000)
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    // A new notice or message arrives live, so the badge moves on its own.
    const stopNotices = subscribeServerNotifications(() => void refresh())
    return () => {
      revision.current += 1
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      stopNotices()
    }
  }, [accountId, refresh])
  return counts
}

export default function ServerLayout() {
  const { t } = useLanguage()
  const { account, profile, signOut } = useServerAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const counts = useBadges(account?.id)
  const person = { id: account?.id ?? 'server', name: profile?.display_name ?? account?.email ?? '', avatar: '' }

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  async function leave() {
    setMenuOpen(false)
    try {
      await signOut()
    } finally {
      navigate('/account/login', { replace: true })
    }
  }

  const badge = (to: string) => (to === '/messages' ? counts.messages : to === '/notifications' ? counts.notices : 0)

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 border-b border-line bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-5">
          <NavLink to="/feed" className="shrink-0" aria-label={t('الرئيسية', 'Home')}>
            <Logo compact className="sm:hidden" />
            <Logo className="hidden sm:inline-flex" />
          </NavLink>
          <span
            className="hidden shrink-0 items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 sm:inline-flex"
            title={t('حساب حقيقي على السيرفر: بياناتك بتتزامن بين الأجهزة', 'A real account on the server: your data syncs across devices')}
          >
            <Globe2 size={12} /> {t('حساب حقيقي', 'Real account')}
          </span>

          <div className="ms-auto flex items-center gap-1.5" data-testid="server-nav">
            {links.map(({ to, icon: Icon, label }) => {
              const count = badge(to)
              const text = t(label[0], label[1])
              return (
                <NavLink
                  key={to}
                  to={to}
                  title={text}
                  aria-label={count > 0 ? `${text} ${count}` : text}
                  className={({ isActive }) => cn(
                    'relative hidden h-10 w-10 place-items-center rounded-xl transition md:grid',
                    isActive ? 'bg-primary-soft text-primary' : 'bg-surface-2 text-muted hover:text-ink',
                  )}
                >
                  <Icon size={20} />
                  {count > 0 && (
                    <span aria-hidden="true" className="absolute -left-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                      {count > 9 ? t('٩+', '9+') : count}
                    </span>
                  )}
                </NavLink>
              )
            })}
          </div>

          <LanguageToggle />
          <ThemeToggle className="hidden sm:grid" />

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="flex items-center gap-2 rounded-full p-0.5 transition hover:bg-surface-2"
              aria-label={t('قائمة الحساب', 'Account menu')}
              aria-expanded={menuOpen}
            >
              <Avatar user={person} size="sm" />
            </button>
            {menuOpen && (
              <div data-testid="server-account-menu" className="absolute end-0 top-full mt-2 w-64 max-w-[calc(100vw-1rem)] animate-pop-in overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
                <div className="border-b border-line px-4 py-3">
                  <p className="truncate text-sm font-extrabold leading-6 text-ink">{profile?.display_name ?? t('حساب جديد', 'New account')}</p>
                  <p className="truncate text-xs leading-5 text-muted" dir="ltr">{account?.email}</p>
                </div>
                <div className="p-1.5">
                  <Item icon={UserRound} label={t('الملف الشخصي', 'Profile')} onClick={() => { setMenuOpen(false); navigate('/profile') }} />
                  <Item icon={Store} label={t('السوق', 'Marketplace')} onClick={() => { setMenuOpen(false); navigate('/marketplace') }} />
                  <Item icon={CalendarDays} label={t('الإيفنتات', 'Events')} onClick={() => { setMenuOpen(false); navigate('/events') }} />
                  <Item icon={Settings} label={t('الإعدادات', 'Settings')} onClick={() => { setMenuOpen(false); navigate('/settings') }} />
                  <Item icon={LogOut} label={t('تسجيل الخروج', 'Sign out')} danger onClick={() => void leave()} />
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-3xl px-3 pb-28 pt-4 sm:px-5 md:pb-12">
        <main className="min-w-0 animate-fade-in">
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
        <div className="grid grid-cols-5">
          {[links[0], links[1], links[2], links[3], { to: '/profile', icon: UserRound, label: ['بروفايلي', 'Profile'] }].map(({ to, icon: Icon, label }) => {
            const count = badge(to)
            const text = t(label[0], label[1])
            return (
              <NavLink
                key={to}
                to={to}
                aria-label={count > 0 ? `${text} ${count}` : text}
                className={({ isActive }) => cn('relative flex flex-col items-center gap-1 py-2.5 text-[10px] font-bold transition', isActive ? 'text-primary' : 'text-muted')}
              >
                <span className="relative">
                  <Icon size={21} strokeWidth={2} />
                  {count > 0 && (
                    <span className="absolute -left-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-0.5 text-[9px] text-white">
                      {count > 9 ? t('٩+', '9+') : count}
                    </span>
                  )}
                </span>
                {text}
              </NavLink>
            )
          })}
        </div>
      </nav>
    </div>
  )
}

function Item({ icon: Icon, label, onClick, danger }: { icon: typeof UserRound; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-bold transition hover:bg-surface-2',
        danger ? 'text-rose-500' : 'text-ink',
      )}
    >
      <Icon size={17} /> {label}
    </button>
  )
}
