import { reactionIcon } from '@/lib/assets'
import type { ReactionKind } from '@/types'

/** Renders Facebook's reaction artwork; the badge is part of the graphic, so no CSS circle. */
export default function ReactionGlyph({ kind, size = 32, className }: { kind: ReactionKind; size?: number; className?: string }) {
  return (
    <img
      src={reactionIcon(kind)}
      alt=""
      aria-hidden="true"
      draggable={false}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={className}
    />
  )
}
