import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { supabase } from '@/lib/supabase'

interface Friendship { id: string; peer_name: string; incoming: boolean; state: 'pending' | 'accepted' | 'declined' }

export default function ServerFriends({ accountId }: { accountId: string }) {
  const { t } = useLanguage()
  const [rows, setRows] = useState<Friendship[]>([])
  const [loaded, setLoaded] = useState(false)
  const [working, setWorking] = useState(false)
  const [failure, setFailure] = useState('')
  const request = useRef(0)
  const refresh = useCallback(async () => {
    if (!supabase) return
    const sequence = ++request.current
    const result = await supabase.rpc('chat_friends_list')
    if (sequence !== request.current) return
    if (result.error) { setFailure('read'); return }
    setRows((result.data ?? []) as Friendship[])
    setLoaded(true)
    setFailure(value => value === 'read' ? '' : value)
  }, [])
  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    const sync = () => { if (active) void refresh() }
    const channel = client.channel(`friends-${accountId}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_friendships' }, sync)
      .subscribe(status => { if (status === 'SUBSCRIBED') sync() })
    window.addEventListener('focus', sync)
    sync()
    return () => { active = false; request.current += 1; window.removeEventListener('focus', sync); void client.removeChannel(channel) }
  }, [accountId, refresh])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || working) return
    const form = event.currentTarget
    const code = String(new FormData(form).get('friendCode')).trim()
    if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(code)) { setFailure('code'); return }
    setWorking(true)
    setFailure('')
    try {
      const { error } = await supabase.rpc('chat_friend_request', { code })
      if (error) { setFailure(error.code === '23505' ? 'duplicate' : error.code === '22023' ? 'code' : 'send'); return }
      form.reset()
      await refresh()
    } finally { setWorking(false) }
  }

  async function answer(id: string, state: 'accepted' | 'declined') {
    if (!supabase || working) return
    setWorking(true)
    setFailure('')
    try {
      const { data, error } = await supabase.from('chat_friendships').update({ state }).eq('id', id).select('id')
      if (error || data?.length !== 1) setFailure('answer')
      await refresh()
    } finally { setWorking(false) }
  }
  const messages: Record<string, string> = {
    read: t('مش قادر أحمّل الأصدقاء دلوقتي.', 'Could not load friends right now.'),
    code: t('الكود مش صالح أو هو الكود بتاعك.', 'That contact code is invalid or belongs to you.'),
    duplicate: t('فيه طلب أو صداقة مسبقًا مع الحساب ده.', 'There is already a request or friendship with this account.'),
    send: t('تعذر تأكيد إرسال الطلب.', 'Could not confirm the request was sent.'),
    answer: t('تعذر تأكيد الرد. حدّث القائمة وجرب تاني.', 'Could not confirm that response. Refresh and try again.'),
  }
  return <section aria-label={t('الأصدقاء في تجربة السيرفر', 'Server pilot friends')} className="card mt-4 space-y-3 p-4">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-lg font-bold">{t('الأصدقاء وطلبات الصداقة', 'Friends and requests')}</h2>
      <button className="btn-ghost" type="button" onClick={() => void refresh()}>{t('حدّث الأصدقاء', 'Refresh friends')}</button>
    </div>
    <form className="flex flex-wrap items-end gap-2" onSubmit={submit}>
      <label className="min-w-0 flex-1">{t('كود التواصل لطلب الصداقة', 'Contact code for friend request')}<input className="input mt-1" name="friendCode" dir="ltr" maxLength={36} autoComplete="off" required /></label>
      <button className="btn-primary" disabled={working}>{t('ابعت طلب صداقة', 'Send friend request')}</button>
    </form>
    {failure && <p role="alert" className="text-sm font-bold text-rose-600">{messages[failure]}</p>}
    {!loaded && !failure && <p role="status" className="text-sm text-muted">{t('جارٍ تحميل الأصدقاء…', 'Loading friends…')}</p>}
    {loaded && !rows.length && <p className="text-sm text-muted">{t('لسه مفيش أصدقاء أو طلبات.', 'No friends or requests yet.')}</p>}
    {rows.length > 0 && <ul className="divide-y divide-line">
      {rows.map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div><p className="break-all font-bold">{row.peer_name}</p><p className="text-sm text-muted">{row.state === 'accepted' ? t('صديق', 'Friend') : row.state === 'declined' ? t('الطلب مرفوض', 'Request declined') : row.incoming ? t('طلب جالك', 'Incoming request') : t('في انتظار الرد', 'Awaiting reply')}</p></div>
        {row.incoming && row.state === 'pending' && <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={working} onClick={() => void answer(row.id, 'accepted')}>{t('قبول الطلب', 'Accept request')}</button>
          <button type="button" className="btn-outline" disabled={working} onClick={() => void answer(row.id, 'declined')}>{t('رفض الطلب', 'Decline request')}</button>
        </div>}
      </li>)}
    </ul>}
  </section>
}
