import { reactionMeta } from '@/lib/reactions'
import type { ReactionKind } from '@/types'

/**
 * The care reaction has no matching emoji, so it is drawn here as a heart holding a hand,
 * in the same flat style as the other six.
 */
export function CareIcon({ size = 18 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <path
        fill="#F5A623"
        d="M12 20.6c-1.1 0-2.2-.4-3-1.2l-5-4.6C2.4 13.4 1.6 11.7 1.8 10c.2-1.9 1.5-3.5 3.3-4.1 1.9-.6 4 .1 5.1 1.7l1.8 2.4 1.8-2.4c1.1-1.6 3.2-2.3 5.1-1.7 1.8.6 3.1 2.2 3.3 4.1.2 1.7-.6 3.4-1.9 4.6l-5.3 4.8c-.8.8-1.9 1.2-3 1.2Z"
      />
      <g fill="#FFF6E4">
        <rect x="8.4" y="12.2" width="1.7" height="3.6" rx="0.85" />
        <rect x="10.6" y="11.4" width="1.7" height="4.4" rx="0.85" />
        <rect x="12.8" y="12.2" width="1.7" height="3.6" rx="0.85" />
        <path d="M7.4 15.1h8.2a1.7 1.7 0 0 1 1.7 1.7v.9a2.6 2.6 0 0 1-2.6 2.6H8.3a2.6 2.6 0 0 1-2.6-2.6v-.9a1.7 1.7 0 0 1 1.7-1.7Z" />
      </g>
    </svg>
  )
}

export default function ReactionGlyph({ kind, size = 18 }: { kind: ReactionKind; size?: number }) {
  if (kind === 'care') return <CareIcon size={size} />
  return (
    <span aria-hidden="true" style={{ fontSize: size, lineHeight: 1 }}>
      {reactionMeta(kind).emoji}
    </span>
  )
}
