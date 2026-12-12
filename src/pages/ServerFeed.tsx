import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { supabase } from '@/lib/supabase'

type Profile = { display_name: string; bio: string }
type Post = { id: string; author_id: string; author_name: string; body: string; audience: 'self' | 'friends'; created_at: string }
const unavailable = new Error('Server unavailable')

export default function ServerFeed({ accountId, profileChanged }: { accountId: string; profileChanged: (name: string) => void }) {
  const { t, language } = useLanguage()
  const [own, setOwn] = useState<Profile>()
  const [posts, setPosts] = useState<Post[]>()
  const [peer, setPeer] = useState<Profile>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const sequence = useRef(0)
  const load = useCallback(async () => {
    if (!supabase) return
    const run = ++sequence.current
    const response = await supabase.rpc('chat_feed')
    if (run !== sequence.current) return
    if (response.error) setStatus('feed')
    else { setPosts(response.data as Post[]); setStatus(old => old === 'feed' ? '' : old) }
  }, [])
  useEffect(() => {
    const client = supabase
    if (!client) return
    let alive = true
    const revision = sequence
    const listener = () => { if (alive) void load() }
    const channel = client.channel(`feed-${accountId}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_posts' }, listener)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_friendships' }, listener)
      .subscribe(status => { if (status === 'SUBSCRIBED') listener() })
    void client.from('chat_profiles').select('display_name,bio').eq('id', accountId).single().then(({ data, error }) => {
      if (!alive) return
      if (error) setStatus('profile')
      else setOwn(data as Profile)
    })
    listener()
    window.addEventListener('focus', listener)
    return () => { alive = false; revision.current += 1; window.removeEventListener('focus', listener); void client.removeChannel(channel) }
  }, [accountId, load])
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !supabase) return
    const data = new FormData(event.currentTarget)
    const display_name = String(data.get('displayName')).trim()
    if (!display_name) return
    setStatus(''); setBusy(true)
    try {
      const { data: saved, error } = await supabase.from('chat_profiles').update({ display_name, bio: String(data.get('bio')).trim() }).eq('id', accountId).select('display_name,bio').single()
      if (error || !saved) throw error ?? unavailable
      setOwn(saved as Profile); profileChanged(display_name); setStatus('saved'); await load()
    } catch { setStatus('profile') }
    finally { setBusy(false) }
  }
  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !supabase) return
    const form = event.currentTarget
    const data = new FormData(form)
    const body = String(data.get('body')).trim()
    if (!body) return
    setStatus(''); setBusy(true)
    try {
      const { error } = await supabase.from('chat_posts').insert({ body, audience: data.get('audience') })
      if (error) throw error
      form.reset(); await load()
    } catch { setStatus('post') }
    finally { setBusy(false) }
  }
  async function showProfile(id: string) {
    setPeer(undefined); setStatus('')
    const response = await supabase?.rpc('chat_peer_profile', { person: id }).maybeSingle()
    if (!response?.data || response.error) setStatus('profile')
    else setPeer(response.data as Profile)
  }
  const labels: Record<string, string> = {
    profile: t('تعذر تحميل أو حفظ البروفايل.', 'Could not load or save the profile.'),
    feed: t('تعذر تحميل المنشورات.', 'Could not load the feed.'),
    post: t('تعذر تأكيد النشر. حدّث المنشورات قبل إعادة المحاولة.', 'Could not confirm publication. Refresh before retrying.'),
  }
  return <section className="card mt-4 space-y-4 p-4" aria-label={t('منشورات وبروفايلات السيرفر', 'Server posts and profiles')}>
    <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-bold">{t('المنشورات والبروفايل', 'Posts and profile')}</h2><button type="button" className="btn-ghost" onClick={() => void load()}>{t('حدّث المنشورات', 'Refresh feed')}</button></div>
    {labels[status] && <p role="alert" className="text-sm text-rose-600">{labels[status]}</p>}
    {status === 'saved' && <p role="status">{t('البروفايل اتحفظ.', 'Profile saved.')}</p>}
    {own && <details><summary className="cursor-pointer font-bold">{t('عدّل البروفايل', 'Edit profile')}</summary>
      <form onSubmit={save} className="mt-2 space-y-2" key={JSON.stringify(own)}>
        <label className="block">{t('اسم البروفايل', 'Profile name')}<input className="input mt-1" name="displayName" maxLength={60} defaultValue={own.display_name} required /></label>
        <label className="block">{t('نبذة عنك', 'Bio')}<textarea className="input mt-1" name="bio" maxLength={240} defaultValue={own.bio} /></label>
        <p className="text-sm text-muted">{t('النبذة بتظهر للأصدقاء بس.', 'Only accepted friends can see your bio.')}</p>
        <button className="btn-primary" disabled={busy}>{t('احفظ البروفايل', 'Save profile')}</button>
      </form>
    </details>}
    <form onSubmit={publish} className="space-y-2">
      <label className="block font-bold">{t('منشور نصي جديد', 'New text post')}<textarea className="input mt-1" dir="auto" name="body" maxLength={2000} required /></label>
      <div className="flex flex-wrap items-end gap-2"><label>{t('مين يشوف المنشور؟', 'Who can see the post?')}<select className="input mt-1" name="audience"><option value="self">{t('أنا بس', 'Only me')}</option><option value="friends">{t('الأصدقاء', 'Friends')}</option></select></label><button className="btn-primary" disabled={busy}>{t('انشر على السيرفر', 'Publish to server')}</button></div>
    </form>
    {peer && <div className="rounded-xl border border-line p-3" role="region" aria-label={t('البروفايل', 'Profile')}>
      <div className="flex items-center justify-between gap-3"><b className="break-all">{peer.display_name}</b><button type="button" className="btn-ghost" onClick={() => setPeer(undefined)}>{t('اقفل البروفايل', 'Close profile')}</button></div>
      {peer.bio && <p className="break-words whitespace-pre-wrap" dir="auto">{peer.bio}</p>}
    </div>}
    {!posts && status !== 'feed' && <p role="status">{t('جارٍ تحميل المنشورات…', 'Loading feed…')}</p>}
    {posts?.length === 0 && <p className="text-sm text-muted">{t('لسه مفيش منشورات.', 'No posts yet.')}</p>}
    {posts?.map(post => <article key={post.id} className="space-y-2 rounded-xl bg-surface-2 p-3">
      <button type="button" className="link break-all font-bold" onClick={() => void showProfile(post.author_id)}>{post.author_name}</button>
      <p className="text-xs text-muted"><time dateTime={post.created_at}>{new Date(post.created_at).toLocaleString(language, { dateStyle: 'short', timeStyle: 'short' })}</time> · {post.audience === 'self' ? t('أنا بس', 'Only me') : t('الأصدقاء', 'Friends')}</p>
      <p className="break-words whitespace-pre-wrap" dir="auto">{post.body}</p>
    </article>)}
  </section>
}
