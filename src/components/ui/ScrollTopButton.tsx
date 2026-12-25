import { ArrowUp } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'
import { useScrolled } from '@/hooks/useScrolled'
import { cn } from '@/lib/utils'

/** Appears once a long feed has been scrolled, and takes you back in one tap. */
export default function ScrollTopButton() {
  const { t } = useLanguage()
  const visible = useScrolled(720)

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label={t('الرجوع لأول الصفحة', 'Back to top')}
      tabIndex={visible ? 0 : -1}
      className={cn(
        'fixed bottom-24 right-4 z-40 grid h-11 w-11 place-items-center rounded-full border border-line bg-surface text-ink shadow-pop transition-all duration-300 hover:bg-surface-2 hover:text-primary md:bottom-6',
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0',
      )}
    >
      <ArrowUp size={18} />
    </button>
  )
}
