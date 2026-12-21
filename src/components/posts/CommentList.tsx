import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Check, EyeOff, Flag, GraduationCap, Heart, MessageCircle, Mic, Pencil, Send, Square, Trash2, X } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import Modal from '@/components/ui/Modal'
import ReportDialog from '@/components/ui/ReportDialog'
import RichText from '@/components/ui/RichText'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { relativeTime } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { addComment, deleteComment, getHiddenCommentIds, hideComment, isCoursePost, toggleCommentLike, updateComment } from '@/services/posts.service'
import { getUser } from '@/services/users.service'
import type { Post, User } from '@/types'

interface Props {
  post: Post
  user: User
  draft: string
  onDraftChange: (value: string) => void
  onChange: () => void
}

export default function CommentList({ post, user, draft, onDraftChange, onChange }: Props) {
  const { t, language } = useLanguage()
  const { toast } = useToast()
  const [sending, setSending] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [hiddenIds, setHiddenIds] = useState(() => getHiddenCommentIds(user.id))
  const [reportId, setReportId] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null)
  const [recording, setRecording] = useState(false)
  const [recorded, setRecorded] = useState<{ dataUrl: string; seconds: number } | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const startedAtRef = useRef(0)

  const visible = post.comments.filter((comment) => !hiddenIds.includes(comment.id))
  const roots = visible.filter((comment) => !comment.parentId || !visible.some((other) => other.id === comment.parentId))
  const repliesOf = (id: string) => visible.filter((comment) => comment.parentId === id)
  const collapsed = !showAll && roots.length > 4
  const shownRoots = collapsed ? roots.slice(-3) : roots
  const hiddenCount = roots.length - shownRoots.length
  // Flat render order: each root followed by its replies.
  const shown: { comment: (typeof visible)[number]; depth: number }[] = shownRoots.flatMap((root) => [
    { comment: root, depth: 0 },
    ...repliesOf(root.id).map((reply) => ({ comment: reply, depth: 1 })),
  ])

  function showError(error: unknown) {
    toast((error as Error).message, 'error')
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast(t('المتصفح ده مش بيدعم التسجيل', 'This browser cannot record audio'), 'error')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      chunksRef.current = []
      recorder.ondataavailable = (event) => { if (event.data.size > 0) chunksRef.current.push(event.data) }
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        const reader = new FileReader()
        reader.onloadend = () => {
          setRecorded({ dataUrl: String(reader.result), seconds: (Date.now() - startedAtRef.current) / 1000 })
        }
        reader.readAsDataURL(blob)
      }
      startedAtRef.current = Date.now()
      recorderRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch {
      toast(t('محتاج إذن المايك عشان تسجل تعليق صوتي', 'Microphone permission is needed to record'), 'error')
    }
  }

  function stopRecording() {
    recorderRef.current?.stop()
    setRecording(false)
  }

  async function submitComment(event: FormEvent) {
    event.preventDefault()
    if ((!draft.trim() && !recorded) || sending) return
    setSending(true)
    try {
      await addComment(post.id, user.id, draft, recorded ?? undefined, replyTo?.id)
      setRecorded(null)
      setReplyTo(null)
      onDraftChange('')
      onChange()
    } catch (error) {
      showError(error)
    } finally {
      setSending(false)
    }
  }

  async function submitEdit(event: FormEvent) {
    event.preventDefault()
    if (!editingId) return
    try {
      await updateComment(post.id, editingId, user.id, editingText)
      setEditingId(null)
      toast(t('تم تعديل التعليق', 'Comment updated'))
      onChange()
    } catch (error) {
      showError(error)
    }
  }

  async function confirmDelete() {
    if (!deletingId) return
    try {
      await deleteComment(post.id, deletingId, user.id)
      setDeletingId(null)
      toast(t('تم حذف التعليق', 'Comment deleted'))
      onChange()
    } catch (error) {
      showError(error)
    }
  }

  async function hide(commentId: string) {
    try {
      await hideComment(commentId, user.id)
      setHiddenIds((current) => [...current, commentId])
      toast(t('تم إخفاء التعليق', 'Comment hidden'))
    } catch (error) {
      showError(error)
    }
  }

  async function like(commentId: string) {
    await toggleCommentLike(post.id, commentId, user.id)
    onChange()
  }

  return (
    <div className="border-t border-line bg-surface-2/40 p-4 sm:p-5">
      {post.source === 'api' && !post.id.startsWith('sv:') && (
        <p className="mb-3 text-[11px] text-muted">{t('تعليقات بوستات كورس Route محفوظة في متصفحك فقط.', 'Comments on Route course posts are saved in your browser only.')}</p>
      )}
      <div className="space-y-3">
        {visible.length === 0 && <p className="text-center text-xs text-muted">{t('كن أول من يعلّق 💬', 'Be the first to comment 💬')}</p>}
        {collapsed && (
          <button type="button" onClick={() => setShowAll(true)} className="text-xs font-extrabold text-primary hover:underline">
            {t(`عرض التعليقات السابقة (${hiddenCount})`, `View previous comments (${hiddenCount})`)}
          </button>
        )}
        {shown.map(({ comment, depth }) => {
          const courseComment = isCoursePost(post) && comment.authorId.startsWith('course-comment:')
          const writer = courseComment ? undefined : getUser(comment.authorId)
          const authorName = courseComment ? t('طالب من الكورس', 'Course student') : writer?.name ?? t('مستخدم', 'User')
          const liked = comment.likes.includes(user.id)
          const mine = comment.authorId === user.id
          return (
            <div key={comment.id} className={cn('flex items-start gap-2', depth > 0 && 'ms-8 border-s-2 border-line ps-2')}>
              {courseComment ? (
                <div aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-100 text-sky-700 ring-2 ring-surface">
                  <GraduationCap size={16} />
                </div>
              ) : (
                <Link to={`/profile/${comment.authorId}`}><Avatar user={writer} size="sm" /></Link>
              )}
              <div className="min-w-0 flex-1">
                <div className="inline-block max-w-full rounded-2xl rounded-tr-sm bg-surface px-3.5 py-2.5 shadow-card">
                  <p className="text-xs font-extrabold text-ink">{authorName}</p>
                  {editingId === comment.id ? (
                    <form onSubmit={submitEdit} className="mt-2 flex gap-1.5">
                      <input autoFocus value={editingText} onChange={(event) => setEditingText(event.target.value)} className="input min-w-0 py-1.5 text-xs" aria-label={t('تعديل التعليق', 'Edit comment')} />
                      <button type="submit" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary text-white" aria-label={t('حفظ', 'Save')}><Check size={15} /></button>
                      <button type="button" onClick={() => setEditingId(null)} className="icon-btn h-8 w-8" aria-label={t('إلغاء', 'Cancel')}><X size={15} /></button>
                    </form>
                  ) : (
                    <>
                      {comment.content && <RichText text={comment.content} className="mt-1 block text-sm leading-relaxed text-ink" />}
                      {comment.audio && (
                        <div className="mt-2 flex items-center gap-2">
                          <audio controls src={comment.audio} data-comment-audio className="h-9 w-full max-w-[220px]" />
                          {comment.audioSeconds && (
                            <span className="shrink-0 text-[10px] font-bold text-muted">{t(`${comment.audioSeconds} ث`, `${comment.audioSeconds}s`)}</span>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-3 px-2 text-[10px] font-bold text-muted">
                  <span>
                    {relativeTime(comment.updatedAt ?? comment.createdAt, language)}
                    {comment.updatedAt && <> · {t('معدّل', 'Edited')}</>}
                  </span>
                  <button onClick={() => void like(comment.id)} className={cn('flex items-center gap-1 hover:text-rose-500', liked && 'text-rose-500')}>
                    <Heart size={11} fill={liked ? 'currentColor' : 'none'} /> {comment.likes.length}
                  </button>
                  <button onClick={() => setReplyTo({ id: comment.id, name: authorName })} className="flex items-center gap-1 hover:text-primary" aria-label={t('رد على التعليق', 'Reply to comment')}>
                    <MessageCircle size={11} /> {t('رد', 'Reply')}
                  </button>
                  {mine ? (
                    <>
                      <button
                        onClick={() => { setEditingId(comment.id); setEditingText(comment.content) }}
                        className="flex items-center gap-1 hover:text-primary"
                        aria-label={t('تعديل التعليق', 'Edit comment')}
                      >
                        <Pencil size={11} /> {t('تعديل', 'Edit')}
                      </button>
                      <button onClick={() => setDeletingId(comment.id)} className="flex items-center gap-1 hover:text-rose-500" aria-label={t('حذف التعليق', 'Delete comment')}>
                        <Trash2 size={11} /> {t('حذف', 'Delete')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => void hide(comment.id)} className="flex items-center gap-1 hover:text-ink" aria-label={t('إخفاء التعليق', 'Hide comment')}>
                        <EyeOff size={11} /> {t('إخفاء', 'Hide')}
                      </button>
                      <button onClick={() => setReportId(comment.id)} className="flex items-center gap-1 hover:text-rose-500" aria-label={t('إبلاغ عن التعليق', 'Report comment')}>
                        <Flag size={11} /> {t('إبلاغ', 'Report')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {replyTo && (
        <div className="mt-4 flex items-center justify-between rounded-lg bg-surface-2 px-3 py-1.5 text-[11px] font-bold text-muted">
          <span className="truncate">{t(`رد على ${replyTo.name}`, `Replying to ${replyTo.name}`)}</span>
          <button type="button" onClick={() => setReplyTo(null)} aria-label={t('إلغاء الرد', 'Cancel reply')} className="grid h-6 w-6 place-items-center rounded-md hover:bg-surface">
            <X size={13} />
          </button>
        </div>
      )}
      <form onSubmit={submitComment} className="mt-4 flex items-center gap-2">
        <Avatar user={user} size="sm" />
        <input
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          placeholder={t('اكتب تعليقًا...', 'Write a comment...')}
          className="input min-w-0 flex-1 py-2.5"
          aria-label={t('اكتب تعليقًا', 'Write a comment')}
        />
        {recorded ? (
          <button
            type="button"
            onClick={() => setRecorded(null)}
            className="btn-ghost h-10 !px-2 text-[11px] text-rose-500"
            aria-label={t('حذف التسجيل', 'Remove recording')}
          >
            <Trash2 size={15} /> {Math.round(recorded.seconds)}s
          </button>
        ) : (
          <button
            type="button"
            onClick={() => (recording ? stopRecording() : void startRecording())}
            className={cn('h-10 w-10 shrink-0 rounded-xl', recording ? 'btn-danger !px-0' : 'icon-btn')}
            aria-label={recording ? t('إيقاف التسجيل', 'Stop recording') : t('تسجيل تعليق صوتي', 'Record a voice comment')}
            aria-pressed={recording}
          >
            {recording ? <Square size={15} /> : <Mic size={17} />}
          </button>
        )}
        <button type="submit" className="btn-primary h-10 w-10 !px-0" disabled={(!draft.trim() && !recorded) || sending} aria-label={t('إرسال التعليق', 'Send comment')}>
          <Send size={17} />
        </button>
      </form>

      <ReportDialog open={!!reportId} onClose={() => setReportId(null)} targetType="comment" targetId={reportId ?? ''} />

      <Modal open={!!deletingId} onClose={() => setDeletingId(null)} title={t('حذف التعليق', 'Delete comment')} size="sm">
        <p className="text-sm leading-relaxed text-muted">{t('هل تريد حذف هذا التعليق؟', 'Are you sure you want to delete this comment?')}</p>
        <div className="mt-5 flex gap-2">
          <button className="btn-outline flex-1" onClick={() => setDeletingId(null)}>{t('إلغاء', 'Cancel')}</button>
          <button className="btn-danger flex-1" onClick={() => void confirmDelete()}>{t('حذف', 'Delete')}</button>
        </div>
      </Modal>
    </div>
  )
}
