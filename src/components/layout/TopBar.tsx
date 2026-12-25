import { useEffect, useRef, useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { Bell, Bookmark, CalendarDays, FileText, History, Home, LogIn, LogOut, MessageCircle, Moon, Settings, ShieldCheck, Store, Sun, Users, UserRound } from 'lucide-react'
import Logo from '@/components/ui/Logo'
import Avatar from '@/components/ui/Avatar'
import CommandPalette from '@/components/ui/CommandPalette'
import ThemeToggle from '@/components/ui/ThemeToggle'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useTheme } from '@/context/ThemeContext'
import { unreadCount } from '@/services/notifications.service'
import { unreadMessagesCount } from '@/services/messages.service'
import { useDataVersion } from '@/hooks/useDataVersion'
import { useScrolled } from '@/hooks/useScrolled'
import { cn } from '@/lib/utils'
import { isModerator } from '@/services/moderation.service'
import { isServerMode } from '@/services/auth.service'

const links = [
  { to: '/feed', icon: Home, label: ['الرئيسية', 'Home'] },
  { to: '/friends', icon: Users, label: ['الأصدقاء', 'Friends'] },
  { to: '/messages', icon: MessageCircle, label: ['الرسائل', 'Messages'] },
  { to: '/notifications', icon: Bell, label: ['الإشعارات', 'Notifications'] },
]

export default function TopBar() {
  const { user, logout } = useAuth()
  const { t } = useLanguage()
  const { isDark, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const version = useDataVersion()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const progressRef = useRef<HTMLDivElement>(null)
  const scrolled = useScrolled(6)
  const notices = user ? unreadCount(user.id) : 0
  const messages = user ? unreadMessagesCount(user.id) : 0

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  // The hairline under the header shows how far down a long feed you are.
  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      const max = document.documentElement.scrollHeight - window.innerHeight
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
      if (progressRef.current) progressRef.current.style.width = `${(progress * 100).toFixed(2)}%`
    }
    const onScroll = () => { if (!frame) frame = window.requestAnimationFrame(read) }
    read()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    // The feed grows as posts load, so the line has to be redrawn without a scroll too.
    const observer = new ResizeObserver(onScroll)
    observer.observe(document.body)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      observer.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  if (!user) return null

  return (
    <header className={cn(
      'sticky top-0 z-50 border-b border-line backdrop-blur-md transition-[background-color,box-shadow] duration-300',
      scrolled ? 'bg-surface shadow-[0_12px_26px_-22px_rgba(28,25,23,.65)]' : 'bg-surface/95',
    )}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-3 sm:px-5">
        <NavLink to="/feed" className="group shrink-0 transition-transform duration-200 active:scale-95">
          <Logo compact className="sm:hidden" />
          <Logo className="hidden sm:inline-flex" />
        </NavLink>
        <div className="min-w-0 flex-1"><CommandPalette /></div>

        <div className="mr-auto hidden items-center gap-1.5 md:flex" data-version={version}>
          {links.map(({ to, icon: Icon, label: labels }) => {
            const label = t(labels[0], labels[1])
            return (
            <NavLink
              key={to}
              to={to}
              title={label}
              aria-label={to === '/messages' && messages > 0
                ? `${label} ${messages}`
                : to === '/notifications' && notices > 0
                  ? `${label} ${notices}`
                  : label}
              className={({ isActive }) => cn(
                'relative grid h-10 w-10 place-items-center rounded-xl transition',
                isActive ? 'bg-primary-soft text-primary' : 'bg-surface-2 text-muted hover:text-ink',
              )}
            >
              <Icon size={20} />
              {to === '/messages' && messages > 0 && <Badge count={messages} overflow={t('٩+', '9+')} />}
              {to === '/notifications' && notices > 0 && <Badge count={notices} overflow={t('٩+', '9+')} />}
            </NavLink>
            )
          })}
        </div>

        <ThemeToggle className="hidden sm:grid" />

        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((open) => !open)}
            className="flex items-center gap-2 rounded-full p-0.5 transition hover:bg-surface-2"
            aria-label={t('قائمة الحساب', 'Account menu')}
            aria-expanded={menuOpen}
          >
            <Avatar user={user} size="sm" verified={user.verified} />
          </button>

          {menuOpen && (
            <div data-testid="account-menu" className="absolute end-0 top-full mt-2 w-60 max-w-[calc(100vw-1rem)] animate-pop-in overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
              <div className="border-b border-line px-4 py-3">
                <p className="truncate text-sm font-extrabold leading-6 text-ink">{user.name}</p>
                <p className="truncate text-xs leading-5 text-muted">{user.email}</p>
              </div>
              <div className="p-1.5">
                <MenuItem icon={UserRound} label={t('الملف الشخصي', 'Profile')} onClick={() => { setMenuOpen(false); navigate(`/profile/${user.id}`) }} />
                <MenuItem icon={Bookmark} label={t('المحفوظات', 'Saved')} onClick={() => { setMenuOpen(false); navigate('/saved') }} />
                <MenuItem icon={FileText} label={t('المسودات والمجدولة', 'Drafts & scheduled')} onClick={() => { setMenuOpen(false); navigate('/drafts') }} />
                <MenuItem icon={History} label={t('ذكرياتي', 'Memories')} onClick={() => { setMenuOpen(false); navigate('/memories') }} />
                <MenuItem icon={Store} label={t('السوق', 'Marketplace')} onClick={() => { setMenuOpen(false); navigate('/marketplace') }} />
                <MenuItem icon={CalendarDays} label={t('الإيفنتات', 'Events')} onClick={() => { setMenuOpen(false); navigate('/events') }} />
                {isModerator(user.id) && (
                  <MenuItem icon={ShieldCheck} label={t('الإدارة', 'Moderation')} onClick={() => { setMenuOpen(false); navigate('/moderation') }} />
                )}
                <MenuItem
                  icon={isDark ? Sun : Moon}
                  label={isDark ? t('الوضع الفاتح', 'Light mode') : t('الوضع الداكن', 'Dark mode')}
                  onClick={() => { setMenuOpen(false); toggleTheme() }}
                />
                <MenuItem icon={Settings} label={t('الإعدادات', 'Settings')} onClick={() => { setMenuOpen(false); navigate('/settings') }} />
                {!isServerMode() && (
                  <MenuItem icon={LogIn} label={t('تسجيل الدخول بحساب حقيقي', 'Sign in with a real account')} onClick={() => { setMenuOpen(false); navigate('/login') }} />
                )}
                <MenuItem icon={LogOut} label={t('تسجيل الخروج', 'Sign out')} danger onClick={() => { setMenuOpen(false); logout(); navigate('/login') }} />
              </div>
            </div>
          )}
        </div>
      </div>
      <div
        ref={progressRef}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 start-0 h-[2px] w-0 bg-primary/60"
      />
    </header>
  )
}

function Badge({ count, overflow }: { count: number; overflow: string }) {
  return (
    <span aria-hidden="true" className="absolute -left-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
      {count > 9 ? overflow : count}
    </span>
  )
}

function MenuItem({ icon: Icon, label, onClick, danger }: {
  icon: typeof UserRound; label: string; onClick: () => void; danger?: boolean
}) {
  return (
    <button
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
