import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Globe2 } from 'lucide-react'
import LanguageToggle from '@/components/ui/LanguageToggle'
import ThemeToggle from '@/components/ui/ThemeToggle'
import Logo from '@/components/ui/Logo'
import { useLanguage } from '@/context/LanguageContext'
import SessionExpiredNotice from '@/components/ui/SessionExpiredNotice'
import { useServerAuth } from '@/context/ServerAuthContext'
import { serverConfigured } from '@/lib/supabase'

export default function ServerLoginPage({ entry = false }: { entry?: boolean }) {
  const { t } = useLanguage()
  const { signIn, account } = useServerAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const from = (location.state as { from?: string } | null)?.from

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await signIn(email, password)
      navigate(from && from !== '/login' ? from : '/feed', { replace: true })
    } catch {
      setError(t('البيانات مش صح. راجع البريد وكلمة المرور.', 'Those details are not right. Check the email and password.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-canvas">
      <header className="flex items-center justify-between px-5 py-5">
        <Link to="/" aria-label={t('الرئيسية', 'Home')}><Logo /></Link>
        <div className="flex shrink-0 items-center gap-2"><LanguageToggle /><ThemeToggle /></div>
      </header>
      <main className="mx-auto w-full max-w-md px-4 pb-16">
        <div className="mb-6 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-3 py-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
            <Globe2 size={13} /> {t('حساب حقيقي بين الأجهزة', 'A real account across devices')}
          </span>
          <h1 className="mt-4 text-2xl font-extrabold text-ink">{entry ? t('ادخل حسابك الحقيقي', 'Sign in to your real account') : t('تسجيل الدخول', 'Sign in')}</h1>
          <p className="mt-2 text-sm text-muted">
            {t('حساب على السيرفر: المنشورات والأصدقاء والمحادثات بتتزامن على كل أجهزتك.',
              'A server account: posts, friends and chats follow you across devices.')}
          </p>
        </div>

        <SessionExpiredNotice />
        {!serverConfigured && (
          <p className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm font-bold text-amber-700 dark:text-amber-300">
            {t('الحسابات الحقيقية مش متاحة في النسخة دي.', 'Real accounts are not available in this build.')}
          </p>
        )}
        {account && (
          <p className="mb-4 rounded-xl bg-surface-2 px-4 py-3 text-sm">
            {t('إنت داخل بالفعل.', 'You are already signed in.')} <Link to="/feed" className="link">{t('افتح التطبيق', 'Open the app')}</Link>
          </p>
        )}

        <form onSubmit={submit} className="card space-y-4 p-5">
          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-sm font-bold text-rose-600">
              <AlertCircle size={17} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}
          <label className="block font-bold">
            {t('البريد الإلكتروني', 'Email')}
            <input className="input mt-1" type="email" dir="ltr" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="block font-bold">
            {t('كلمة المرور', 'Password')}
            <input className="input mt-1" type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          <button className="btn-primary w-full" disabled={busy || !serverConfigured}>
            {busy ? t('جارٍ الدخول…', 'Signing in…') : t('دخول', 'Sign in')}
          </button>
        </form>

        <div className="mt-4 space-y-2 text-center text-sm">
          <p className="text-muted">
            {t('معندكش حساب؟', 'No account yet?')}{' '}
            <Link to="/account/register" className="link font-bold">{t('أنشئ حساب في ثانية', 'Create one in a second')}</Link>
          </p>
          <p className="text-muted">
            {t('عايز تجرب الديمو بدل كده؟', 'Want the browser demo instead?')}{' '}
            <Link to="/login" className="link font-bold">{t('الديمو', 'The demo')}</Link>
          </p>
          <Link to="/" className="inline-flex items-center gap-1 text-xs text-muted hover:text-primary">
            <ArrowLeft size={13} /> {t('رجوع للصفحة الرئيسية', 'Back to the landing page')}
          </Link>
        </div>
      </main>
    </div>
  )
}
