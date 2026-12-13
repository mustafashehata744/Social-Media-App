import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLanguage } from '@/context/LanguageContext'
import { useServerAuth } from '@/context/ServerAuthContext'
import { answerFriend, listFriends, openChatWithFriend, requestFriend, ServerError, type ServerFriend } from '@/services/server'

export default function ServerFriendsPage() {
  const { t } = useLanguage()
  const { profile } = useServerAuth()
  const navigate = useNavigate()
  const [rows, setRows] = useState<ServerFriend[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [code, setCode] = useState('')

  const load = useCallback(async () => {
    try {
      setRows(await listFriends())
      setFailure((old) => (old === 'read' ? '' : old))
    } catch {
      setFailure('read')
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = code.trim()
    if (!value || busy) return
    setBusy(true)
    setFailure('')
    try {
      await requestFriend(value)
      setCode('')
      await load()
    } catch (error) {
      const reason = error instanceof ServerError ? error.reason : 'write'
      setFailure(reason === 'duplicate' ? 'duplicate' : reason === 'code' ? 'code' : 'send')
    } finally {
      setBusy(false)
    }
  }

  async function answer(row: ServerFriend, state: 'accepted' | 'declined') {
    if (busy) return
    setBusy(true)
    setFailure('')
    try {
      await answerFriend(row.id, state)
      await load()
    } catch {
      setFailure('answer')
    } finally {
      setBusy(false)
    }
  }

  async function chat(row: ServerFriend) {
    if (busy) return
    setBusy(true)
    setFailure('')
    try {
      const thread = await openChatWithFriend(row.peer_id)
      navigate(`/messages?thread=${thread}`)
    } catch {
      setFailure('chat')
    } finally {
      setBusy(false)
    }
  }

  const messages: Record<string, string> = {
    read: t('مش قادر أحمّل الأصدقاء دلوقتي.', 'Could not load friends right now.'),
    code: t('الكود مش صالح أو هو الكود بتاعك.', 'That contact code is invalid or belongs to you.'),
    duplicate: t('فيه طلب أو صداقة مسبقًا مع الحساب ده.', 'There is already a request or friendship with this account.'),
    send: t('تعذر تأكيد إرسال الطلب.', 'Could not confirm the request was sent.'),
    answer: t('تعذر تأكيد الرد. حدّث القائمة وجرب تاني.', 'Could not confirm that response. Refresh and try again.'),
    chat: t('تعذر فتح المحادثة.', 'Could not open the chat.'),
  }

  const accepted = rows?.filter((row) => row.state === 'accepted') ?? []
  const incoming = rows?.filter((row) => row.state === 'pending' && row.incoming) ?? []
  const outgoing = rows?.filter((row) => row.state === 'pending' && !row.incoming) ?? []

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-extrabold text-ink">{t('الأصدقاء', 'Friends')}</h1>
        <p className="text-sm text-muted">
          {t('طلبات الصداقة بتتبعت بكود التواصل، والصداقة بتفتح المنشورات والسوق والإيفنتات.',
            'Friend requests use a contact code. A friendship unlocks posts, the marketplace and events.')}
        </p>
      </header>

      {profile && (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
          {t('كود التواصل بتاعك موجود في', 'Your contact code is on your')} <a className="link" href="#/profile">{t('بروفايلك', 'profile')}</a>.
        </p>
      )}

      <form className="card flex flex-wrap items-end gap-2 p-4" onSubmit={submit}>
        <label className="min-w-0 flex-1 font-bold">
          {t('كود التواصل', 'Contact code')}
          <input className="input mt-1" dir="ltr" value={code} onChange={(event) => setCode(event.target.value)} maxLength={36} autoComplete="off" required />
        </label>
        <button className="btn-primary" disabled={busy || !code.trim()}>{t('ابعت طلب صداقة', 'Send friend request')}</button>
      </form>

      {failure && <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600">{messages[failure]}</p>}
      {!rows && !failure && <p role="status" className="text-sm text-muted">{t('جارٍ تحميل الأصدقاء…', 'Loading friends…')}</p>}

      <section className="card space-y-2 p-4">
        <h2 className="font-bold">{t('طلبات جاتلك', 'Requests for you')} {incoming.length > 0 && <span className="text-sm font-normal text-muted">({incoming.length})</span>}</h2>
        {incoming.length === 0 && <p className="text-sm text-muted">{t('مفيش طلبات جديدة.', 'No new requests.')}</p>}
        <ul className="divide-y divide-line">
          {incoming.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <p className="break-all font-bold">{row.peer_name}</p>
              <div className="flex gap-2">
                <button type="button" className="btn-primary" disabled={busy} onClick={() => void answer(row, 'accepted')}>{t('قبول', 'Accept')}</button>
                <button type="button" className="btn-outline" disabled={busy} onClick={() => void answer(row, 'declined')}>{t('رفض', 'Decline')}</button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card space-y-2 p-4">
        <h2 className="font-bold">{t('أصدقاؤك', 'Your friends')}</h2>
        {rows && accepted.length === 0 && <p className="text-sm text-muted">{t('لسه مفيش أصدقاء مقبولين.', 'No accepted friends yet.')}</p>}
        <ul className="divide-y divide-line">
          {accepted.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <p className="break-all font-bold">{row.peer_name}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-outline" disabled={busy} onClick={() => void chat(row)}>{t('افتح محادثة', 'Open chat')}</button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {outgoing.length > 0 && (
        <section className="card space-y-2 p-4">
          <h2 className="font-bold">{t('طلبات في انتظار الرد', 'Requests awaiting a reply')}</h2>
          <ul className="divide-y divide-line">
            {outgoing.map((row) => <li key={row.id} className="py-2 text-sm">{row.peer_name}</li>)}
          </ul>
        </section>
      )}
    </div>
  )
}
