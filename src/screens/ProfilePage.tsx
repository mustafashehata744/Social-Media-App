import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BarChart3, Award, BellOff, BellRing, Briefcase, CalendarDays, Image as ImageIcon, MapPin, MessageCircle, MoreHorizontal, Pencil, QrCode, ShieldAlert, ShieldCheck, UserMinus, UserPlus, Users } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import EmptyState from '@/components/ui/EmptyState'
import PostCard from '@/components/posts/PostCard'
import Lightbox from '@/components/posts/Lightbox'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { useClickOutside } from '@/hooks/useClickOutside'
import { relativeTime } from '@/lib/storage'
import { cn, coverStyle, isImageSource } from '@/lib/utils'
import { listPostsByAuthor } from '@/services/posts.service'
import { getPostsByAuthor } from '@/services/posts.local'
import { getAchievements } from '@/services/achievements.service'
import { getUserAnalytics } from '@/services/analytics.service'
import { usePageMeta } from '@/lib/meta'
import ReportDialog from '@/components/ui/ReportDialog'
import ProfileQrDialog from '@/components/profile/ProfileQrDialog'
import { listStories } from '@/services/stories.service'
import type { Post, Story } from '@/types'
import {
  areFriends, blockUser, canViewProfile, getFollowerIds, getFollowingIds, getFriends,
  getIncomingRequests, getOutgoingRequests, getUser, isBlocked, isFollowing, isMuted, removeFriend,
  sendFriendRequest, toggleFollow, toggleMute, unblockUser,
} from '@/services/users.service'
import { getOrCreateConversation } from '@/services/messages.service'
import { isServerMode } from '@/services/auth.service'
import { refreshServerFriends } from '@/services/friends.server'
import { getSettingsSync } from '@/services/settings.service'

type Tab = 'posts' | 'photos' | 'friends' | 'about'

/** Stops the profile from re-rendering (and refetching) when nothing changed. */
function samePostList(a: Post[], b: Post[]): boolean {
  if (a.length !== b.length) return false
  return a.every((post, index) => {
    const other = b[index]
    return post.id === other.id && post.updatedAt === other.updatedAt
      && post.commentsCount === other.commentsCount && post.likes?.length === other.likes?.length
  })
}

export default function ProfilePage() {
  const { id } = useParams()
  // A profile is served by one exported page, with the id in the query (see
  // profileHref); a deep link to the old path form still arrives as a path param.
  const [search] = useSearchParams()
  const routeId = search.get('id') ?? id
  const { user: current } = useAuth()
  const { t, language } = useLanguage()
  const { toast } = useToast()
  const navigate = useNavigate()
  const version = useDataVersion()
  const [tab, setTab] = useState<Tab>('posts')
  const [authorPosts, setAuthorPosts] = useState<Post[]>([])
  const [previewImage, setPreviewImage] = useState<string | null>(null)
  const [highlights, setHighlights] = useState<Story[]>([])
  const [qrOpen, setQrOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [actionsOpen, setActionsOpen] = useState(false)
  const actionsRef = useRef<HTMLDivElement>(null)
  useClickOutside(actionsRef, () => setActionsOpen(false), actionsOpen)

  const profileId = routeId ?? current?.id
  useEffect(() => {
    if (!profileId) return
    listStories().then((all) => setHighlights(all.filter((s) => s.authorId === profileId && s.highlight)))
  }, [profileId])

  const viewerId = current?.id
  // A real account's friendships are the server's; load them so the button and the
  // "friends only" posts are judged from the same rows the database uses.
  useEffect(() => {
    if (!viewerId || !isServerMode()) return
    void refreshServerFriends(viewerId).catch(() => undefined)
  }, [viewerId, version])

  useEffect(() => {
    if (!profileId) {
      setAuthorPosts([])
      return
    }
    let alive = true
    void listPostsByAuthor(profileId, viewerId)
      .then((list) => {
        if (!alive) return
        setAuthorPosts((currentList) => (samePostList(currentList, list) ? currentList : list))
      })
      .catch(() => {
        if (!alive) return
        const local = getPostsByAuthor(profileId, viewerId)
        setAuthorPosts((currentList) => (samePostList(currentList, local) ? currentList : local))
      })
    return () => { alive = false }
  }, [profileId, viewerId, version])

  const profile = getUser(profileId ?? '')
  usePageMeta(profile ? {
    title: language === 'ar' ? `${profile.name} — Vynk` : `${profile.name} — Vynk`,
    description: profile.bio || (language === 'ar' ? `بروفايل ${profile.name} على Vynk` : `${profile.name}'s profile on Vynk`),
    image: isImageSource(profile.avatar) ? profile.avatar : undefined,
  } : {})

  if (!current) return null

  if (!profile) {
    return <EmptyState icon={Users} title={t('المستخدم غير موجود', 'User not found')} description={t('ربما تم حذف الحساب أو أن الرابط غير صحيح', 'The account may have been deleted, or the link is incorrect')} action={<Link to="/feed" className="btn-primary">{t('العودة للرئيسية', 'Back to home')}</Link>} />
  }

  const isMe = profile.id === current.id
  const blocked = !isMe && isBlocked(current.id, profile.id)
  const canView = canViewProfile(current.id, profile.id)
  const myPosts = canView ? authorPosts : []
  const achievements = getAchievements(profile.id)
  const analytics = isMe ? getUserAnalytics(profile.id) : null
  const earned = achievements.filter((achievement) => achievement.earned)
  const friendship = !isMe && areFriends(current.id, profile.id)
  const following = !isMe && isFollowing(current.id, profile.id)
  const followersCount = getFollowerIds(profile.id).length
  const followingCount = getFollowingIds(profile.id).length
  const muted = !isMe && isMuted(current.id, profile.id)
  // Another person's friend list is not something the server exposes to this
  // account, so only your own profile shows it.
  const profileFriends = !(canView || isMe) ? [] : isMe || !isServerMode() ? getFriends(profile.id) : []
  const photos = myPosts.flatMap((post) => (post.images?.length ? post.images : post.image ? [post.image] : []))
  const outgoing = getOutgoingRequests(current.id).some((request) => request.toId === profile.id)
  const incoming = getIncomingRequests(current.id).some((request) => request.fromId === profile.id)

  async function addFriend() {
    try {
      await sendFriendRequest(current!.id, profile!.id)
      toast(t('تم إرسال طلب الصداقة', 'Friend request sent'))
    } catch (error) { toast((error as Error).message, 'error') }
  }

  async function remove() {
    try {
      await removeFriend(current!.id, profile!.id)
      toast(t('تمت إزالة الصديق', 'Friend removed'))
    } catch (error) { toast((error as Error).message, 'error') }
  }

  async function toggleFollowAction() {
    try {
      const nowFollowing = await toggleFollow(current!.id, profile!.id)
      toast(nowFollowing ? t('أصبحت تتابع هذا الحساب', 'Now following') : t('تم إلغاء المتابعة', 'Unfollowed'))
    } catch (error) { toast((error as Error).message, 'error') }
  }

  async function toggleMuteAction() {
    try {
      const nowMuted = await toggleMute(current!.id, profile!.id)
      toast(nowMuted
        ? t('تم كتم الحساب: منشوراته مش هتظهر في الخلاصة، والصداقة زي ما هي', 'Muted: their posts stop showing in your feed, the friendship stays')
        : t('تم إلغاء الكتم', 'Unmuted'))
    } catch (error) { toast((error as Error).message, 'error') }
  }

  async function toggleBlock() {
    try {
      if (isBlocked(current!.id, profile!.id)) {
        await unblockUser(current!.id, profile!.id)
        toast(t('تم إلغاء الحظر', 'User unblocked'))
      } else {
        await blockUser(current!.id, profile!.id)
        toast(t('تم حظر المستخدم', 'User blocked'))
      }
    } catch (error) { toast((error as Error).message, 'error') }
  }

  async function openChat() {
    try {
      const conversation = await getOrCreateConversation(current!.id, profile!.id)
      navigate(`/messages?c=${conversation.id}`)
    } catch (error) { toast((error as Error).message, 'error') }
  }

  return (
    <div className="space-y-4">
      <section className="card overflow-hidden">
        <div className={cn('relative h-36 bg-gradient-to-l sm:h-48', !isImageSource(profile.cover) && profile.cover)} style={coverStyle(profile.cover)}>
          {isImageSource(profile.cover) && (
            <button
              type="button"
              onClick={() => setPreviewImage(profile.cover)}
              className="absolute inset-0 z-[1] cursor-zoom-in"
              aria-label={t('عرض صورة الغلاف', 'View cover photo')}
            />
          )}
          <div className="pointer-events-none absolute inset-0 z-[2] bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,.22),transparent_45%)]" />
          {isMe && (
            <Link to="/profile/edit" className="absolute left-3 top-3 z-[3] flex items-center gap-1.5 rounded-xl bg-black/35 px-3 py-2 text-xs font-bold text-white backdrop-blur hover:bg-black/50">
            <Pencil size={14} /> {t('تعديل الغلاف', 'Edit cover')}
            </Link>
          )}
          {!isMe && (
            <div className="absolute right-3 top-3 z-[3]" ref={actionsRef}>
              <button
                type="button"
                onClick={() => setActionsOpen((open) => !open)}
                className="grid h-10 w-10 place-items-center rounded-xl bg-black/35 text-white backdrop-blur transition hover:bg-black/50"
                aria-label={t('خيارات الحساب', 'Account options')}
                aria-haspopup="menu"
                aria-expanded={actionsOpen}
              >
                <MoreHorizontal size={18} />
              </button>
              {actionsOpen && (
                <div role="menu" aria-label={t('خيارات الحساب', 'Account options')} className="absolute end-0 top-full z-20 mt-1 w-48 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-surface p-1.5 shadow-pop">
                  <MenuRow onClick={() => { setActionsOpen(false); toggleFollowAction() }}>
                    {following ? t('إلغاء المتابعة', 'Unfollow') : t('متابعة', 'Follow')}
                  </MenuRow>
                  <MenuRow onClick={() => { setActionsOpen(false); void openChat() }}>
                    <MessageCircle size={15} /> {t('رسالة', 'Message')}
                  </MenuRow>
                  <MenuRow onClick={() => { setActionsOpen(false); toggleMuteAction() }}>
                    {muted ? <><BellRing size={15} /> {t('إلغاء الكتم', 'Unmute')}</> : <><BellOff size={15} /> {t('كتم', 'Mute')}</>}
                  </MenuRow>
                  <MenuRow onClick={() => { setActionsOpen(false); setQrOpen(true) }}>
                    <QrCode size={15} /> {t('رمز QR', 'QR code')}
                  </MenuRow>
                  <MenuRow danger onClick={() => { setActionsOpen(false); setReportOpen(true) }}>
                    <ShieldAlert size={15} /> {t('إبلاغ', 'Report')}
                  </MenuRow>
                  <MenuRow danger onClick={() => { setActionsOpen(false); toggleBlock() }}>
                    <ShieldCheck size={15} /> {blocked ? t('إلغاء الحظر', 'Unblock') : t('حظر', 'Block')}
                  </MenuRow>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-14 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="relative w-fit">
              <button
                type="button"
                onClick={() => setPreviewImage(profile.avatar)}
                className="cursor-zoom-in rounded-full focus-visible:outline-offset-4"
                aria-label={t('عرض الصورة الشخصية', 'View profile photo')}
              >
                <Avatar user={profile} size="xl" verified={profile.verified} className="ring-4 ring-surface" />
              </button>
              {isMe && (
                <Link to="/profile/edit" className="absolute bottom-1 left-0 grid h-9 w-9 place-items-center rounded-full bg-primary text-white ring-2 ring-surface" aria-label={t('تعديل الصورة', 'Edit photo')}>
                  <Pencil size={15} />
                </Link>
              )}
            </div>

            <div className="flex flex-wrap gap-2 sm:pb-1">
              {isMe ? (
                <>
                  <button onClick={() => setQrOpen(true)} className="btn-secondary" aria-label={t('رمز QR للبروفايل', 'Profile QR code')}>
                    <QrCode size={15} /> {t('رمز QR', 'QR')}
                  </button>
                  <Link to="/profile/edit" className="btn-secondary"><Pencil size={15} /> {t('تعديل البروفايل', 'Edit profile')}</Link>
                </>
              ) : (
                <>
                  {friendship ? (
                    <button onClick={remove} className="btn-ghost"><UserMinus size={16} /> {t('إزالة الصديق', 'Remove friend')}</button>
                  ) : outgoing ? (
                    <button disabled className="btn-ghost">{t('طلب مرسل', 'Request sent')}</button>
                  ) : incoming ? (
                    <Link to="/friends" className="btn-primary"><UserPlus size={16} /> {t('رد على الطلب', 'Respond to request')}</Link>
                  ) : (
                    <button onClick={addFriend} className="btn-primary"><UserPlus size={16} /> {t('إضافة صديق', 'Add friend')}</button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="mt-3">
            <h1 className="flex items-center gap-2 text-2xl font-extrabold text-ink">
              {profile.name}
              {profile.verified && <span className="text-sm font-bold text-sky-500">✓ {t('موثّق', 'Verified')}</span>}
              {friendship && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-bold text-primary">{t('صديق', 'Friend')}</span>}
              {muted && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-bold text-muted">{t('مكتوم', 'Muted')}</span>}
            </h1>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-muted">{profile.bio || t('لم يكتب نبذة بعد.', 'No bio yet.')}</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
              {profile.location && <span className="flex items-center gap-1"><MapPin size={14} /> {profile.location}</span>}
              {profile.work && <span className="flex items-center gap-1"><Briefcase size={14} /> {profile.work}</span>}
              <span className="flex items-center gap-1"><CalendarDays size={14} /> {t('انضم في', 'Joined')} {new Date(profile.joinedAt).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US', { month: 'long', year: 'numeric' })}</span>
            </div>
          </div>

          <div className="mt-5 flex gap-2 border-t border-line pt-4 text-center">
            <div className="flex-1"><p className="text-lg font-extrabold text-ink">{myPosts.length}</p><p className="text-[11px] text-muted">{t('منشور', 'Posts')}</p></div>
            <div className="flex-1 border-x border-line"><p className="text-lg font-extrabold text-ink">{followersCount}</p><p className="text-[11px] text-muted">{t('متابع', 'Followers')}</p></div>
            <div className="flex-1 border-x border-line"><p className="text-lg font-extrabold text-ink">{followingCount}</p><p className="text-[11px] text-muted">{t('يتابع', 'Following')}</p></div>
            <div className="flex-1"><p className="text-lg font-extrabold text-ink">{myPosts.reduce((sum, post) => sum + post.likes.length, 0)}</p><p className="text-[11px] text-muted">{t('إعجاب', 'Likes')}</p></div>
          </div>
        </div>
      </section>

      {analytics && (
        <section className="card p-4" data-analytics-card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <BarChart3 size={16} className="text-primary" /> {t('إحصائيات منشوراتك', 'Your post analytics')}
            </h2>
            <span className="text-[11px] text-muted">{t(`${analytics.posts} منشور`, `${analytics.posts} posts`)}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([
              [t('مشاهدات', 'Views'), analytics.views],
              [t('تفاعلات', 'Reactions'), analytics.reactions],
              [t('تعليقات', 'Comments'), analytics.comments],
              [t('تفاعلات لكل مشاهدة', 'Interactions per view'), analytics.interactionsPerView ?? '—'],
            ] as const).map(([label, value]) => (
              <div key={label} className="rounded-xl bg-surface-2 p-2.5 text-center">
                <p className="text-base font-extrabold text-ink">{value}</p>
                <p className="text-[11px] text-muted">{label}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted">{t('بيانات محلية على الجهاز، والمشاهدة بتتحسب مرة لكل حساب.', 'Local to this device, and a view counts once per account.')}</p>
        </section>
      )}

      <section className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink">
            <Award size={16} className="text-primary" /> {t('الإنجازات', 'Achievements')}
          </h2>
          <span className="text-[11px] text-muted">{earned.length} / {achievements.length}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {achievements.map((achievement) => (
            <div
              key={achievement.id}
              className={cn('rounded-xl border p-2.5 text-center', achievement.earned ? 'border-primary/40 bg-primary-soft' : 'border-line bg-surface-2/40 opacity-70')}
              title={language === 'ar' ? achievement.detailAr : achievement.detailEn}
            >
              <Award size={18} className={cn('mx-auto', achievement.earned ? 'text-primary' : 'text-muted')} />
              <p className="mt-1 text-[11px] font-bold text-ink">{language === 'ar' ? achievement.titleAr : achievement.titleEn}</p>
              <p className="text-[11px] font-semibold text-ink">{achievement.progress}/{achievement.target}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="card flex border-b border-line">
        {([['posts', t('المنشورات', 'Posts')], ['photos', t('الصور', 'Photos')], ['friends', t('الأصدقاء', 'Friends')], ['about', t('عن', 'About')]] as const).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={cn('flex-1 border-b-2 px-2 py-3 text-xs font-bold transition sm:text-sm', tab === value ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink')}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'posts' && (
        !canView ? (
          <EmptyState icon={ShieldAlert} title={t('هذا الحساب خاص', 'This account is private')} description={t('أرسل طلب صداقة لعرض المنشورات', 'Send a friend request to see posts')} />
        ) : (
          <>
            {highlights.length > 0 && (
              <div className="card p-4">
                <p className="mb-3 text-sm font-extrabold text-ink">{t('القصص المميزة', 'Story highlights')}</p>
                <div className="flex gap-3 overflow-x-auto no-scrollbar">
                  {highlights.map((story) => (
                    <div key={story.id} className="w-20 shrink-0 text-center">
                      <div className="mx-auto grid h-14 w-14 place-items-center overflow-hidden rounded-full border-2 border-primary bg-surface-2 text-lg">
                        {story.image ? <img src={story.image} alt="" className="h-full w-full object-cover" /> : '★'}
                      </div>
                      <p className="mt-1 truncate text-[11px] text-muted">{story.content || t('قصة', 'Story')}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {myPosts.length === 0
              ? <EmptyState icon={Users} title={t('لا توجد منشورات', 'No posts')} description={t('لم يشارك هذا المستخدم أي منشور بعد', 'This user has not shared any posts yet')} />
              : <div className="space-y-4">{myPosts.map((post) => <PostCard key={post.id} post={post} onChange={() => {}} />)}</div>}
          </>
        )
      )}

      {tab === 'photos' && (
        photos.length === 0
          ? <EmptyState icon={ImageIcon} title={t('لا توجد صور', 'No photos')} description={t('أي صور في منشورات هذا الحساب هتظهر هنا.', 'Photos from this account’s posts appear here.')} />
          : (
            <div className="card grid grid-cols-2 gap-1 p-1 sm:grid-cols-3">
              {photos.map((src, index) => (
                <button
                  key={`${index}-${src.slice(0, 16)}`}
                  type="button"
                  onClick={() => setPreviewImage(src)}
                  className="aspect-square overflow-hidden bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  aria-label={t(`عرض الصورة ${index + 1}`, `View photo ${index + 1}`)}
                >
                  <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition hover:scale-105" />
                </button>
              ))}
            </div>
          )
      )}

      {tab === 'friends' && (
        <div className="card grid gap-3 p-4 sm:grid-cols-2">
          {profileFriends.length === 0 && (
            <p className="col-span-full text-center text-sm text-muted">
              {isMe ? t('لم تضف أصدقاء بعد', 'You have not added any friends yet') : t('لا يوجد أصدقاء لعرضهم', 'No friends to show')}
            </p>
          )}
          {profileFriends.map((friend) => (
            <Link key={friend.id} to={`/profile/${friend.id}`} className="flex items-center gap-3 rounded-xl border border-line p-3 transition hover:border-primary">
              <Avatar user={friend} size="md" />
              <div><p className="text-sm font-bold text-ink">{friend.name}</p><p className="text-xs text-muted">{friend.work || t('عضو', 'Member')}</p></div>
            </Link>
          ))}
        </div>
      )}

      {tab === 'about' && (
        <div className="card space-y-4 p-5 text-sm">
          {(isMe || getSettingsSync(profile.id).showEmail) && <InfoRow label={t('البريد الإلكتروني', 'Email')} value={profile.email} />}
          <InfoRow label={t('المدينة', 'City')} value={profile.location || t('غير محدد', 'Not specified')} />
          <InfoRow label={t('العمل', 'Work')} value={profile.work || t('غير محدد', 'Not specified')} />
          <InfoRow label={t('تاريخ الانضمام', 'Joined')} value={relativeTime(profile.joinedAt, language)} />
          <InfoRow label={t('الحساب', 'Account')} value={isMe ? t('حسابك الشخصي', 'Your account') : t('عضو في Vynk', 'Vynk member')} />
        </div>
      )}

      <ProfileQrDialog open={qrOpen} onClose={() => setQrOpen(false)} userId={profile.id} name={profile.name} />
      <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} targetType="user" targetId={profile.id} />

      {previewImage && (
        <Lightbox
          images={[previewImage]}
          index={0}
          onIndexChange={() => {}}
          onClose={() => setPreviewImage(null)}
        />
      )}
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-4 border-b border-line pb-3 last:border-0"><span className="text-muted">{label}</span><span className="text-left font-bold text-ink">{value}</span></div>
}

function MenuRow({ children, onClick, danger }: { children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn('flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition hover:bg-surface-2', danger ? 'text-rose-500' : 'text-ink')}
    >
      {children}
    </button>
  )
}
