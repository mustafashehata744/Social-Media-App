import { describe, expect, it } from 'vitest'
import { REACTIONS, REACTION_KINDS, reactionMeta, summarizeReactions } from './reactions'

describe('reactions', () => {
  it('offers exactly the seven Facebook-style reactions in picker order', () => {
    expect(REACTION_KINDS).toEqual(['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry'])
    expect(REACTIONS.every((reaction) => reaction.emoji.length > 0)).toBe(true)
  })

  it('counts each kind and lists the most used first', () => {
    const summary = summarizeReactions(
      { u1: 'love', u2: 'love', u3: 'haha', u4: 'like' },
      [],
    )

    expect(summary.total).toBe(4)
    expect(summary.top).toEqual([
      { kind: 'love', count: 2 },
      { kind: 'haha', count: 1 },
      { kind: 'like', count: 1 },
    ])
  })

  it('falls back to plain likes for posts saved before the picker existed', () => {
    const summary = summarizeReactions(undefined, ['u1', 'u2'])
    expect(summary.total).toBe(2)
    expect(summary.top).toEqual([{ kind: 'like', count: 2 }])
  })

  it('ignores a reaction kind this build does not know', () => {
    const summary = summarizeReactions({ u1: 'sparkle' as never, u2: 'wow' }, [])
    expect(summary.total).toBe(1)
    expect(summary.top).toEqual([{ kind: 'wow', count: 1 }])
  })

  it('falls back to the first reaction for an unknown kind', () => {
    expect(reactionMeta('sparkle' as never).kind).toBe('like')
  })
})
