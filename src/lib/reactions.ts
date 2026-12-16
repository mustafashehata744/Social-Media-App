import type { ReactionKind } from '@/types'

export interface ReactionMeta {
  kind: ReactionKind
  emoji: string
  ar: string
  en: string
  /** Text colour for the selected state. */
  color: string
  /** Solid bubble colour behind the emoji in the summary row. */
  bubble: string
}

/** The seven reactions, in picker order (Facebook order). */
export const REACTIONS: ReactionMeta[] = [
  { kind: 'like', emoji: '👍', ar: 'أعجبني', en: 'Like', color: 'text-primary', bubble: 'bg-primary' },
  { kind: 'love', emoji: '❤️', ar: 'أحببته', en: 'Love', color: 'text-rose-500', bubble: 'bg-rose-500' },
  { kind: 'care', emoji: '🫶', ar: 'أدعمني', en: 'Care', color: 'text-amber-500', bubble: 'bg-amber-500' },
  { kind: 'haha', emoji: '😂', ar: 'هاها', en: 'Haha', color: 'text-amber-500', bubble: 'bg-amber-400' },
  { kind: 'wow', emoji: '😮', ar: 'واو', en: 'Wow', color: 'text-amber-500', bubble: 'bg-amber-400' },
  { kind: 'sad', emoji: '😢', ar: 'أحزنني', en: 'Sad', color: 'text-sky-500', bubble: 'bg-sky-500' },
  { kind: 'angry', emoji: '😡', ar: 'أغضبني', en: 'Angry', color: 'text-orange-600', bubble: 'bg-orange-600' },
]

export const REACTION_KINDS: ReactionKind[] = REACTIONS.map((reaction) => reaction.kind)

export function reactionMeta(kind: ReactionKind): ReactionMeta {
  return REACTIONS.find((reaction) => reaction.kind === kind) ?? REACTIONS[0]
}

export interface ReactionSummary {
  total: number
  /** Kinds that at least one person picked, most used first. */
  top: Array<{ kind: ReactionKind; count: number }>
}

/** Counts for the row under a post. Falls back to `likes` for older stored posts. */
export function summarizeReactions(
  reactions: Record<string, ReactionKind> | undefined,
  likes: string[],
): ReactionSummary {
  const counts = new Map<ReactionKind, number>()
  const entries = reactions
    ? Object.values(reactions)
    : likes.map(() => 'like' as ReactionKind)

  entries.forEach((kind) => {
    if (!REACTION_KINDS.includes(kind)) return
    counts.set(kind, (counts.get(kind) ?? 0) + 1)
  })

  const top = [...counts.entries()]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count)

  const total = top.reduce((sum, item) => sum + item.count, 0)
  return { total, top }
}
