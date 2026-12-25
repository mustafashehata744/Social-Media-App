import type { CSSProperties } from 'react'
import ReactionGlyph from '@/components/posts/ReactionGlyph'
import type { ReactionKind } from '@/types'

const PIECES = [
  { dx: -26, dy: -34, rot: -22, size: 13, delay: 0 },
  { dx: 24, dy: -38, rot: 20, size: 12, delay: 30 },
  { dx: -8, dy: -48, rot: 8, size: 15, delay: 60 },
  { dx: 40, dy: -16, rot: 30, size: 11, delay: 20 },
  { dx: -42, dy: -14, rot: -30, size: 11, delay: 45 },
  { dx: 4, dy: -30, rot: -6, size: 10, delay: 90 },
]

/** The little puff of the chosen reaction that floats up from the button, then disappears. */
export default function ReactionBurst({ kind }: { kind: ReactionKind }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 z-20 h-0 w-0">
      {PIECES.map((piece, index) => (
        <span
          key={index}
          className="burst-piece absolute left-0 top-0 block"
          style={{
            width: piece.size,
            height: piece.size,
            '--dx': `${piece.dx}px`,
            '--dy': `${piece.dy}px`,
            '--rot': `${piece.rot}deg`,
            animationDelay: `${piece.delay}ms`,
          } as CSSProperties}
        >
          <ReactionGlyph kind={kind} size={piece.size} />
        </span>
      ))}
    </span>
  )
}
