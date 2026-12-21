import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, CheckCircle2, KeyRound, MailWarning } from 'lucide-react'
import PasswordInput from '@/components/ui/PasswordInput'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { logout } from '@/services/auth.service'
import { openRecoverySession, serverAuthConfigured, updateServerPassword } from '@/services/auth.server'

type State = 'checking' | 'ready' | 'invalid'

/** Reads the recovery link Supabase mailed, in each shape it can arrive in. */
function recoveryParams(): {
  accessToken: string | null
  refreshToken: string | null
  tokenHash: string | null
  code: string | null
} {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const search = new URLSearchParams(window.location.search)
  return {
    accessToken: hash.get('access_token'),
    refreshToken: hash.get('refresh_token'),
    tokenHash: search.get('token_hash') ?? hash.get('token_hash'),
    code: search.get('code'),
  }
}

export default function ResetPasswordPage() {
  const { t } = useLanguage()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [state, setState] = useState<State>('checking')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    if (!serverAuthConfigured()) {
      setState('invalid')
      return
    }
    void openRecoverySession(recoveryParams()).then((opened) => {
      if (!alive) return
      setState(opened ? 'ready' : 'invalid')
      // The tokens are single-use and must not stay in the address bar.
      if (opened) window.history.replaceState(null, '', window.location.pathname)
    })
    return () => { alive = false }
  }, [])

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (newPassword.length < 8) {
      setError(t('كلمة المرور ٨ أحرف على الأقل', 'Use at least 8 characters'))
      return
    }
    if (newPassword !== confirmPassword) {
      setError(t('تأكيد كلمة المرور غير مطابق', 'Passwords do not match'))
      return
    }
    setSaving(true)
    try {
      await updateServerPassword(newPassword)
      logout()
      toast(t('اتغيرت كلمة المرور. سجّل الدخول بالجديدة.', 'Your password was changed. Sign in with the new one.'))
      navigate('/login', { replace: true })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="mb-7 text-center">
        <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">
          {t('كلمة مرور جديدة', 'A new password')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {t('اكتب كلمة المرور الجديدة لحسابك على Vynk', 'Set the new password for your Vynk account')}
        </p>
      </div>

      <div className="card p-6 sm:p-8">
        {error && (
          <div role="alert" className="mb-5 flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-medium leading-relaxed text-rose-500">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {state === 'checking' && (
          <p className="py-6 text-center text-sm font-bold text-muted">{t('بنتأكد من اللينك...', 'Checking the link...')}</p>
        )}

        {state === 'invalid' && (
          <div className="space-y-4 text-center">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-amber-500/10 text-amber-500">
              <MailWarning size={22} />
            </span>
            <p className="text-sm font-extrabold text-ink">{t('اللينك ده مش صالح أو انتهت صلاحيته', 'This link is not valid or has expired')}</p>
            <p className="text-xs leading-relaxed text-muted">
              {t('اطلب لينك جديد من صفحة «نسيت كلمة المرور»، وافتحه من نفس المتصفح.', 'Request a new link from the forgot-password page and open it in the same browser.')}
            </p>
            <Link to="/forgot-password" className="btn-primary w-full py-3">{t('اطلب لينك جديد', 'Request a new link')}</Link>
          </div>
        )}

        {state === 'ready' && (
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
            <div className="flex items-center gap-2 rounded-xl bg-surface-2 px-4 py-3 text-xs font-bold text-muted">
              <CheckCircle2 size={16} className="shrink-0 text-emerald-500" />
              {t('اللينك شغال، اكتب كلمة المرور الجديدة.', 'The link works. Set your new password.')}
            </div>
            <div>
              <label className="label" htmlFor="reset-new-password">{t('كلمة المرور الجديدة', 'New password')}</label>
              <PasswordInput
                id="reset-new-password" autoComplete="new-password"
                value={newPassword} onChange={(event) => setNewPassword(event.target.value)}
                placeholder="••••••••"
              />
            </div>
            <div>
              <label className="label" htmlFor="reset-confirm-password">{t('تأكيد كلمة المرور', 'Confirm password')}</label>
              <PasswordInput
                id="reset-confirm-password" autoComplete="new-password"
                value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="••••••••"
              />
            </div>
            <button type="submit" className="btn-primary w-full py-3" disabled={saving}>
              <KeyRound size={16} className="inline" /> {t('تغيير كلمة المرور', 'Change password')}
            </button>
          </form>
        )}
      </div>

      <p className="mt-6 text-center">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-bold text-muted transition hover:text-primary">
          <ArrowRight size={14} /> {t('العودة إلى تسجيل الدخول', 'Back to sign in')}
        </Link>
      </p>
    </div>
  )
}
