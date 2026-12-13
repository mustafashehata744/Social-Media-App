import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLanguage } from '@/context/LanguageContext'
import { useServerAuth, type ServerProfile } from '@/context/ServerAuthContext'
import { loadAuthorPosts, loadPeerProfile, saveProfile, type ServerPost } from '@/services/server'
import ServerPostList from '@/components/server/ServerPostList'

export default function ServerProfilePage() {
  const { t } = useLanguage()
  const { id } = useParams()
  const { account, profile, applyProfile } = useServerAuth()
  const own = !id || id === account?.id
  const [posts, setPosts] = useState<ServerPost[] | null>(null)
  const [peer, setPeer] = useState<Pick<ServerProfile, 'display_name' | 'bio'> | null>(null)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [showCode, setShowCode] = useState(false)

  const targetId = own ? account?.id : id

  const load = useCallback(async () => {
    if (!targetId) return
    setFailure('')
    try {
      const [nextPosts, peerProfile] = await Promise.all([
        loadAuthorPosts(targetId),
        own ? Promise.resolve(null) : loadPeerProfile(targetId),
      ])
      setPosts(nextPosts)
      if (!own) setPeer(peerProfile)
    } catch {
      setFailure('read')
    }
  }, [own, targetId])

  useEffect(() => { void load() }, [load])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!account || busy) return
    const data = new FormData(event.currentTarget)
    const displayName = String(data.get('displayName')).trim()
    const bio = String(data.get('bio')).trim()
    if (!displayName) return
    setBusy(true)
    setFailure('')
    try {
      const saved = await saveProfile(account.id, { display_name: displayName, bio })
      applyProfile(saved)
      await load()
    } catch {
      setFailure('write')
    } finally {
      setBusy(false)
    }
  }

  if (!own && peer === null && failure === '') {
    return (
      <div className="card space-y-3 p-5">
        <h1 className="text-xl font-extrabold text-ink">{t('البروفايل مش متاح', 'This profile is not available')}</h1>
        <p className="text-sm text-muted">
          {t('البروفايلات بتظهر للأصدقاء المقبولين بس. ابعت طلب صداقة الأول.',
            'Profiles are visible to accepted friends only. Send a friend request first.')}
        </p>
        <Link to="/friends" className="btn-primary">{t('الأصدقاء', 'Friends')}</Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-ink">{own ? t('بروفايلي', 'My profile') : peer?.display_name}</h1>
        <Link to="/feed" className="btn-ghost">{t('رجوع للرئيسية', 'Back to feed')}</Link>
      </header>

      {failure && (
        <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600">
          {failure === 'write'
            ? t('تعذر حفظ البروفايل. جرّب تاني.', 'Could not save the profile. Try again.')
            : t('تعذر تحميل البروفايل دلوقتي.', 'Could not load the profile right now.')}
        </p>
      )}

      {own ? (
        <section className="card space-y-4 p-4">
          <div className="space-y-2">
            <h2 className="font-bold">{t('بياناتك', 'Your details')}</h2>
            <p className="text-sm text-muted" dir="ltr">{account?.email}</p>
          </div>
          <form onSubmit={save} className="space-y-3">
            <label className="block font-bold">
              {t('الاسم', 'Name')}
              <input className="input mt-1" name="displayName" maxLength={60} defaultValue={profile?.display_name ?? ''} required />
            </label>
            <label className="block font-bold">
              {t('نبذة عنك', 'Bio')}
              <textarea className="input mt-1" name="bio" maxLength={240} rows={2} defaultValue={profile?.bio ?? ''} />
            </label>
            <p className="text-xs text-muted">{t('النبذة بتظهر للأصدقاء المقبولين بس.', 'Only accepted friends can see your bio.')}</p>
            <button className="btn-primary" disabled={busy}>{busy ? t('جارٍ الحفظ…', 'Saving…') : t('احفظ', 'Save')}</button>
          </form>
          {profile && (
            <div className="rounded-xl bg-surface-2 p-3">
              <h3 className="font-bold">{t('كود التواصل بتاعك', 'Your contact code')}</h3>
              <p className="my-1 text-xs text-muted">{t('شاركه مع اللي عايز يبعتلك طلب صداقة.', 'Share it with anyone who should send you a friend request.')}</p>
              {showCode && <code dir="ltr" className="block select-all break-all rounded-lg bg-surface p-2 text-xs">{profile.contact_code}</code>}
              <div className="mt-2 flex flex-wrap gap-1">
                <button type="button" className="btn-ghost" aria-expanded={showCode} onClick={() => setShowCode((open) => !open)}>
                  {showCode ? t('اخفِ الكود', 'Hide code') : t('اظهر الكود', 'Show code')}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => void navigator.clipboard.writeText(profile.contact_code).then(() => setCopied(true), () => setCopied(false))}
                >
                  {copied ? t('اتنسخ', 'Copied') : t('نسخ', 'Copy')}
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="card space-y-2 p-4">
          <h2 className="text-lg font-bold">{peer?.display_name}</h2>
          {peer?.bio ? <p dir="auto" className="whitespace-pre-wrap break-words text-ink">{peer.bio}</p> : <p className="text-sm text-muted">{t('مفيش نبذة.', 'No bio yet.')}</p>}
          <Link to={`/messages?friend=${targetId}`} className="btn-outline">{t('ابعت رسالة', 'Send a message')}</Link>
        </section>
      )}

      <section aria-label={t('المنشورات', 'Posts')} className="space-y-3">
        <h2 className="text-lg font-bold">{own ? t('منشوراتي', 'My posts') : t('المنشورات', 'Posts')}</h2>
        <ServerPostList posts={posts} showAuthor={false} />
      </section>
    </div>
  )
}
