import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ThumbsUp } from 'lucide-react'
import { useLanguage } from '@/context/LanguageContext'
import { useClickOutside } from '@/hooks/useClickOutside'
import { REACTIONS, reactionMeta } from '@/lib/reactions'
import ReactionGlyph from './ReactionGlyph'
import { cn } from '@/lib/utils'
import type { ReactionKind } from '@/types'

interface Props {
  selected: ReactionKind | null
  disabled: boolean
  onReact: (reaction: ReactionKind | null) => void
}

/** Fast enough to feel instant, long enough that a plain tap still likes. */
const HOLD_MS = 150
const SPRING = 'cubic-bezier(.34,1.56,.64,1)'

export default function ReactionButton({ selected, disabled, onReact }: Props) {
  const { t, language } = useLanguage()
  const [menuOpen, setMenuOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [labelX, setLabelX] = useState(0)
  const [overLike, setOverLike] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const likeRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])
  const holdTimer = useRef<number | null>(null)
  const held = useRef(false)
  const activeRef = useRef(-1)
  const overLikeRef = useRef(false)
  const committed = useRef(false)

  useEffect(() => { activeRef.current = activeIndex }, [activeIndex])
  useEffect(() => { overLikeRef.current = overLike }, [overLike])

  function clearHold() {
    if (holdTimer.current) window.clearTimeout(holdTimer.current)
    holdTimer.current = null
  }

  const closeMenu = useCallback(() => {
    setMenuOpen(false)
    setActiveIndex(-1)
    setOverLike(false)
  }, [])

  function startHold() {
    clearHold()
    held.current = false
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null
      held.current = true
      committed.current = false
      setMenuOpen(true)
      setActiveIndex(-1)
    }, HOLD_MS)
  }

  /** The icon under the finger is the only one that grows; the highlight hands over as the finger moves. */
  function trackPointer(clientX: number, clientY: number) {
    const bar = barRef.current
    if (!bar) return
    const rect = bar.getBoundingClientRect()
    let best = -1
    let bestDistance = Number.POSITIVE_INFINITY
    itemRefs.current.forEach((item, index) => {
      if (!item) return
      const box = item.getBoundingClientRect()
      const distance = Math.abs(box.left + box.width / 2 - clientX)
      if (distance < bestDistance) {
        bestDistance = distance
        best = index
      }
    })
    const overBar = clientY >= rect.top - 26 && clientY <= rect.bottom + 26 && clientX >= rect.left - 12 && clientX <= rect.right + 12
    if (overBar && best >= 0) {
      setActiveIndex(best)
      setLabelX(Math.min(Math.max(clientX - rect.left, 20), rect.width - 20))
      setOverLike(false)
      return
    }
    setActiveIndex(-1)
    const like = likeRef.current?.getBoundingClientRect()
    setOverLike(!!like && clientX >= like.left && clientX <= like.right && clientY >= like.top && clientY <= like.bottom)
  }

  function commit(kind: ReactionKind) {
    if (committed.current) return
    committed.current = true
    closeMenu()
    onReact(kind)
  }

  /** Touch keeps its own listeners so the browser cannot cancel the drag into a page scroll. */
  useEffect(() => {
    const el = likeRef.current
    if (!menuOpen || !el) return
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      event.preventDefault()
      trackPointer(touch.clientX, touch.clientY)
    }
    const onEnd = () => {
      clearHold()
      if (!menuOpen) return
      held.current = true
      const index = activeRef.current
      if (index >= 0) commit(REACTIONS[index].kind)
      else if (overLikeRef.current) commit('like')
      else closeMenu()
    }
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    return () => {
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [menuOpen, commit])

  useClickOutside(wrapperRef, closeMenu, menuOpen)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen, closeMenu])

  const current = selected ? reactionMeta(selected) : null
  const label = current ? (language === 'ar' ? current.ar : current.en) : t('إعجاب', 'Like')
  const activeMeta = activeIndex >= 0 ? REACTIONS[activeIndex] : null

  return (
    <div ref={wrapperRef} className="relative flex min-w-0">
      <button
        ref={likeRef}
        onClick={() => {
          if (held.current) { held.current = false; return }
          onReact(selected ? null : 'like')
        }}
        onPointerDown={(event) => {
          if (disabled || event.pointerType === 'touch') return
          try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* pointer already released */ }
          startHold()
        }}
        onPointerMove={(event) => {
          if (!menuOpen || event.pointerType === 'touch') return
          trackPointer(event.clientX, event.clientY)
        }}
        onPointerUp={(event) => {
          if (event.pointerType === 'touch') return
          clearHold()
          if (!menuOpen) return
          held.current = true
          const index = activeRef.current
          if (index >= 0) commit(REACTIONS[index].kind)
          else if (overLikeRef.current) commit('like')
          else closeMenu()
        }}
        onPointerCancel={(event) => {
          if (event.pointerType === 'touch') return
          clearHold()
          if (menuOpen) closeMenu()
        }}
        onPointerLeave={(event) => { if (event.pointerType !== 'touch') clearHold() }}
        onTouchStart={() => { if (!disabled) startHold() }}
        onContextMenu={(event) => event.preventDefault()}
        disabled={disabled}
        style={{ touchAction: 'pan-y' }}
        className={cn('flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-1 py-2.5 text-xs font-bold transition-colors hover:bg-surface-2 sm:px-2', current ? current.color : 'text-muted', menuOpen && 'bg-surface-2')}
        aria-label={label}
        aria-pressed={!!selected}
      >
        {current ? <ReactionGlyph kind={current.kind} size={17} /> : <ThumbsUp size={18} />}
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
          ref={barRef}
          role="menu"
          aria-label={t('التفاعلات', 'Reactions')}
          className="absolute bottom-full start-0 z-30 mb-2 flex max-w-[calc(100vw-1rem)] items-end gap-1 rounded-full border border-line bg-surface p-1.5 shadow-pop"
          style={{ touchAction: 'none', transformOrigin: 'bottom center', animation: `reaction-pop 170ms ${SPRING} both` }}
        >
          {REACTIONS.map((reaction, index) => {
            const text = language === 'ar' ? reaction.ar : reaction.en
            const isActive = activeIndex === index
            return (
              <button
                key={reaction.kind}
                ref={(node) => { itemRefs.current[index] = node }}
                role="menuitem"
                data-reaction={reaction.kind}
                aria-label={text}
                aria-current={selected === reaction.kind ? 'true' : undefined}
                onClick={() => commit(reaction.kind)}
                title={text}
                className={cn(
                  'grid h-9 w-9 place-items-center rounded-full text-lg will-change-transform hover:bg-surface-2',
                  selected === reaction.kind && 'bg-primary-soft',
                )}
                style={{
                  transform: isActive ? 'translateY(-8px) scale(1.45)' : 'translateY(0) scale(1)',
                  transition: `transform 190ms ${SPRING}`,
                }}
              >
                <ReactionGlyph kind={reaction.kind} size={20} />
              </button>
            )
          })}
          {activeMeta && (
            <span
              className="pointer-events-none absolute -top-8 rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold text-surface shadow-pop"
              style={{ left: 0, transform: `translateX(${labelX}px) translateX(-50%)`, transition: `transform 90ms ${SPRING}` }}
            >
              {language === 'ar' ? activeMeta.ar : activeMeta.en}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
