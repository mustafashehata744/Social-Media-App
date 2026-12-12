import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/context/ThemeContext'
import { useLanguage } from '@/context/LanguageContext'

export default function ThemeToggle({ className }: { className?: string }) {
  const { isDark, toggleTheme } = useTheme()
  const { t } = useLanguage()
  return (
    <button
      onClick={toggleTheme}
      className={className ?? 'icon-btn'}
      aria-label={isDark ? t('تفعيل الوضع الفاتح', 'Switch to light mode') : t('تفعيل الوضع الداكن', 'Switch to dark mode')}
      title={isDark ? t('الوضع الفاتح', 'Light mode') : t('الوضع الداكن', 'Dark mode')}
    >
      {isDark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  )
}
