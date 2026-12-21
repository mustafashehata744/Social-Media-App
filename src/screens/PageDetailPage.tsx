import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Flag, Send, Users } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import EmptyState from '@/components/ui/EmptyState'
import PostCard from '@/components/posts/PostCard'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { getPage, setPageFollow } from '@/services/community.service'
import { createPost } from '@/services/posts.service'
import { getPostsByAuthor } from '@/services/posts.local'
import { getUser } from '@/services/users.service'

export default function PageDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { t } = useLanguage()
  const { toast } = useToast()
  useDataVersion()
  const [text, setText] = useState('')
  const [posting, setPosting] = useState(false)
  const [tick, setTick] = useState(0)

  if (!user) return null
  const page = id ? getPage(id) : undefined
  if (!page) {
    return <EmptyState icon={Flag} title={t('الصفحة مش موجودة', 'Page not found')} description={t('يمكن اتحذفت أو اللينك غلط.', 'It may have been removed, or the link is wrong.')} />
  }

  const owner = getUser(page.ownerId)
  const following = page.followerIds.includes(user.id)
  const mine = page.ownerId === user.id
  const posts = getPostsByAuthor(page.ownerId, user.id)

  async function publish(event: FormEvent) {
    event.preventDefault()
    if (!user || !text.trim() || posting || !page) return
    setPosting(true)
    try {
      await createPost(user.id, text)
      setText('')
      toast(t('تم نشر المنشور', 'Posted'))
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setPosting(false)
    }
  }

  function toggle() {
    if (!user) return
    setPageFollow(page!.id, user.id, !following)
    toast(following ? t('ألغيت المتابعة', 'You unfollowed the page') : t('تابعت الصفحة', 'You follow the page'))
  }

  return (
    <div className="space-y-4">
      <Link to="/pages" className="inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-ink">
        <ArrowRight size={14} /> {t('كل الصفحات', 'All pages')}
      </Link>

      <header className="card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold text-ink">{page.name}</h1>
            <p className="mt-0.5 text-[11px] font-bold text-primary">{page.category}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted">{page.description}</p>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-muted">
              <Users size={13} /> {t(`${page.followerIds.length} متابع`, `${page.followerIds.length} followers`)}
              {owner && <> · {t('يديرها', 'Run by')} <Link to={`/profile/${owner.id}`} className="text-primary hover:underline">{owner.name}</Link></>}
            </p>
          </div>
          {!mine && (
            <button onClick={toggle} className={following ? 'btn-ghost shrink-0' : 'btn-primary shrink-0'}>
              {following ? t('إلغاء المتابعة', 'Unfollow') : t('متابعة', 'Follow')}
            </button>
          )}
        </div>
      </header>

      {mine && (
        <form onSubmit={publish} className="card flex items-center gap-2 p-4">
          <Avatar user={user} size="sm" />
          <input value={text} onChange={(event) => setText(event.target.value)} placeholder={t('اكتب حاجة على الصفحة...', 'Write something on the page...')} className="input min-w-0 flex-1 py-2.5" aria-label={t('منشور على الصفحة', 'Page post')} />
          <button type="submit" className="btn-primary h-10 w-10 !px-0" disabled={!text.trim() || posting} aria-label={t('نشر', 'Post')}>
            <Send size={16} />
          </button>
        </form>
      )}

      {posts.length === 0 ? (
        <EmptyState icon={Flag} title={t('مفيش منشورات لسه', 'No posts yet')} description={t('أول ما تنشر الصفحة حاجة هتلاقيها هنا.', 'Once the page posts something, it shows up here.')} />
      ) : (
        <div className="space-y-4">
          {posts.map((post) => <PostCard key={`${post.id}-${tick}`} post={post} onChange={() => setTick((value) => value + 1)} />)}
        </div>
      )}
    </div>
  )
}
