import { useRef, useState } from 'react'
import { ChevronDown, ThumbsUp } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'
import { useClickOutside } from '@/hooks/useClickOutside'
import { REACTIONS, reactionMeta } from '@/lib/reactions'
import { cn } from '@/lib/utils'
import type { ReactionKind } from '@/types'

interface Props {
  selected: ReactionKind | null
  disabled: boolean
  onReact: (reaction: ReactionKind | null) => void
}

export default function ReactionButton({ selected, disabled, onReact }: Props) {
  const { t, language } = useLanguage()
  const [menuOpen, setMenuOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const holdTimer = useRef<number | null>(null)
  const held = useRef(false)

  function startHold() {
    held.current = false
    holdTimer.current = window.setTimeout(() => {
      held.current = true
      setMenuOpen(true)
    }, 350)
  }
  function endHold() {
    if (holdTimer.current) window.clearTimeout(holdTimer.current)
    holdTimer.current = null
  }
  useClickOutside(wrapperRef, () => setMenuOpen(false), menuOpen)

  const current = selected ? reactionMeta(selected) : null
  const label = current ? (language === 'ar' ? current.ar : current.en) : t('إعجاب', 'Like')

  return (
    <div ref={wrapperRef} className="relative flex min-w-0">
      <button
        onClick={() => {
          if (held.current) { held.current = false; return }
          onReact(selected ? null : 'like')
        }}
        onPointerDown={startHold}
        onPointerUp={endHold}
        onPointerLeave={endHold}
        onPointerCancel={endHold}
        onContextMenu={(event) => event.preventDefault()}
        disabled={disabled}
        className={cn('flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-1 py-2.5 text-xs font-bold transition hover:bg-surface-2 sm:px-2', current ? current.color : 'text-muted')}
        aria-label={label}
        aria-pressed={!!selected}
      >
        {current ? <span className="text-base leading-none">{current.emoji}</span> : <ThumbsUp size={18} />}
        <span className="hidden truncate sm:inline">{label}</span>
      </button>
      <button
        onClick={() => setMenuOpen((open) => !open)}
        className={cn('grid w-7 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-primary', menuOpen && 'bg-surface-2 text-primary')}
        aria-label={t('اختيار تفاعل', 'Choose a reaction')}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
      >
        <ChevronDown size={14} />
      </button>
      {menuOpen && (
        <div role="menu" aria-label={t('التفاعلات', 'Reactions')} className="absolute bottom-full start-0 z-30 mb-2 flex max-w-[calc(100vw-1rem)] gap-0.5 rounded-full border border-line bg-surface p-1.5 shadow-pop">
          {REACTIONS.map((reaction) => {
            const text = language === 'ar' ? reaction.ar : reaction.en
            return (
              <button
                key={reaction.kind}
                role="menuitem"
                onClick={() => { setMenuOpen(false); onReact(reaction.kind) }}
                className={cn('grid h-9 w-9 place-items-center rounded-full text-lg transition hover:scale-110 hover:bg-surface-2', selected === reaction.kind && 'bg-primary-soft')}
                aria-label={text}
                title={text}
              >
                <span aria-hidden="true">{reaction.emoji}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
