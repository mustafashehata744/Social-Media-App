import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import LanguageToggle from '@/components/ui/LanguageToggle'
import { useLanguage } from '@/context/LanguageContext'
import { supabase } from '@/lib/supabase'
import ServerCommunity from './ServerCommunity'
import ServerFeed from './ServerFeed'
import ServerFriends from './ServerFriends'
import ServerNotifications from './ServerNotifications'

interface Profile { display_name: string; contact_code: string }
interface Thread { id: string; peer_name: string }
interface Message { id: string; sender_id: string; body: string; created_at: string }

export default function ServerChatPage() {
  const { t } = useLanguage()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(current)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const result = await supabase.auth.signInWithPassword({ email: String(form.get('email')).trim(), password: String(form.get('password')) })
      if (result.error) throw result.error
    } catch {
      setError(t('تعذر الدخول. تأكد من بيانات حساب الشات وجرب تاني.', 'Could not sign in. Check your chat account details and try again.'))
    } finally { setBusy(false) }
  }

  return <main className="mx-auto min-h-screen w-full max-w-5xl px-4 py-6 sm:px-6">
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <Link className="link" to="/">{t('تواصل • الرئيسية', 'Tawasol • Home')}</Link>
      <LanguageToggle />
    </header>
    <h1 className="mb-1 text-3xl font-extrabold text-ink">{t('شات تواصل', 'Tawasol Chat')}</h1>
    <p className="mb-5 text-sm text-muted">{t('تجربة محدودة للمحادثات النصية بين الأجهزة. حساب الشات منفصل عن حساب الديمو.', 'A limited pilot for cross-device text chat. Your chat account is separate from the browser demo.')}</p>
    {!supabase ? <p>{t('الشات مش متاح في النسخة دي.', 'Chat is not available in this build.')}</p> : !ready ? <p role="status">{t('جارٍ التحميل…', 'Loading…')}</p> : session ?
      <Chat key={session.user.id} id={session.user.id} /> :
      <form className="card mx-auto max-w-md space-y-4 p-5" onSubmit={signIn}>
        <h2 className="text-xl font-bold">{t('ادخل بحساب الشات', 'Sign in to chat')}</h2>
        <p className="text-sm text-muted">{t('الدخول للحسابات المضافة للتجربة فقط. حساب الديمو القديم مش هيدخل هنا.', 'Only accounts provisioned for the pilot can sign in. The old demo login does not work here.')}</p>
        <label className="block">{t('البريد الإلكتروني', 'Email')}<input className="input mt-1" type="email" name="email" dir="ltr" autoComplete="username" required /></label>
        <label className="block">{t('كلمة المرور', 'Password')}<input className="input mt-1" type="password" name="password" dir="ltr" autoComplete="current-password" required /></label>
        {error && <p role="alert" className="text-rose-600">{error}</p>}
        <button className="btn-primary" disabled={busy}>{busy ? t('جارٍ الدخول…', 'Signing in…') : t('دخول الشات', 'Sign in')}</button>
      </form>}
  </main>
}

function Chat({ id }: { id: string }) {
  const { t, language } = useLanguage()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [threads, setThreads] = useState<Thread[]>([])
  const [active, setActive] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [connect, setConnect] = useState('connecting')
  const [failure, setFailure] = useState('')
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [opening, setOpening] = useState(false)
  const [loading, setLoading] = useState(true)
  const [copy, setCopy] = useState(false)
  const [showCode, setShowCode] = useState(false)
  const request = useRef(0)
  const bottom = useRef<HTMLDivElement>(null)

  const sync = useCallback(async () => {
    if (!supabase) return
    const ticket = ++request.current
    const [inbox, history] = await Promise.all([
      supabase.rpc('chat_inbox'),
      active ? supabase.from('chat_messages').select('id,sender_id,body,created_at').eq('thread_id', active).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100) : Promise.resolve({ data: [], error: null }),
    ])
    if (ticket !== request.current) return
    if (inbox.error || history.error) { setFailure('sync'); return }
    setFailure(value => value === 'sync' ? '' : value)
    setThreads((inbox.data ?? []) as Thread[])
    setMessages(((history.data ?? []) as Message[]).reverse())
  }, [active])

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void supabase.from('chat_profiles').select('display_name,contact_code').eq('id', id).maybeSingle().then(result => {
      if (!alive) return
      setProfile((result.data ?? null) as Profile | null)
      if (result.error) setFailure('sync')
      setLoading(false)
    })
    return () => { alive = false }
  }, [id])

  const profileReady = !!profile
  const syncRef = useRef(sync)
  useEffect(() => { syncRef.current = sync; void sync(); return () => { request.current += 1 } }, [sync])
  useEffect(() => {
    const client = supabase
    if (!client || !profileReady) return
    let alive = true
    const refresh = () => { if (alive) void syncRef.current() }
    const channel = client.channel(`chat-${id}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, refresh)
      .subscribe(status => {
        if (!alive) return
        setConnect(status === 'SUBSCRIBED' ? 'live' : 'offline')
        if (status === 'SUBSCRIBED') refresh()
      })
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => {
      alive = false
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      void client.removeChannel(channel)
    }
  }, [id, profileReady])
  const last = messages.at(-1)?.id
  useEffect(() => { if (last) bottom.current?.scrollIntoView({ block: 'nearest' }) }, [last])

  function select(thread: string) {
    if (thread === active) return
    setActive(thread)
    setMessages([])
    setDraft('')
    setFailure('')
  }
  async function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || opening) return
    const form = event.currentTarget
    const code = String(new FormData(form).get('code')).trim()
    if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(code)) { setFailure('contact'); return }
    setFailure('')
    setOpening(true)
    try {
      const { data, error } = await supabase.rpc('chat_open', { code })
      if (error || !data) { setFailure(error?.code === '22023' ? 'contact' : 'sync'); return }
      form.reset()
      select(String(data))
    } finally { setOpening(false) }
  }
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || sending || !active || !draft.trim()) return
    setFailure('')
    setSending(true)
    try {
      const { error } = await supabase.from('chat_messages').insert({ thread_id: active, body: draft.trim() })
      if (error) { setFailure('send'); return }
      setDraft('')
      await syncRef.current()
    } finally { setSending(false) }
  }
  async function signOut() {
    try {
      const result = await supabase?.auth.signOut({ scope: 'local' })
      if (result?.error) setFailure('logout')
    } catch { setFailure('logout') }
  }
  const peer = threads.find(thread => thread.id === active)?.peer_name
  const errors: Record<string, string> = {
    sync: t('تعذر تحديث الشات. جرب تاني.', 'Could not refresh chat. Try again.'),
    contact: t('الكود ده مش صالح أو هو الكود بتاعك.', 'That contact code is invalid or belongs to you.'),
    send: t('تعذر تأكيد إرسال الرسالة. حدّث المحادثة قبل إعادة المحاولة.', 'Could not confirm the send. Refresh before trying again.'),
    logout: t('تعذر تسجيل الخروج. جرب تاني.', 'Could not sign out. Try again.'),
  }
  return <>
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      {profile && <p className="font-bold">{profile.display_name}</p>}
      <button className="btn-outline" type="button" onClick={() => void signOut()}>{t('خروج من الشات', 'Sign out of chat')}</button>
    </div>
    {failure && <p role="alert" className="mb-3 text-sm font-bold text-rose-600">{errors[failure]}</p>}
    {profile && <ServerNotifications accountId={id} openThread={select} />}
    {loading ? <p role="status">{t('جارٍ تحميل الحساب…', 'Loading your account…')}</p> : !profile ? <p>{t('الحساب ده مش مضاف لتجربة الشات.', 'This account is not enabled for the chat pilot.')}</p> :
      <div className="grid items-start gap-4 md:grid-cols-[minmax(240px,1fr)_2fr]">
        <aside className="card space-y-4 p-4">
          <div>
            <h2 className="font-bold">{t('كود التواصل بتاعك', 'Your contact code')}</h2>
            <p className="my-2 text-xs text-muted">{t('شاركه بس مع الشخص اللي عايز تكلمه.', 'Share it only with the person you want to chat with.')}</p>
            {showCode && <code dir="ltr" className="block select-all break-all rounded-lg bg-surface-2 p-2 text-xs">{profile.contact_code}</code>}
            <button type="button" className="btn-ghost mt-1" onClick={() => setShowCode(current => !current)} aria-expanded={showCode}>{showCode ? t('اخفِ الكود', 'Hide code') : t('اظهر الكود', 'Show code')}</button>
            <button type="button" className="btn-ghost mt-1" onClick={() => void navigator.clipboard.writeText(profile.contact_code).then(() => setCopy(true), () => setCopy(false))}>{copy ? t('اتنسخ', 'Copied') : t('نسخ الكود', 'Copy code')}</button>
          </div>
          <form onSubmit={open} className="space-y-2">
            <label className="block font-bold">{t('كود الشخص التاني', 'Other person’s contact code')}<input className="input mt-1" dir="ltr" name="code" autoComplete="off" maxLength={36} required /></label>
            <button className="btn-primary" disabled={opening || sending}>{t('افتح محادثة', 'Open chat')}</button>
          </form>
          <div>
            <h2 className="mb-2 font-bold">{t('المحادثات', 'Conversations')}</h2>
            {threads.length === 0 && <p className="text-sm text-muted">{t('لسه مفيش محادثات.', 'No conversations yet.')}</p>}
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {threads.map(thread => <li key={thread.id}><button type="button" aria-pressed={active === thread.id} className="btn-outline w-full !justify-start break-all" disabled={sending} onClick={() => select(thread.id)}>{thread.peer_name}</button></li>)}
            </ul>
          </div>
        </aside>
        <section className="card min-w-0 p-4" aria-label={t('نص المحادثة', 'Chat transcript')}>
          <div className="mb-2 flex flex-wrap justify-between gap-2">
            <h2 className="break-all text-lg font-bold">{peer ?? t('المحادثة', 'Chat')}</h2>
            <button className="btn-ghost" type="button" onClick={() => void sync()}>{t('حدّث', 'Refresh')}</button>
          </div>
          <p role="status" className="mb-3 text-xs text-muted">{connect === 'live' ? t('التحديث المباشر متصل', 'Live updates connected') : connect === 'connecting' ? t('جارٍ الاتصال…', 'Connecting…') : t('التحديث المباشر غير متصل. تقدر تحدّث يدويًا.', 'Live updates are disconnected. You can refresh manually.')}</p>
          {active && peer ? <>
            <div role="log" aria-label={t('الرسائل', 'Messages')} className="h-[42vh] min-h-40 space-y-3 overflow-y-auto rounded-xl bg-surface-2 p-3">
              {messages.length === 0 && <p className="text-sm text-muted">{t('ابدأ برسالة.', 'Start with a message.')}</p>}
              {messages.map(message => <div key={message.id} className={message.sender_id === id ? 'flex justify-start' : 'flex justify-end'}>
                <div className={message.sender_id === id ? 'max-w-[85%] rounded-2xl bg-primary p-3 text-white' : 'max-w-[85%] rounded-2xl bg-surface p-3 text-ink'}>
                  <p dir="auto" className="whitespace-pre-wrap break-words text-sm">{message.body}</p>
                  <time className="text-xs" dateTime={message.created_at}>{new Date(message.created_at).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}</time>
                </div>
              </div>)}
              <div ref={bottom} />
            </div>
            <p className="mt-2 text-xs text-muted">{t('آخر ١٠٠ رسالة. الشات مش مشفر من طرف لطرف.', 'Most recent 100 messages. Chat is not end-to-end encrypted.')}</p>
            <form onSubmit={send} className="mt-3 flex gap-2">
              <input className="input min-w-0 flex-1" aria-label={t('رسالتك', 'Your message')} value={draft} onChange={event => setDraft(event.target.value)} dir="auto" maxLength={2000} disabled={sending} required />
              <button className="btn-primary" disabled={!draft.trim() || sending}>{t('أرسل', 'Send')}</button>
            </form>
          </> : <p className="py-10 text-center text-sm text-muted">{t('افتح محادثة بالكود أو اختار واحدة من القائمة.', 'Open a chat with a contact code, or pick one from the list.')}</p>}
        </section>
      </div>}
    {profile && <ServerFriends accountId={id} />}
    {profile && <ServerFeed accountId={id} profileChanged={display_name => setProfile(current => current && { ...current, display_name })} />}
    {profile && <ServerCommunity accountId={id} />}
  </>
}
