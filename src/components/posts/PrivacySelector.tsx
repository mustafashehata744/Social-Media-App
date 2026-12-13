import { useRef, useState } from 'react'
import { Globe2, Lock, Users } from 'lucide-react'
import { useClickOutside } from '@/hooks/useClickOutside'
import { useLanguage } from '@/context/LanguageContext'
import { cn } from '@/lib/utils'
import type { PostPrivacy } from '@/types'

const OPTIONS: Array<{ value: PostPrivacy; ar: string; en: string; icon: typeof Globe2; hintAr: string; hintEn: string }> = [
  { value: 'public', ar: 'عام', en: 'Public', icon: Globe2, hintAr: 'أي حد على Vynk', hintEn: 'Anyone on Vynk' },
  { value: 'friends', ar: 'الأصدقاء', en: 'Friends', icon: Users, hintAr: 'أصدقاؤك بس', hintEn: 'Your friends only' },
  { value: 'only-me', ar: 'أنا فقط', en: 'Only me', icon: Lock, hintAr: 'محدش غيرك', hintEn: 'Nobody but you' },
]

export default function PrivacySelector({
  value,
  onChange,
  disabled,
}: {
  value: PostPrivacy
  onChange: (next: PostPrivacy) => void
  disabled?: boolean
}) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, () => setOpen(false), open)
  const current = OPTIONS.find((option) => option.value === value) ?? OPTIONS[0]
  const Icon = current.icon

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((state) => !state)}
        disabled={disabled}
        className="btn-ghost !px-3"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${t('من يشوف المنشور', 'Who can see this post')}: ${t(current.ar, current.en)}`}
      >
        <Icon size={16} /> {t(current.ar, current.en)}
      </button>
      {open && (
        <div role="menu" aria-label={t('خصوصية المنشور', 'Post privacy')} className="fixed inset-x-2 bottom-4 z-30 animate-pop-in rounded-2xl border border-line bg-surface p-1.5 shadow-pop sm:absolute sm:inset-x-auto sm:bottom-full sm:end-0 sm:mb-2 sm:w-56">
          {OPTIONS.map((option) => {
            const OptionIcon = option.icon
            return (
              <button
                key={option.value}
                type="button"
                role="menuitem"
                onClick={() => { onChange(option.value); setOpen(false) }}
                className={cn('flex w-full items-start gap-2 rounded-xl px-3 py-2 text-start transition hover:bg-surface-2', value === option.value && 'bg-primary-soft')}
              >
                <OptionIcon size={15} className="mt-0.5 text-primary" />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-ink">{t(option.ar, option.en)}</span>
                  <span className="block text-[11px] text-muted">{t(option.hintAr, option.hintEn)}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
