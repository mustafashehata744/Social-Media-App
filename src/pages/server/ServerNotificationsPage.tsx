import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '@/context/LanguageContext'
import { listNotices, markNotice, type ServerNotice } from '@/services/server'

export default function ServerNotificationsPage() {
  const { t, language } = useLanguage()
  const navigate = useNavigate()
  const [notices, setNotices] = useState<ServerNotice[] | null>(null)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setNotices(await listNotices())
      setFailure((old) => (old === 'read' ? '' : old))
    } catch {
      setFailure('read')
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function mark(notice: ServerNotice) {
    if (busy || notice.seen) return
    setBusy(true)
    try {
      await markNotice(notice.id)
      await load()
    } catch {
      setFailure('write')
    } finally {
      setBusy(false)
    }
  }

  const unseen = notices?.filter((notice) => !notice.seen).length ?? 0

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">{t('الإشعارات', 'Notifications')}</h1>
          <p className="text-sm text-muted">
            {t('إشعارات داخل التطبيق بس — مفيش إيميلات ولا تنبيهات على الموبايل. جديد: ', 'In-app only — no emails or push alerts. New: ')}{unseen}
          </p>
        </div>
        <button type="button" className="btn-ghost" onClick={() => void load()}>{t('حدّث', 'Refresh')}</button>
      </header>

      {failure && (
        <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600">
          {failure === 'write' ? t('تعذر تحديث الإشعار.', 'Could not update the notification.') : t('تعذر تحميل الإشعارات.', 'Could not load notifications.')}
        </p>
      )}
      {!notices && !failure && <p role="status" className="text-sm text-muted">{t('جارٍ التحميل…', 'Loading…')}</p>}
      {notices?.length === 0 && <p className="text-sm text-muted">{t('لسه مفيش إشعارات.', 'No notifications yet.')}</p>}

      <ul className="card divide-y divide-line p-0">
        {notices?.map((notice) => (
          <li key={notice.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <div className="min-w-0">
              <p className="break-words">
                <b>{notice.actor_name}</b>{' '}
                {notice.kind === 'message'
                  ? t('بعتلك رسالة.', 'sent you a message.')
                  : notice.kind === 'friend_request'
                    ? t('بعتلك طلب صداقة.', 'sent you a friend request.')
                    : t('قبل طلب الصداقة.', 'accepted your friend request.')}
              </p>
              <p className="text-xs text-muted">
                <time dateTime={notice.created_at}>{new Date(notice.created_at).toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' })}</time>
                {notice.seen ? ` · ${t('مقروء', 'Read')}` : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-1">
              {notice.thread_id && (
                <button type="button" className="btn-ghost" onClick={() => navigate(`/messages?thread=${notice.thread_id}`)}>{t('افتح المحادثة', 'Open chat')}</button>
              )}
              {notice.kind === 'friend_request' && (
                <button type="button" className="btn-ghost" onClick={() => navigate('/friends')}>{t('الأصدقاء', 'Friends')}</button>
              )}
              {!notice.seen && (
                <button type="button" className="btn-outline" disabled={busy} onClick={() => void mark(notice)}>{t('علّم كمقروء', 'Mark as read')}</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
