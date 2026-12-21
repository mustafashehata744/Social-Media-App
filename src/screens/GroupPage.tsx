import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Send, Users } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import EmptyState from '@/components/ui/EmptyState'
import PostCard from '@/components/posts/PostCard'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { getGroup, setGroupMembership } from '@/services/community.service'
import { createPost } from '@/services/posts.service'
import { getPostsByGroup } from '@/services/posts.local'
import { getUser } from '@/services/users.service'

export default function GroupPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { t } = useLanguage()
  const { toast } = useToast()
  useDataVersion()
  const [text, setText] = useState('')
  const [posting, setPosting] = useState(false)
  const [tick, setTick] = useState(0)

  if (!user) return null
  const group = id ? getGroup(id) : undefined
  if (!group) {
    return <EmptyState icon={Users} title={t('المجموعة مش موجودة', 'Group not found')} description={t('يمكن اتحذفت أو اللينك غلط.', 'It may have been removed, or the link is wrong.')} />
  }

  const joined = group.memberIds.includes(user.id)
  const posts = getPostsByGroup(group.id)

  async function publish(event: FormEvent) {
    event.preventDefault()
    if (!user || !text.trim() || posting || !group) return
    setPosting(true)
    try {
      await createPost(user.id, text, [], undefined, undefined, 'public', undefined, group.id)
      setText('')
      toast(t('تم نشر المنشور في المجموعة', 'Posted to the group'))
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setPosting(false)
    }
  }

  function toggle() {
    if (!user) return
    setGroupMembership(group!.id, user.id, !joined)
    toast(joined ? t('خرجت من المجموعة', 'You left the group') : t('انضممت للمجموعة', 'You joined the group'))
  }

  return (
    <div className="space-y-4">
      <Link to="/groups" className="inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-ink">
        <ArrowRight size={14} /> {t('كل المجموعات', 'All groups')}
      </Link>

      <header className="card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold text-ink">{group.name}</h1>
            <p className="mt-1 text-sm leading-relaxed text-muted">{group.description}</p>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-muted">
              <Users size={13} /> {t(`${group.memberIds.length} عضو`, `${group.memberIds.length} members`)}
            </p>
          </div>
          <button onClick={toggle} className={joined ? 'btn-ghost shrink-0' : 'btn-primary shrink-0'}>
            {joined ? t('خروج', 'Leave') : t('انضمام', 'Join')}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {group.memberIds.map((memberId) => {
            const member = getUser(memberId)
            return (
              <Link key={memberId} to={`/profile/${memberId}`} className="flex items-center gap-1.5 rounded-full bg-surface-2 px-2 py-1 text-[11px] font-bold text-ink">
                <Avatar user={member} size="sm" /> {member?.name ?? t('مستخدم', 'User')}
              </Link>
            )
          })}
        </div>
      </header>

      {joined && (
        <form onSubmit={publish} className="card flex items-center gap-2 p-4">
          <Avatar user={user} size="sm" />
          <input value={text} onChange={(event) => setText(event.target.value)} placeholder={t('اكتب حاجة للمجموعة...', 'Write something to the group...')} className="input min-w-0 flex-1 py-2.5" aria-label={t('منشور في المجموعة', 'Group post')} />
          <button type="submit" className="btn-primary h-10 w-10 !px-0" disabled={!text.trim() || posting} aria-label={t('نشر', 'Post')}>
            <Send size={16} />
          </button>
        </form>
      )}

      {posts.length === 0 ? (
        <EmptyState icon={Users} title={t('مفيش منشورات لسه', 'No posts yet')} description={joined ? t('ابدأ أول منشور في المجموعة.', 'Start the first post in the group.') : t('انضم للمجموعة عشان تنشر فيها.', 'Join the group to post in it.')} />
      ) : (
        <div className="space-y-4">
          {posts.map((post) => <PostCard key={`${post.id}-${tick}`} post={post} onChange={() => setTick((value) => value + 1)} />)}
        </div>
      )}
    </div>
  )
}
