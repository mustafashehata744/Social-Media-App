import { Link, useLocation } from 'react-router-dom'
import { useLanguage } from '@/context/LanguageContext'

/** Demo-only pages that have no real-account equivalent yet. */
export default function ServerUnavailablePage() {
  const { t } = useLanguage()
  const { pathname } = useLocation()
  return (
    <div className="card space-y-3 p-6">
      <h1 className="text-xl font-extrabold text-ink">{t('الصفحة دي في الديمو بس', 'This page exists in the demo only')}</h1>
      <p className="text-sm text-muted">
        {t('المزايا دي لسه مش متاحة على الحساب الحقيقي:', 'These features are not on the real account yet:')} <span dir="ltr">{pathname}</span>
      </p>
      <p className="text-sm text-muted">
        {t('الحساب الحقيقي فيه: المنشورات والخصوصية، البروفايل، الأصدقاء والطلبات، الإشعارات، المحادثات، السوق، والإيفنتات.',
          'The real account has posts with privacy, profiles, friends and requests, notifications, chat, the marketplace and events.')}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link to="/feed" className="btn-primary">{t('رجوع للرئيسية', 'Back to the feed')}</Link>
        <Link to="/login" className="btn-outline">{t('افتح الديمو', 'Open the demo')}</Link>
      </div>
    </div>
  )
}
