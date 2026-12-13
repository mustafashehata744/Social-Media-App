import { Bookmark, CalendarDays, FileText, Flag, Hash, History, Home, Search, Store, UserPlus, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import Avatar from '@/components/ui/Avatar'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { getTrendingTags } from '@/services/posts.service'
import { getFriendIds, getOutgoingRequests, searchUsers, sendFriendRequest } from '@/services/users.service'

export default function RightSidebar() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const { toast } = useToast()
  useDataVersion()

  if (!user) return null
  const friendIds = getFriendIds(user.id)
  const outgoing = getOutgoingRequests(user.id).map((request) => request.toId)
  const suggestions = searchUsers('', user.id)
    .filter((item) => !friendIds.includes(item.id) && !outgoing.includes(item.id))
    .slice(0, 3)
  const tags = getTrendingTags(5)

  const shortcuts = [
    { to: '/feed', icon: Home, label: t('الرئيسية', 'Home') },
    { to: '/friends', icon: Users, label: t('أصدقاء', 'Friends') },
    { to: '/saved', icon: Bookmark, label: t('محفوظات', 'Saved') },
    { to: '/marketplace', icon: Store, label: t('سوق', 'Marketplace') },
    { to: '/events', icon: CalendarDays, label: t('إيفنتات', 'Events') },
    { to: '/groups', icon: Users, label: t('مجموعات', 'Groups') },
    { to: '/pages', icon: Flag, label: t('صفحات', 'Pages') },
    { to: '/memories', icon: History, label: t('ذكريات', 'Memories') },
    { to: '/drafts', icon: FileText, label: t('مسودات', 'Drafts') },
    { to: '/search', icon: Search, label: t('بحث', 'Search') },
  ]

  return (
    <div className="space-y-4">
      <nav aria-label={t('اختصارات', 'Shortcuts')} className="card p-2">
        <ul className="space-y-0.5">
          {shortcuts.map(({ to, icon: Icon, label }) => (
            <li key={to}>
              <Link to={to} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-bold text-ink transition hover:bg-surface-2">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary-soft text-primary"><Icon size={16} /></span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-ink">{t('أشخاص قد تعرفهم', 'People you may know')}</h2>
          <Link to="/friends" className="text-xs font-bold text-primary hover:underline">{t('عرض الكل', 'See all')}</Link>
        </div>
        <div className="space-y-3">
          {suggestions.length === 0 && <p className="text-xs text-muted">{t('لا توجد اقتراحات حاليًا', 'No suggestions right now')}</p>}
          {suggestions.map((person) => (
            <div key={person.id} className="flex items-center gap-2.5">
              <Link to={`/profile/${person.id}`}><Avatar user={person} size="sm" verified={person.verified} /></Link>
              <div className="min-w-0 flex-1">
                <Link to={`/profile/${person.id}`} className="block truncate text-xs font-bold text-ink hover:text-primary">{person.name}</Link>
                <p className="truncate text-[11px] text-muted">{person.work || t('عضو في Vynk', 'Vynk member')}</p>
              </div>
              <button
                onClick={async () => {
                  try {
                    await sendFriendRequest(user.id, person.id)
                    toast('تم إرسال طلب الصداقة', 'success')
                  } catch (error) {
                    toast((error as Error).message, 'error')
                  }
                }}
                className="grid h-8 w-8 place-items-center rounded-lg bg-primary-soft text-primary transition hover:bg-primary hover:text-white"
                aria-label={t(`إضافة ${person.name}`, `Add ${person.name}`)}
                title={t('إضافة صديق', 'Add friend')}
              >
                <UserPlus size={16} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {tags.length > 0 && (
        <section className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-ink">{t('وسوم رائجة', 'Trending tags')}</h2>
            <Link to="/search" className="text-xs font-bold text-primary hover:underline">{t('استكشف', 'Explore')}</Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {tags.map(({ tag, count }) => (
              <Link key={tag} to={`/tag/${tag}`} className="flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-bold text-ink transition hover:bg-primary-soft hover:text-primary">
                <Hash size={12} className="text-primary" /> {tag}
                <span className="text-[10px] text-muted">{count}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-xl border border-line bg-surface p-5">
        <span className="mb-2 inline-flex items-center rounded-full bg-primary-soft px-2.5 py-1 text-[10px] font-bold text-primary">
          {t('مساعد الكتابة', 'Writing helper')}
        </span>
        <h3 className="text-sm font-extrabold text-ink">{t('مساعد Vynk', 'Vynk assistant')}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {t('اكتب منشورًا، حسّن صياغته، ترجمه، أو اسأله أي سؤال. المساعد جاهز أسفل الشاشة.', 'Draft or improve a post, translate it, or ask a question. The assistant is at the bottom of the screen.')}
        </p>
      </section>

      <p className="px-2 text-center text-[11px] leading-relaxed text-muted">
        {t('Vynk ©', 'Vynk ©')} {new Date().getFullYear()} — {t('مشروع واجهة أمامية', 'A front-end project')}
      </p>
    </div>
  )
}
