import { useLanguage } from '@/context/LanguageContext'

export default function LanguageToggle() {
  const { t, language, setLanguage } = useLanguage()
  const next = language === 'ar' ? 'en' : 'ar'
  return <button type="button" className="btn-outline min-h-11 w-[5rem] shrink-0 !px-1" lang={next} aria-label={t('Switch to English', 'التبديل للعربية')} onClick={() => void setLanguage(next)}>
    {t('English', 'العربية')}
  </button>
}
