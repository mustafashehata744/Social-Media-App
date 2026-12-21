import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowRight, Send, Users } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import EmptyState from '@/components/ui/EmptyState'
import PostCard from '@/components/posts/PostCard'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { getGroup, groupMembers, loadGroup, setGroupMembership } from '@/services/community.service'
import { createPost, listGroupPosts } from '@/services/posts.service'
import type { CommunityGroup, Post, User } from '@/types'

export default function GroupPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { t } = useLanguage()
  const { toast } = useToast()
  const version = useDataVersion()
  const [text, setText] = useState('')
  const [posting, setPosting] = useState(false)
  const [tick, setTick] = useState(0)
  const [group, setGroup] = useState<CommunityGroup | undefined>(() => (id ? getGroup(id) : undefined))
  const [members, setMembers] = useState<User[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!id) return
    const [nextGroup, nextPosts] = await Promise.all([
      loadGroup(id).catch(() => undefined),
      listGroupPosts(id, user?.id).catch(() => [] as Post[]),
    ])
    setGroup(nextGroup)
    setPosts(nextPosts)
    setMembers(nextGroup ? await groupMembers(id).catch(() => [] as User[]) : [])
    setLoading(false)
  }, [id, user?.id])

  useEffect(() => { void reload() }, [reload, version, tick])

  if (!user) return null
  if (!group) {
    if (loading) return <div className="card p-6 text-sm font-bold text-muted">{t('بتحميل المجموعة...', 'Loading the group...')}</div>
    return <EmptyState icon={Users} title={t('المجموعة مش موجودة', 'Group not found')} description={t('يمكن اتحذفت أو اللينك غلط.', 'It may have been removed, or the link is wrong.')} />
  }

  const joined = group.joined ?? group.memberIds.includes(user.id)
  const memberCount = group.memberCount ?? group.memberIds.length

  async function publish(event: FormEvent) {
    event.preventDefault()
    if (!user || !text.trim() || posting || !group) return
    setPosting(true)
    try {
      await createPost(user.id, text, [], undefined, undefined, 'public', undefined, group.id)
      setText('')
      toast(t('تم نشر المنشور في المجموعة', 'Posted to the group'))
      setTick((value) => value + 1)
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setPosting(false)
    }
  }

  async function toggle() {
    if (!user) return
    try {
      const next = await setGroupMembership(group!.id, user.id, !joined)
      setGroup(next)
      toast(joined ? t('خرجت من المجموعة', 'You left the group') : t('انضممت للمجموعة', 'You joined the group'))
      setTick((value) => value + 1)
    } catch (error) {
      toast((error as Error).message, 'error')
    }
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
              <Users size={13} /> {t(`${memberCount} عضو`, `${memberCount} members`)}
            </p>
          </div>
          <button onClick={() => void toggle()} className={joined ? 'btn-ghost shrink-0' : 'btn-primary shrink-0'}>
            {joined ? t('خروج', 'Leave') : t('انضمام', 'Join')}
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {members.map((member) => (
            <Link key={member.id} to={`/profile/${member.id}`} className="flex items-center gap-1.5 rounded-full bg-surface-2 px-2 py-1 text-[11px] font-bold text-ink">
              <Avatar user={member} size="sm" /> {member.name}
            </Link>
          ))}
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
