import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '@/context/LanguageContext'
import { useServerAuth } from '@/context/ServerAuthContext'
import { supabase } from '@/lib/supabase'
import { createPost, loadFeed, ServerError, type ServerPost } from '@/services/server'
import ServerPostList from '@/components/server/ServerPostList'

export default function ServerFeedPage() {
  const { t } = useLanguage()
  const { account, profile } = useServerAuth()
  const [posts, setPosts] = useState<ServerPost[] | null>(null)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState('')
  const [audience, setAudience] = useState<'friends' | 'self'>('friends')
  const revision = useRef(0)

  const load = useCallback(async () => {
    const ticket = ++revision.current
    try {
      const next = await loadFeed()
      if (ticket !== revision.current) return
      setPosts(next)
      setFailure((old) => (old === 'read' ? '' : old))
    } catch {
      if (ticket === revision.current) setFailure('read')
    }
  }, [])

  useEffect(() => {
    void load()
    const client = supabase
    if (!client) return
    let alive = true
    const sync = () => { if (alive) void load() }
    const channel = client
      .channel(`server-feed-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_posts' }, sync)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_friendships' }, sync)
      .subscribe((status) => { if (status === 'SUBSCRIBED') sync() })
    window.addEventListener('focus', sync)
    return () => {
      alive = false
      revision.current += 1
      window.removeEventListener('focus', sync)
      void client.removeChannel(channel)
    }
  }, [load])

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = draft.trim()
    if (!body || busy) return
    setBusy(true)
    setFailure('')
    try {
      await createPost(body, audience)
      setDraft('')
      await load()
    } catch (error) {
      setFailure(error instanceof ServerError && error.reason === 'write' ? 'post' : 'write')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">{t('الرئيسية', 'Home')}</h1>
          <p className="text-sm text-muted">
            {t('منشوراتك وخصوصيتها محفوظة على السيرفر، وبتوصل للأصدقاء على أي جهاز.',
              'Your posts and their privacy live on the server, so friends see them on any device.')}
          </p>
        </div>
        <Link to="/profile" className="btn-outline">{t('بروفايلي', 'My profile')}</Link>
      </header>

      {failure && (
        <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600">
          {failure === 'post'
            ? t('تعذر تأكيد النشر. حدّث المنشورات قبل إعادة المحاولة.', 'Could not confirm the post. Refresh before trying again.')
            : t('تعذر تحميل المنشورات دلوقتي. جرّب تحديث الصفحة.', 'Could not load posts right now. Try refreshing.')}
        </p>
      )}

      <form onSubmit={publish} className="card space-y-3 p-4">
        <label className="block font-bold">
          {t('منشور جديد', 'New post')}
          <textarea
            className="input mt-1"
            aria-label={t('نص المنشور', 'Post text')}
            dir="auto"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={2000}
            rows={3}
            placeholder={profile ? t(`إيه اللي في دماغك يا ${profile.display_name}؟`, `What is on your mind, ${profile.display_name}?`) : t('إيه اللي في دماغك؟', 'What is on your mind?')}
            required
          />
        </label>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <label className="text-sm font-bold">
            {t('مين يشوف المنشور؟', 'Who can see it?')}
            <select className="input mt-1" value={audience} onChange={(event) => setAudience(event.target.value as 'friends' | 'self')}>
              <option value="friends">{t('الأصدقاء', 'Friends')}</option>
              <option value="self">{t('أنا بس', 'Only me')}</option>
            </select>
          </label>
          <button className="btn-primary" disabled={busy || !draft.trim()}>
            {busy ? t('جارٍ النشر…', 'Publishing…') : t('انشر', 'Publish')}
          </button>
        </div>
        <p className="text-xs text-muted">
          {t('الخصوصية مفروضة على السيرفر: أي حد مش صديقك مش هيقدر يقرأ منشوراتك.',
            'Privacy is enforced on the server: anyone who is not your friend cannot read your posts.')}
        </p>
      </form>

      <section aria-label={t('المنشورات', 'Posts')} className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{t('آخر المنشورات', 'Latest posts')}</h2>
          <button type="button" className="btn-ghost" onClick={() => void load()}>{t('حدّث', 'Refresh')}</button>
        </div>
        {account ? <ServerPostList posts={posts} /> : <p role="status">{t('جارٍ تحميل الحساب…', 'Loading your account…')}</p>}
      </section>
    </div>
  )
}
