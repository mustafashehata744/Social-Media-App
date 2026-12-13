import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, Globe2, ShieldAlert } from 'lucide-react'
import LanguageToggle from '@/components/ui/LanguageToggle'
import ThemeToggle from '@/components/ui/ThemeToggle'
import Logo from '@/components/ui/Logo'
import { useLanguage } from '@/context/LanguageContext'
import { useServerAuth } from '@/context/ServerAuthContext'
import { serverConfigured } from '@/lib/supabase'
import { emailIsValid } from '@/lib/utils'

export default function ServerRegisterPage() {
  const { t } = useLanguage()
  const { signUp } = useServerAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!name.trim()) return setError(t('اكتب اسمك.', 'Enter your name.'))
    if (!emailIsValid(email)) return setError(t('صيغة البريد مش صحيحة.', 'That email address is not valid.'))
    if (password.length < 6) return setError(t('كلمة المرور ٦ حروف على الأقل.', 'Use at least 6 characters for the password.'))
    setBusy(true)
    setError('')
    try {
      await signUp(email, password, name)
      navigate('/feed', { replace: true })
    } catch (cause) {
      const reason = (cause as Error).message
      setError(
        reason === 'exists'
          ? t('فيه حساب بالبريد ده بالفعل. جرّب تسجيل الدخول.', 'An account with that email already exists. Try signing in.')
          : reason === 'weak'
            ? t('كلمة المرور ضعيفة. جرّب واحدة أقوى.', 'That password is too weak. Try a stronger one.')
            : reason === 'confirmation'
              ? t('المشروع بيطلب تأكيد البريد، ومفيش إيميلات بتتبعت. قول لصاحب المشروع.', 'This project asks for email confirmation and sends no email. Tell the project owner.')
              : reason === 'offline'
                ? t('الحسابات الحقيقية مش متاحة في النسخة دي.', 'Real accounts are not available in this build.')
                : t('تعذر إنشاء الحساب. جرّب تاني.', 'Could not create the account. Try again.'),
      )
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
        <div className="mb-5 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-emerald-500/10 px-3 py-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
            <Globe2 size={13} /> {t('حساب حقيقي بين الأجهزة', 'A real account across devices')}
          </span>
          <h1 className="mt-4 text-2xl font-extrabold text-ink">{t('أنشئ حسابك', 'Create your account')}</h1>
          <p className="mt-2 text-sm text-muted">
            {t('هتدخل فورًا من غير تأكيد بريد. كل اللي بتحتاجه اسم وبريد وكلمة مرور.',
              'You get in immediately, with no email confirmation. All you need is a name, an email and a password.')}
          </p>
        </div>

        <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" />
          <p>
            {t('دي حسابات تجريبية على مشروع تجريبي: مفيش إيميلات بتتبعت، والبيانات مش مشفرة من طرف لطرف. متستخدمش بيانات حقيقية أو حساسة.',
              'These are demo accounts on a demo project: no emails are sent, and data is not end-to-end encrypted. Do not use real or sensitive details.')}
          </p>
        </div>

        {!serverConfigured && (
          <p className="mb-4 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600">
            {t('الحسابات الحقيقية مش متاحة في النسخة دي.', 'Real accounts are not available in this build.')}
          </p>
        )}

        <form onSubmit={submit} className="card space-y-4 p-5">
          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-sm font-bold text-rose-600">
              <AlertCircle size={17} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}
          <label className="block font-bold">
            {t('الاسم', 'Name')}
            <input className="input mt-1" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoComplete="name" required />
          </label>
          <label className="block font-bold">
            {t('البريد الإلكتروني', 'Email')}
            <input className="input mt-1" type="email" dir="ltr" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="block font-bold">
            {t('كلمة المرور', 'Password')}
            <input className="input mt-1" type="password" dir="ltr" autoComplete="new-password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          <button className="btn-primary w-full" disabled={busy || !serverConfigured}>
            {busy ? t('جارٍ إنشاء الحساب…', 'Creating your account…') : t('أنشئ الحساب وادخل', 'Create the account and sign in')}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-muted">
          {t('عندك حساب بالفعل؟', 'Already have an account?')}{' '}
          <Link to="/account/login" className="link font-bold">{t('تسجيل الدخول', 'Sign in')}</Link>
        </p>
      </main>
    </div>
  )
}
