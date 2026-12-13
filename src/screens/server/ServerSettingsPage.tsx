import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import LanguageToggle from '@/components/ui/LanguageToggle'
import ThemeToggle from '@/components/ui/ThemeToggle'
import { useLanguage } from '@/context/LanguageContext'
import { useServerAuth } from '@/context/ServerAuthContext'

export default function ServerSettingsPage() {
  const { t } = useLanguage()
  const { account, profile, signOut } = useServerAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function leave() {
    setBusy(true)
    try {
      await signOut()
    } finally {
      setBusy(false)
      navigate('/account/login', { replace: true })
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-extrabold text-ink">{t('الإعدادات', 'Settings')}</h1>
        <p className="text-sm text-muted">{t('إعدادات الحساب الحقيقي.', 'Settings for your real account.')}</p>
      </header>

      <section className="card space-y-2 p-4">
        <h2 className="font-bold">{t('الحساب', 'Account')}</h2>
        <p className="text-sm">{t('الاسم', 'Name')}: <b>{profile?.display_name}</b></p>
        <p className="text-sm" dir="ltr">{account?.email}</p>
        <p className="text-xs text-muted">
          {t('الحساب ده على السيرفر، فبيتزامن بين كل أجهزتك.',
            'This account lives on the server, so it syncs across your devices.')}
        </p>
        <Link to="/profile" className="btn-outline mt-1 w-fit">{t('تعديل البروفايل', 'Edit profile')}</Link>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="font-bold">{t('اللغة والمظهر', 'Language and theme')}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <LanguageToggle />
          <ThemeToggle className="icon-btn" />
        </div>
      </section>

      <section className="card space-y-2 p-4">
        <h2 className="font-bold">{t('إيه اللي لازم تعرفه', 'What you should know')}</h2>
        <ul className="list-inside list-disc space-y-1 text-sm text-muted">
          <li>{t('الحسابات هنا حسابات تجريبية على مشروع تجريبي، مش خدمة إنتاج.', 'Accounts here are demo accounts on a demo project, not a production service.')}</li>
          <li>{t('مفيش إيميلات بتتبعت: تأكيد البريد مقفول، فأي حد يقدر ينشئ حساب فورًا.', 'No emails are sent: email confirmation is off, so anyone can create an account immediately.')}</li>
          <li>{t('البيانات مش مشفرة من طرف لطرف، والخصوصية مفروضة على السيرفر مش على المتصفح.', 'Data is not end-to-end encrypted, and privacy is enforced on the server rather than in the browser.')}</li>
          <li>{t('مفيش دفع، ولا رفع صور، ولا مكالمات، ولا تنبيهات إيميل أو push.', 'No payments, uploads, calls, or email/push alerts.')}</li>
        </ul>
      </section>

      <section className="card space-y-2 p-4">
        <h2 className="font-bold">{t('الديمو', 'The demo')}</h2>
        <p className="text-sm text-muted">
          {t('الديمو القديم (ahmed@tawasol.com) لسه شغال زي ما هو على المتصفح ده، وبياناته محفوظة على جهازك. الخروج من الحساب الحقيقي مش بيمسحه.',
            'The original demo (ahmed@tawasol.com) still works exactly as before in this browser, with its data on your device. Signing out of your real account does not erase it.')}
        </p>
        <Link to="/login" className="btn-outline w-fit">{t('افتح الديمو', 'Open the demo')}</Link>
      </section>

      <button type="button" className="btn-outline text-rose-600" disabled={busy} onClick={() => void leave()}>
        {busy ? t('جارٍ الخروج…', 'Signing out…') : t('تسجيل الخروج من الحساب الحقيقي', 'Sign out of the real account')}
      </button>
    </div>
  )
}
