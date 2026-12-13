import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLanguage } from '@/context/LanguageContext'
import { useServerAuth } from '@/context/ServerAuthContext'
import { supabase } from '@/lib/supabase'
import { loadInbox, loadMessages, openChatWithCode, openChatWithFriend, sendMessage, type ServerMessage, type ServerThread } from '@/services/server'

export default function ServerMessagesPage() {
  const { t, language } = useLanguage()
  const { account } = useServerAuth()
  const [params, setParams] = useSearchParams()
  const [threads, setThreads] = useState<ServerThread[]>([])
  const [messages, setMessages] = useState<ServerMessage[]>([])
  const [draft, setDraft] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [live, setLive] = useState('connecting')
  const active = params.get('thread') ?? ''
  const friend = params.get('friend') ?? ''
  const request = useRef(0)
  const bottom = useRef<HTMLDivElement>(null)

  const sync = useCallback(async () => {
    const ticket = ++request.current
    try {
      const [inbox, history] = await Promise.all([
        loadInbox(),
        active ? loadMessages(active) : Promise.resolve<ServerMessage[]>([]),
      ])
      if (ticket !== request.current) return
      setThreads(inbox)
      setMessages(history)
      setFailure((old) => (old === 'sync' ? '' : old))
    } catch {
      if (ticket === request.current) setFailure('sync')
    }
  }, [active])

  useEffect(() => { void sync() }, [sync])

  useEffect(() => {
    const client = supabase
    if (!client) return
    let alive = true
    const refresh = () => { if (alive) void sync() }
    const channel = client
      .channel(`server-chat-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, refresh)
      .subscribe((status) => {
        if (!alive) return
        setLive(status === 'SUBSCRIBED' ? 'live' : 'offline')
        if (status === 'SUBSCRIBED') refresh()
      })
    window.addEventListener('focus', refresh)
    return () => {
      alive = false
      request.current += 1
      window.removeEventListener('focus', refresh)
      void client.removeChannel(channel)
    }
  }, [sync])

  const last = messages.at(-1)?.id
  useEffect(() => { if (last) bottom.current?.scrollIntoView({ block: 'nearest' }) }, [last])

  // Arriving from a profile or friend row: open (or create) that conversation.
  useEffect(() => {
    if (!friend) return
    let alive = true
    void openChatWithFriend(friend)
      .then((thread) => { if (alive) setParams({ thread }, { replace: true }) })
      .catch(() => { if (alive) setFailure('sync') })
    return () => { alive = false }
  }, [friend, setParams])

  async function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = code.trim()
    if (!value || busy) return
    setBusy(true)
    setFailure('')
    try {
      const thread = await openChatWithCode(value)
      setCode('')
      setParams({ thread })
    } catch {
      setFailure('code')
    } finally {
      setBusy(false)
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = draft.trim()
    if (!body || !active || busy) return
    setBusy(true)
    setFailure('')
    try {
      await sendMessage(active, body)
      setDraft('')
      await sync()
    } catch {
      setFailure('send')
    } finally {
      setBusy(false)
    }
  }

  const peer = threads.find((thread) => thread.id === active)?.peer_name
  const errors: Record<string, string> = {
    sync: t('تعذر تحديث المحادثات. جرّب تاني.', 'Could not refresh conversations. Try again.'),
    code: t('الكود ده مش صالح أو هو الكود بتاعك.', 'That contact code is invalid or belongs to you.'),
    send: t('تعذر تأكيد إرسال الرسالة.', 'Could not confirm the message was sent.'),
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-extrabold text-ink">{t('الرسائل', 'Messages')}</h1>
        <p className="text-sm text-muted">
          {t('المحادثات محفوظة على السيرفر وبتوصل على كل أجهزتك. مش مشفرة من طرف لطرف.',
            'Conversations live on the server and follow you across devices. They are not end-to-end encrypted.')}
        </p>
      </header>

      {failure && <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600">{errors[failure]}</p>}

      <div className="grid items-start gap-4 md:grid-cols-[minmax(220px,1fr)_2fr]">
        <aside className="card space-y-3 p-4">
          <form onSubmit={open} className="space-y-2">
            <label className="block font-bold">
              {t('ابدأ محادثة بكود تواصل', 'Start a chat with a contact code')}
              <input className="input mt-1" dir="ltr" value={code} onChange={(event) => setCode(event.target.value)} maxLength={36} autoComplete="off" />
            </label>
            <button className="btn-primary" disabled={busy || !code.trim()}>{t('افتح محادثة', 'Open chat')}</button>
          </form>
          <div>
            <h2 className="mb-2 font-bold">{t('المحادثات', 'Conversations')}</h2>
            {threads.length === 0 && <p className="text-sm text-muted">{t('لسه مفيش محادثات.', 'No conversations yet.')}</p>}
            <ul className="max-h-72 space-y-1 overflow-y-auto">
              {threads.map((thread) => (
                <li key={thread.id}>
                  <button
                    type="button"
                    aria-pressed={active === thread.id}
                    className="btn-outline w-full !justify-start break-all"
                    onClick={() => setParams({ thread: thread.id })}
                  >
                    {thread.peer_name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <section className="card min-w-0 p-4" aria-label={t('نص المحادثة', 'Chat transcript')}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="break-all text-lg font-bold">{peer ?? t('المحادثة', 'Chat')}</h2>
            <button type="button" className="btn-ghost" onClick={() => void sync()}>{t('حدّث', 'Refresh')}</button>
          </div>
          <p role="status" className="mb-3 text-xs text-muted">
            {live === 'live' ? t('التحديث المباشر متصل', 'Live updates connected') : live === 'connecting' ? t('جارٍ الاتصال…', 'Connecting…') : t('التحديث المباشر غير متصل. تقدر تحدّث يدويًا.', 'Live updates are offline. You can refresh manually.')}
          </p>
          {active && peer ? (
            <>
              <div role="log" aria-label={t('الرسائل', 'Messages')} className="h-[46vh] min-h-40 space-y-3 overflow-y-auto rounded-xl bg-surface-2 p-3">
                {messages.length === 0 && <p className="text-sm text-muted">{t('ابدأ برسالة.', 'Start with a message.')}</p>}
                {messages.map((message) => (
                  <div key={message.id} className={message.sender_id === account?.id ? 'flex justify-start' : 'flex justify-end'}>
                    <div className={message.sender_id === account?.id ? 'max-w-[85%] rounded-2xl bg-primary p-3 text-white' : 'max-w-[85%] rounded-2xl bg-surface p-3 text-ink'}>
                      <p dir="auto" className="whitespace-pre-wrap break-words text-sm">{message.body}</p>
                      <time className="text-xs" dateTime={message.created_at}>
                        {new Date(message.created_at).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}
                      </time>
                    </div>
                  </div>
                ))}
                <div ref={bottom} />
              </div>
              <p className="mt-2 text-xs text-muted">{t('آخر ١٠٠ رسالة.', 'The most recent 100 messages.')}</p>
              <form onSubmit={send} className="mt-3 flex gap-2">
                <input
                  className="input min-w-0 flex-1"
                  aria-label={t('رسالتك', 'Your message')}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  dir="auto"
                  maxLength={2000}
                  required
                />
                <button className="btn-primary" disabled={busy || !draft.trim()}>{t('أرسل', 'Send')}</button>
              </form>
            </>
          ) : (
            <p className="py-10 text-center text-sm text-muted">{t('اختار محادثة من القائمة أو افتح واحدة بكود تواصل.', 'Pick a conversation, or open one with a contact code.')}</p>
          )}
        </section>
      </div>
    </div>
  )
}
