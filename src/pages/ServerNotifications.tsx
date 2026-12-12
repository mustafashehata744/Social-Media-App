import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { supabase } from '@/lib/supabase'

interface Notice { id: string; kind: 'message' | 'friend_request' | 'friend_accepted'; actor_name: string; thread_id: string | null; created_at: string; seen: boolean }

export default function ServerNotifications({ accountId, openThread }: { accountId: string; openThread: (id: string) => void }) {
  const { t, language } = useLanguage()
  const [notices, setNotices] = useState<Notice[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)
  const [marking, setMarking] = useState<string | null>(null)
  const revision = useRef(0)
  const refresh = useCallback(async () => {
    if (!supabase) return
    const ticket = ++revision.current
    const { data, error } = await supabase.from('chat_notifications').select('id,kind,actor_name,thread_id,created_at,seen').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50)
    if (ticket !== revision.current) return
    setError(!!error)
    if (error) return
    setLoaded(true)
    setNotices(data as Notice[])
  }, [])
  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    const sync = () => { if (active) void refresh() }
    const channel = client.channel(`notice-${accountId}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_notifications', filter: `recipient_id=eq.${accountId}` }, sync)
      .subscribe(status => { if (status === 'SUBSCRIBED') sync() })
    sync()
    window.addEventListener('focus', sync)
    return () => { active = false; revision.current += 1; window.removeEventListener('focus', sync); void client.removeChannel(channel) }
  }, [accountId, refresh])
  async function mark(notice: Notice) {
    if (!supabase || marking || notice.seen) return
    setMarking(notice.id)
    setError(false)
    try {
      const { data, error } = await supabase.rpc('chat_mark_notice', { notice: notice.id })
      if (error || data !== true) { setError(true); return }
      await refresh()
    } finally { setMarking(null) }
  }
  return <section className="card my-4 space-y-3 p-4" aria-label={t('إشعارات السيرفر', 'Server notifications')}>
    <details>
      <summary className="cursor-pointer text-lg font-bold">{t('الإشعارات', 'Notifications')} {loaded && <span className="text-sm font-normal text-muted">{t('جديد:', 'New:')} {notices.filter(item => !item.seen).length}</span>}</summary>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-muted">{t('إشعارات داخل التطبيق فقط. آخر ٥٠ إشعار.', 'In-app only. Most recent 50 notifications.')}</p><button type="button" className="btn-ghost" onClick={() => void refresh()}>{t('حدّث الإشعارات', 'Refresh notifications')}</button></div>
      {error && <p role="alert" className="text-sm font-bold text-rose-600">{t('تعذر تحديث الإشعارات. جرّب تاني.', 'Could not update notifications. Try again.')}</p>}
      {!loaded && !error && <p role="status">{t('جارٍ التحميل…', 'Loading…')}</p>}
      {loaded && !notices.length && <p className="py-2 text-sm text-muted">{t('لسه مفيش إشعارات.', 'No notifications yet.')}</p>}
      {notices.length > 0 && <ul className="max-h-80 divide-y divide-line overflow-y-auto">
        {notices.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <div className="min-w-0"><p className="break-words"><b>{item.actor_name}</b> {item.kind === 'message' ? t('بعتلك رسالة.', 'sent you a message.') : item.kind === 'friend_request' ? t('بعتلك طلب صداقة.', 'sent you a friend request.') : t('قبل طلب الصداقة.', 'accepted your friend request.')}</p>
            <p className="text-xs text-muted"><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' })}</time>{item.seen ? ` · ${t('مقروء', 'Read')}` : ''}</p></div>
          <div className="flex flex-wrap gap-1">
            {item.thread_id && <button className="btn-ghost" type="button" onClick={() => { if (item.thread_id) openThread(item.thread_id) }}>{t('افتح الشات', 'Open chat')}</button>}
            {!item.seen && <button className="btn-outline" type="button" disabled={!!marking} onClick={() => void mark(item)}>{t('علّم كمقروء', 'Mark as read')}</button>}
          </div>
        </li>)}
      </ul>}
    </details>
  </section>
}
