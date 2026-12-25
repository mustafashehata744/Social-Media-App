import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Bookmark, EyeOff, Flag, FolderPlus, Layers, Link2, MessageCircle, MoreHorizontal, Pencil, Share2, Sparkles, Trash2 } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import Photo from '@/components/ui/Photo'
import ReactionBurst from '@/components/ui/ReactionBurst'
import ImagePicker from '@/components/ui/ImagePicker'
import Modal from '@/components/ui/Modal'
import ReportDialog from '@/components/ui/ReportDialog'
import RichText from '@/components/ui/RichText'
import CommentList from './CommentList'
import Lightbox from './Lightbox'
import PollCard from './PollCard'
import SaveToCollectionDialog from './SaveToCollectionDialog'
import PostAIPanel from './PostAIPanel'
import { ExplainPostModal, SimilarPostsModal } from '@/components/ai/PostAssistant'
import ReactionButton from './ReactionButton'
import ReactionGlyph from './ReactionGlyph'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useClickOutside } from '@/hooks/useClickOutside'
import { relativeTime } from '@/lib/storage'
import { postUrl } from '@/lib/urls'
import { reactionMeta, summarizeReactions } from '@/lib/reactions'
import { cn, safeImageUrl } from '@/lib/utils'
import { deletePost, setReaction, sharePost, toggleBookmark, updatePost } from '@/services/posts.service'
import { getPost, hidePost, unhidePost } from '@/services/posts.local'
import { isCoursePost } from '@/services/posts.cache'
import { areFriends, getUser } from '@/services/users.service'
import { getPostStats, recordView } from '@/services/analytics.service'
import type { Post, ReactionKind } from '@/types'

interface Props {
  post: Post
  onChange: () => void
  onRemoved?: (postId: string) => void
  /** Position in the feed; the first few cards settle in one after another. */
  index?: number
}

export default function PostCard({ post: initialPost, onChange, onRemoved, index }: Props) {
  const { user } = useAuth()
  const { t, language } = useLanguage()
  const { toast } = useToast()
  const [post, setPost] = useState(initialPost)

  useEffect(() => setPost(initialPost), [initialPost])
  const author = getUser(post.authorId)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const menuListRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [explainOpen, setExplainOpen] = useState(false)
  const [similarOpen, setSimilarOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [collectionsOpen, setCollectionsOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [reacting, setReacting] = useState(false)
  const [burst, setBurst] = useState<{ id: number; kind: ReactionKind } | null>(null)
  const [lightbox, setLightbox] = useState<number | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editText, setEditText] = useState('')
  const [editImages, setEditImages] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const long = (post.content?.length ?? 0) > 280

  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen)

  // Keyboard users land on the first item, and Escape puts them back on the trigger.
  useEffect(() => {
    if (!menuOpen) return
    menuListRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      menuTriggerRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  useEffect(() => {
    if (!burst) return
    const timer = window.setTimeout(() => setBurst(null), 820)
    return () => window.clearTimeout(timer)
  }, [burst])

  // One unique view per account; the analytics service ignores repeats.
  useEffect(() => {
    if (!user) return
    recordView(post.id, user.id)
  }, [post.id, user])

  if (!user) return null

  const mine = post.authorId === user.id
  const friend = !mine && areFriends(user.id, post.authorId)
  const images = (post.images?.length ? post.images : post.image ? [post.image] : [])
    .map(safeImageUrl)
    .filter((src): src is string => !!src)
  const selectedReaction: ReactionKind | null = post.reactions?.[user.id] ?? (post.likes.includes(user.id) ? 'like' : null)
  const saved = !!post.bookmarkedBy?.includes(user.id)
  const summary = summarizeReactions(post.reactions, post.likes)
  const userId = user.id

  function showError(error: unknown) {
    toast((error as Error).message, 'error')
  }

  function refreshComments() {
    const updated = getPost(post.id)
    if (updated) setPost(updated)
    onChange()
  }

  async function react(reaction: ReactionKind | null) {
    if (reacting) return
    setReacting(true)
    const previous = post
    const nextReactions = { ...(post.reactions ?? Object.fromEntries(post.likes.map((id) => [id, 'like' as const]))) }
    if (reaction) nextReactions[userId] = reaction
    else delete nextReactions[userId]
    setPost((current) => ({ ...current, reactions: nextReactions, likes: Object.keys(nextReactions) }))

    try {
      const updated = await setReaction(post.id, userId, reaction)
      setPost((current) => ({ ...current, reactions: updated.reactions, likes: updated.likes }))
    } catch (error) {
      setPost(previous)
      showError(error)
    } finally {
      setReacting(false)
    }
  }

  /** A tap on the reaction button also throws the little puff of that reaction. */
  function handleReact(reaction: ReactionKind | null) {
    void react(reaction)
    if (reaction) setBurst({ id: Date.now(), kind: reaction })
  }

  async function toggleSave() {
    const next = !saved
    setPost((current) => ({
      ...current,
      bookmarkedBy: next ? [...(current.bookmarkedBy ?? []), userId] : (current.bookmarkedBy ?? []).filter((id) => id !== userId),
    }))
    try {
      await toggleBookmark(post.id, userId)
      toast(next ? t('تم حفظ المنشور 🔖', 'Post saved 🔖') : t('تمت إزالة المنشور من المحفوظات', 'Removed from saved posts'))
    } catch (error) {
      setPost((current) => ({
        ...current,
        bookmarkedBy: next ? (current.bookmarkedBy ?? []).filter((id) => id !== userId) : [...(current.bookmarkedBy ?? []), userId],
      }))
      showError(error)
    }
  }

  function openEdit() {
    setEditText(post.content)
    setEditImages(images)
    setEditOpen(true)
    setMenuOpen(false)
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    try {
      await updatePost(post.id, userId, { content: editText, images: editImages })
      setEditOpen(false)
      toast(t('تم تعديل المنشور', 'Post updated'))
      onChange()
    } catch (error) {
      showError(error)
    } finally {
      setSaving(false)
    }
  }

  async function hide() {
    try {
      await hidePost(post.id, userId)
      toast(t('تم إخفاء المنشور من صفحتك', 'Post hidden from your feed'), 'info', {
        label: t('تراجع', 'Undo'),
        onClick: () => { void unhidePost(post.id, userId).then(onChange) },
      })
      onChange()
    } catch (error) {
      showError(error)
    }
  }

  async function remove() {
    setConfirmDelete(false)
    try {
      await deletePost(post.id, userId)
      toast(t('تم حذف المنشور', 'Post deleted'))
      if (onRemoved) onRemoved(post.id)
      else onChange()
    } catch (error) {
      showError(error)
    }
  }

  async function shareToFeed() {
    setShareOpen(false)
    const alreadyShared = post.sharedBy?.includes(userId)
    try {
      await sharePost(post.id, userId)
      onChange()
    } catch (error) {
      showError(error)
      return
    }
    toast(alreadyShared ? t('شاركت هذا المنشور من قبل', 'You already shared this post') : t('تمت مشاركة المنشور', 'Post shared'))
  }

  async function copyLink() {
    setShareOpen(false)
    try {
      await navigator.clipboard.writeText(postUrl(post.id))
      toast(t('تم نسخ الرابط', 'Link copied'))
    } catch {
      toast(t('المتصفح منع النسخ، انسخ الرابط من شريط العنوان', 'The browser blocked copying. Copy the link from the address bar'), 'error')
    }
  }

  function pickReply(reply: string) {
    setCommentsOpen(true)
    setDraft(reply)
  }

  return (
    <article
      className={cn('card overflow-hidden', index !== undefined && 'post-enter')}
      style={index !== undefined ? { animationDelay: `${Math.min(index, 6) * 40}ms` } : undefined}
      data-post-id={post.id}
    >
      <div className="flex items-start gap-3 p-4 sm:p-5">
        <Link to={`/profile/${post.authorId}`}><Avatar user={author} size="md" verified={author?.verified} /></Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Link to={`/profile/${post.authorId}`} className="truncate text-sm font-extrabold text-ink hover:text-primary">{author?.name ?? t('مستخدم', 'User')}</Link>
            {friend && (
              <span className="rounded-full bg-primary-soft px-1.5 py-0.5 text-[10px] font-bold text-primary">
                {t('صديق', 'Friend')}
              </span>
            )}
            {post.source === 'api' && !post.id.startsWith('sv:') && (
              <span className="rounded-full bg-sky-700 px-1.5 py-0.5 text-[10px] font-bold text-white" title={t('بوست من كورس Route', 'A post from the Route course')}>
                {t('كورس Route', 'Route')}
              </span>
            )}
            {post.feeling && <span className="hidden text-xs text-muted sm:inline">{t('يشعر بـ', 'is feeling')} {post.feeling}</span>}
          </div>
          <p className="text-[11px] text-muted">
            {relativeTime(post.updatedAt ?? post.createdAt, language)}
            {post.updatedAt && <> · {t('تم التعديل', 'Edited')}</>} · 🌐
          </p>
        </div>
        <div ref={menuRef} className="relative">
            <button ref={menuTriggerRef} onClick={() => setMenuOpen((open) => !open)} className="icon-btn h-8 w-8" aria-label={t('خيارات المنشور', 'Post options')} aria-haspopup="menu" aria-expanded={menuOpen}>
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <div ref={menuListRef} role="menu" aria-label={t('خيارات المنشور', 'Post options')} className="absolute end-0 top-full z-20 mt-1 w-44 max-w-[calc(100vw-1rem)] animate-pop-in rounded-xl border border-line bg-surface p-1.5 shadow-pop">
                <button onClick={() => { setMenuOpen(false); void toggleSave() }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-ink hover:bg-surface-2">
                  <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} /> {saved ? t('إزالة من المحفوظات', 'Remove saved') : t('حفظ المنشور', 'Save post')}
                </button>
                {!isCoursePost(post) && (
                  <>
                    <button onClick={() => { setMenuOpen(false); setAiOpen(true) }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-ink hover:bg-surface-2">
                      <Sparkles size={15} /> {t('مساعد الكتابة', 'Writing helper')}
                    </button>
                    <button onClick={() => { setMenuOpen(false); setExplainOpen(true) }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-ink hover:bg-surface-2">
                      <Sparkles size={15} /> {t('اشرح البوست ده', 'Explain this post')}
                    </button>
                  </>
                )}
                <button onClick={() => { setMenuOpen(false); setSimilarOpen(true) }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-ink hover:bg-surface-2">
                  <Layers size={15} /> {t('بوستات مشابهة', 'Similar posts')}
                </button>
                <button onClick={() => { setMenuOpen(false); setCollectionsOpen(true) }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-ink hover:bg-surface-2">
                  <FolderPlus size={15} /> {t('حفظ في مجموعة', 'Save to collection')}
                </button>
                {mine ? (
                  <>
                    <button onClick={openEdit} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-ink hover:bg-surface-2">
                      <Pencil size={15} /> {t('تعديل المنشور', 'Edit post')}
                    </button>
                    <button onClick={() => { setMenuOpen(false); setStatsOpen(true) }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-ink hover:bg-surface-2">
                      <BarChart3 size={15} /> {t('تحليلات المنشور', 'Post analytics')}
                    </button>
                    <button onClick={() => { setMenuOpen(false); setConfirmDelete(true) }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10">
                      <Trash2 size={15} /> {t('حذف المنشور', 'Delete post')}
                    </button>
                  </>
                ) : (
                  <>
                    <button onClick={() => { setMenuOpen(false); void hide() }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-ink hover:bg-surface-2">
                      <EyeOff size={15} /> {t('إخفاء المنشور', 'Hide post')}
                    </button>
                    <button onClick={() => { setMenuOpen(false); setReportOpen(true) }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-rose-500 hover:bg-rose-500/10">
                      <Flag size={15} /> {t('إبلاغ', 'Report')}
                    </button>
                  </>
                )}
              </div>
            )}
        </div>
      </div>

      {post.content && (
        <div className="px-4 pb-4 sm:px-5">
          <RichText
            text={long && !expanded ? `${post.content.slice(0, 280).trimEnd()}…` : post.content}
            className="block whitespace-pre-line text-sm leading-loose text-ink"
          />
          {long && (
            <button type="button" onClick={() => setExpanded((open) => !open)} className="mt-1 text-xs font-extrabold text-primary hover:underline">
              {expanded ? t('عرض أقل', 'Show less') : t('عرض المزيد', 'See more')}
            </button>
          )}
        </div>
      )}

      {post.video && (
        <div className="bg-black">
          <video src={post.video} controls playsInline preload="metadata" className="mx-auto max-h-[440px] w-full" />
        </div>
      )}

      {images.length > 0 && (
        <div className={cn('grid gap-1 bg-surface-2 p-1', images.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
          {images.map((src, photoIndex) => (
            <button
              key={`${photoIndex}-${src.slice(0, 24)}`}
              onClick={() => setLightbox(photoIndex)}
              className={cn(
                'relative overflow-hidden bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary',
                images.length === 3 && photoIndex === 0 ? 'col-span-2 aspect-[16/7]' : images.length > 1 ? 'aspect-square' : '',
              )}
              aria-label={t(`عرض الصورة ${photoIndex + 1}`, `View photo ${photoIndex + 1}`)}
            >
              <Photo
                src={src}
                alt={t(`صورة ${photoIndex + 1} من منشور ${author?.name ?? ''}`, `Photo ${photoIndex + 1} in ${author?.name ?? ''}'s post`)}
                wrapperClassName={images.length > 1 ? 'h-full w-full' : 'w-full'}
                className={cn('w-full object-cover', images.length > 1 ? 'h-full' : 'max-h-[440px]')}
              />
            </button>
          ))}
        </div>
      )}

      {post.poll && <PollCard post={post} poll={post.poll} onChange={onChange} />}

      <div className="mx-4 flex items-center justify-between border-b border-line py-2 text-[11px] font-medium text-muted sm:mx-5">
        <span className="flex items-center gap-1.5">
          {summary.total > 0 && (
            <span className="flex items-center -space-x-1.5 space-x-reverse">
              {summary.top.slice(0, 3).map(({ kind }) => (
                <span
                  key={kind}
                  className="grid h-5 w-5 place-items-center rounded-full ring-2 ring-surface"
                  title={language === 'ar' ? reactionMeta(kind).ar : reactionMeta(kind).en}
                >
                  <ReactionGlyph kind={kind} size={20} />
                </span>
              ))}
            </span>
          )}
          <span key={summary.total} className="bump">
            {summary.total === 0
              ? t('كن أول من يتفاعل', 'Be the first to react')
              : summary.total === 1
                ? t('تفاعل واحد', '1 reaction')
                : summary.total === 2
                  ? t('تفاعلان', '2 reactions')
                  : summary.total <= 10
                    ? t(`${summary.total} تفاعلات`, `${summary.total} reactions`)
                    : t(`${summary.total} تفاعلًا`, `${summary.total} reactions`)}
          </span>
        </span>
        <span>{post.comments.length} {t('تعليق', 'comments')} · {post.shares} {t('مشاركة', 'shares')}</span>
      </div>

      <div className="grid grid-cols-3 gap-1 p-1.5 sm:p-2">
        <div className="relative min-w-0">
          <ReactionButton selected={selectedReaction} disabled={reacting} onReact={handleReact} />
          {burst && <ReactionBurst key={burst.id} kind={burst.kind} />}
        </div>
        <ActionButton icon={MessageCircle} label={t('تعليق', 'Comment')} active={commentsOpen} onClick={() => setCommentsOpen((open) => !open)} />
        <ActionButton icon={Share2} label={t('مشاركة', 'Share')} onClick={() => setShareOpen(true)} />
      </div>

      {aiOpen && !isCoursePost(post) && <PostAIPanel post={post} onPickReply={pickReply} />}
      <ExplainPostModal post={post} open={explainOpen} onClose={() => setExplainOpen(false)} />
      <SimilarPostsModal post={post} open={similarOpen} onClose={() => setSimilarOpen(false)} />
      {commentsOpen && <CommentList post={post} user={user} draft={draft} onDraftChange={setDraft} onChange={refreshComments} />}

      {lightbox !== null && images[lightbox] && (
        <Lightbox images={images} index={lightbox} onIndexChange={setLightbox} onClose={() => setLightbox(null)} />
      )}

      <Modal open={shareOpen} onClose={() => setShareOpen(false)} title={t('مشاركة المنشور', 'Share post')} size="sm">
        <div className="space-y-2">
          <button onClick={() => void shareToFeed()} className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2/60 px-3 py-3 text-start transition hover:bg-surface-2">
            <Share2 size={18} className="shrink-0 text-primary" />
            <span>
              <span className="block text-sm font-extrabold text-ink">{t('مشاركة على صفحتي', 'Share on my page')}</span>
              <span className="block text-[11px] text-muted">{t('المنشور يظهر لأصدقائك في الفيد', 'The post appears to your friends in the feed')}</span>
            </span>
          </button>
          <button onClick={() => void copyLink()} className="flex w-full items-center gap-3 rounded-xl border border-line bg-surface-2/60 px-3 py-3 text-start transition hover:bg-surface-2">
            <Link2 size={18} className="shrink-0 text-primary" />
            <span>
              <span className="block text-sm font-extrabold text-ink">{t('نسخ الرابط', 'Copy link')}</span>
              <span className="block text-[11px] text-muted">{t('الصق الرابط في أي مكان', 'Paste the link anywhere')}</span>
            </span>
          </button>
        </div>
      </Modal>

      <ReportDialog open={reportOpen} onClose={() => setReportOpen(false)} targetType="post" targetId={post.id} />

      <SaveToCollectionDialog open={collectionsOpen} onClose={() => setCollectionsOpen(false)} userId={userId} postId={post.id} />

      <Modal open={statsOpen} onClose={() => setStatsOpen(false)} title={t('تحليلات المنشور', 'Post analytics')} size="sm">
        {(() => {
          const stats = getPostStats(post)
          const rows = [
            [t('مشاهدات', 'Views'), stats.views],
            [t('تفاعلات', 'Reactions'), stats.reactions],
            [t('تعليقات', 'Comments'), stats.comments],
            [t('مشاركات', 'Shares'), stats.shares],
            [t('تفاعلات لكل مشاهدة', 'Interactions per view'), stats.interactionsPerView ?? '—'],
          ] as const
          return (
            <div className="space-y-2">
              {rows.map(([label, value]) => (
                <div key={label} className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
                  <span className="text-xs font-bold text-muted">{label}</span>
                  <span className="text-sm font-extrabold text-ink" data-stat={label}>{value}</span>
                </div>
              ))}
              <p className="pt-1 text-[11px] leading-relaxed text-muted">
                {t('الأرقام دي بتتسجل على الجهاز ده، والمشاهدات محسوبة مرة واحدة لكل حساب.', 'These numbers are recorded on this device, and views count once per account.')}
              </p>
            </div>
          )
        })()}
      </Modal>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title={t('حذف المنشور', 'Delete post')} size="sm">
        <p className="text-sm leading-relaxed text-muted">{t('هل أنت متأكد من حذف هذا المنشور؟ لا يمكن التراجع عن ذلك.', 'Are you sure you want to delete this post? This cannot be undone.')}</p>
        <div className="mt-5 flex gap-2">
          <button className="btn-outline flex-1" onClick={() => setConfirmDelete(false)}>{t('إلغاء', 'Cancel')}</button>
          <button className="btn-danger flex-1" onClick={() => void remove()}>{t('حذف', 'Delete')}</button>
        </div>
      </Modal>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={t('تعديل المنشور', 'Edit post')} size="md">
        <form onSubmit={saveEdit} className="space-y-3">
          <textarea
            value={editText}
            onChange={(event) => setEditText(event.target.value)}
            rows={5}
            className="input resize-none leading-relaxed"
            placeholder={t('اكتب شيئًا...', 'Write something...')}
          />
          <ImagePicker value={editImages} onChange={setEditImages} max={4} label={t('أضف صورًا', 'Add photos')} />
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditOpen(false)} className="btn-outline flex-1">{t('إلغاء', 'Cancel')}</button>
            <button type="submit" disabled={saving || (!editText.trim() && !editImages.length)} className="btn-primary flex-1">
              {saving ? t('جارٍ الحفظ...', 'Saving...') : t('حفظ التعديلات', 'Save changes')}
            </button>
          </div>
        </form>
      </Modal>
    </article>
  )
}

interface ActionButtonProps {
  icon: typeof Share2
  label: string
  active?: boolean
  onClick: () => void
}

function ActionButton({ icon: Icon, label, active, onClick }: ActionButtonProps) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        'flex items-center justify-center gap-1.5 rounded-xl px-1 py-2.5 text-xs font-bold transition hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:px-2',
        active ? 'text-primary' : 'text-muted',
      )}
    >
      <Icon size={18} fill={active && Icon === Bookmark ? 'currentColor' : 'none'} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}
