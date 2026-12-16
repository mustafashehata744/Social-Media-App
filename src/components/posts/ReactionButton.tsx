import { useEffect, useRef, useState } from 'react'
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

const HOLD_MS = 260

export default function ReactionButton({ selected, disabled, onReact }: Props) {
  const { t, language } = useLanguage()
  const [menuOpen, setMenuOpen] = useState(false)
  const [hovered, setHovered] = useState<ReactionKind | null>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const likeRef = useRef<HTMLButtonElement>(null)
  const holdTimer = useRef<number | null>(null)
  const held = useRef(false)
  const hoveredRef = useRef<ReactionKind | null>(null)

  useEffect(() => {
    hoveredRef.current = hovered
  }, [hovered])

  function clearHold() {
    if (holdTimer.current) window.clearTimeout(holdTimer.current)
    holdTimer.current = null
  }

  function closeMenu() {
    setMenuOpen(false)
    setHovered(null)
  }

  function startHold() {
    clearHold()
    held.current = false
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null
      held.current = true
      setMenuOpen(true)
      setHovered(selected ?? null)
    }, HOLD_MS)
  }

  /** While the picker is open the finger (or cursor) chooses by position, so a slide moves the selection. */
  function trackPointer(clientX: number, clientY: number) {
    const target = document.elementFromPoint(clientX, clientY) as HTMLElement | null
    const item = target?.closest('[data-reaction]') as HTMLElement | null
    if (item?.dataset.reaction) {
      setHovered(item.dataset.reaction as ReactionKind)
      return
    }
    // Releasing back over the button itself keeps the plain like behaviour.
    const like = likeRef.current?.getBoundingClientRect()
    if (like && clientX >= like.left && clientX <= like.right && clientY >= like.top && clientY <= like.bottom) {
      setHovered('like')
      return
    }
    setHovered(null)
  }

  function commit(kind: ReactionKind) {
    closeMenu()
    onReact(kind)
  }

  useClickOutside(wrapperRef, closeMenu, menuOpen)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  const current = selected ? reactionMeta(selected) : null
  const label = current ? (language === 'ar' ? current.ar : current.en) : t('إعجاب', 'Like')
  const hoveredIndex = hovered ? REACTIONS.findIndex((reaction) => reaction.kind === hovered) : -1
  const hoveredMeta = hoveredIndex >= 0 ? REACTIONS[hoveredIndex] : null

  return (
    <div ref={wrapperRef} className="relative flex min-w-0">
      <button
        ref={likeRef}
        onClick={() => {
          if (held.current) { held.current = false; return }
          onReact(selected ? null : 'like')
        }}
        onPointerDown={(event) => {
          if (disabled) return
          try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* pointer already released */ }
          startHold()
        }}
        onPointerMove={(event) => {
          if (!menuOpen) return
          trackPointer(event.clientX, event.clientY)
        }}
        onPointerUp={() => {
          clearHold()
          if (menuOpen) {
            const kind = hoveredRef.current
            held.current = true
            if (kind) commit(kind)
            else closeMenu()
          }
        }}
        onPointerCancel={() => {
          clearHold()
          if (menuOpen) closeMenu()
        }}
        onPointerLeave={clearHold}
        onContextMenu={(event) => event.preventDefault()}
        disabled={disabled}
        style={{ touchAction: 'pan-y' }}
        className={cn('flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-1 py-2.5 text-xs font-bold transition hover:bg-surface-2 sm:px-2', current ? current.color : 'text-muted', menuOpen && 'bg-surface-2')}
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
        <div
          role="menu"
          aria-label={t('التفاعلات', 'Reactions')}
          className="absolute bottom-full start-0 z-30 mb-2 flex max-w-[calc(100vw-1rem)] animate-pop-in items-end gap-0.5 rounded-full border border-line bg-surface p-1.5 shadow-pop"
          style={{ touchAction: 'none', transformOrigin: 'bottom center' }}
        >
          {REACTIONS.map((reaction, index) => {
            const text = language === 'ar' ? reaction.ar : reaction.en
            const isHovered = hoveredIndex === index
            const isNeighbour = hoveredIndex >= 0 && Math.abs(hoveredIndex - index) === 1
            return (
              <button
                key={reaction.kind}
                role="menuitem"
                data-reaction={reaction.kind}
                aria-label={text}
                aria-current={selected === reaction.kind ? 'true' : undefined}
                onClick={() => commit(reaction.kind)}
                title={text}
                className={cn(
                  'grid h-9 w-9 place-items-center rounded-full text-lg transition-transform duration-150 ease-out will-change-transform hover:bg-surface-2',
                  selected === reaction.kind && 'bg-primary-soft',
                  isHovered ? '-translate-y-2 scale-[1.45]' : isNeighbour ? '-translate-y-1 scale-[1.15]' : 'scale-100',
                )}
              >
                <span aria-hidden="true">{reaction.emoji}</span>
              </button>
            )
          })}
          {hoveredMeta && (
            <span className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-surface shadow-pop">
              {language === 'ar' ? hoveredMeta.ar : hoveredMeta.en}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
