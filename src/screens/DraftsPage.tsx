import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarClock, Clock3, FileText, Send, Trash2, X } from 'lucide-react'
import EmptyState from '@/components/ui/EmptyState'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { relativeTime } from '@/lib/storage'
import { truncate } from '@/lib/utils'
import { createPost } from '@/services/posts.service'
import {
  cancelScheduled, deletePostDraft, deleteScheduled, listPostDrafts, listScheduled, publishScheduledNow,
} from '@/services/publishing.service'

export default function DraftsPage() {
  const { user } = useAuth()
  const { t, language } = useLanguage()
  const { toast } = useToast()
  const navigate = useNavigate()
  useDataVersion()
  const [busy, setBusy] = useState('')

  if (!user) return null

  const drafts = listPostDrafts(user.id)
  const scheduled = listScheduled(user.id)

  async function publishDraft(id: string) {
    const draft = drafts.find((item) => item.id === id)
    if (!draft) return
    setBusy(id)
    try {
      await createPost(user!.id, draft.content, draft.images, draft.feeling)
      await deletePostDraft(user!.id, id)
      toast(t('تم نشر المسودة', 'Draft published'))
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  async function publishNow(id: string) {
    setBusy(id)
    try {
      await publishScheduledNow(user!.id, id)
      toast(t('تم نشر المنشور المجدول', 'Scheduled post published'))
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-4">
      <div className="px-1">
        <h1 className="text-xl font-extrabold text-ink sm:text-2xl">{t('المسودات والمجدولة', 'Drafts & scheduled')}</h1>
        <p className="text-xs text-muted">{t('كل حاجة كتبتها ولسه منشرتش، في مكان واحد', 'Everything you wrote but have not published yet, in one place')}</p>
      </div>

      <p className="rounded-2xl bg-amber-500/10 px-4 py-3 text-[11px] leading-relaxed text-amber-600 dark:text-amber-400">
        {t('الجدولة بتشتغل والتطبيق مفتوح بس، لأن مفيش سيرفر. لو قفلته، المنشور هينشر أول ما تفتح التطبيق بعد الميعاد.',
          'Scheduling only runs while the app is open, because there is no server. If you close it, the post publishes the next time you open the app after its time.')}
      </p>

      <section className="card p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-ink">
          <FileText size={16} className="text-primary" /> {t('المسودات', 'Drafts')} <span className="text-xs text-muted">{drafts.length}</span>
        </h2>
        {drafts.length === 0 ? (
          <p className="text-xs text-muted">{t('مفيش مسودات. اضغط «مسودة» في كاتب المنشور لحفظ أي حاجة.', 'No drafts. Press “Draft” in the composer to keep anything you write.')}</p>
        ) : (
          <div className="space-y-2">
            {drafts.map((draft) => (
              <article key={draft.id} className="rounded-xl border border-line p-3">
                <p className="text-xs leading-relaxed text-ink">{truncate(draft.content || t('(صور بدون نص)', '(photos, no text)'), 160)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <Clock3 size={12} /> {relativeTime(draft.updatedAt, language)}
                  <span className="ms-auto flex items-center gap-1">
                    <button onClick={() => navigate(`/feed?draft=${draft.id}`)} className="btn-ghost !px-2 !py-1 !text-[11px]">{t('تعديل', 'Edit')}</button>
                    <button onClick={() => void publishDraft(draft.id)} disabled={busy === draft.id} className="btn-primary !px-2 !py-1 !text-[11px]">
                      <Send size={12} /> {t('نشر', 'Publish')}
                    </button>
                    <button onClick={() => void deletePostDraft(user.id, draft.id)} aria-label={t('حذف المسودة', 'Delete draft')} className="btn-ghost !px-2 !py-1 !text-[11px]">
                      <Trash2 size={12} />
                    </button>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-ink">
          <CalendarClock size={16} className="text-primary" /> {t('المجدولة', 'Scheduled')} <span className="text-xs text-muted">{scheduled.length}</span>
        </h2>
        {scheduled.length === 0 ? (
          <p className="text-xs text-muted">{t('مفيش منشورات مجدولة. من كاتب المنشور اضغط «جدولة» واختار الوقت.', 'Nothing scheduled. In the composer press “Schedule” and pick a time.')}</p>
        ) : (
          <div className="space-y-2">
            {scheduled.map((item) => (
              <article key={item.id} className="rounded-xl border border-line p-3">
                <div className="flex items-center gap-2">
                  <p className="min-w-0 flex-1 truncate text-xs font-bold text-ink">{truncate(item.content || t('(صور بدون نص)', '(photos, no text)'), 120)}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    item.status === 'scheduled' ? 'bg-primary-soft text-primary'
                      : item.status === 'published' ? 'bg-emerald-500/10 text-emerald-600'
                        : 'bg-surface-2 text-muted'
                  }`}>
                    {item.status === 'scheduled' ? t('مجدول', 'Scheduled')
                      : item.status === 'published' ? t('اتنشر', 'Published') : t('ملغي', 'Canceled')}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <CalendarClock size={12} />
                  {new Date(item.publishAt).toLocaleString(language === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                  {item.status === 'scheduled' && (
                    <span className="ms-auto flex items-center gap-1">
                      <button onClick={() => void publishNow(item.id)} disabled={busy === item.id} className="btn-primary !px-2 !py-1 !text-[11px]">
                        <Send size={12} /> {t('انشر دلوقتي', 'Publish now')}
                      </button>
                      <button onClick={() => void cancelScheduled(user.id, item.id)} className="btn-ghost !px-2 !py-1 !text-[11px]">
                        <X size={12} /> {t('إلغاء', 'Cancel')}
                      </button>
                    </span>
                  )}
                  {item.status !== 'scheduled' && (
                    <button onClick={() => void deleteScheduled(user.id, item.id)} className="btn-ghost ms-auto !px-2 !py-1 !text-[11px]">
                      <Trash2 size={12} /> {t('حذف', 'Delete')}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {drafts.length === 0 && scheduled.length === 0 && (
        <EmptyState
          icon={FileText}
          title={t('مفيش حاجة محفوظة', 'Nothing saved yet')}
          description={t('اكتب منشور واختار «مسودة» أو «جدولة» وهتلاقيه هنا.', 'Write a post and choose “Draft” or “Schedule” to find it here.')}
          action={<Link to="/feed" className="btn-primary">{t('اكتب منشور', 'Write a post')}</Link>}
        />
      )}
    </div>
  )
}
