import { describe, expect, it } from 'vitest'
import { parsePostResponse, parsePostsResponse, toApiPost } from './posts.api'

const rawPost = {
  _id: 'p1',
  body: 'أول منشور',
  user: { _id: 'u1', name: 'مصطفي', profilePhoto: 'avatar.jpg' },
  likes: ['u2', { _id: 'u3' }],
  sharesCount: '4',
  comments: [
    { _id: 'c1', content: 'جامد', userId: 'u2', createdAt: '2026-12-01T10:00:00.000Z' },
    { nope: true },
  ],
  createdAt: '2026-12-01T09:00:00.000Z',
}

describe('the API boundary', () => {
  it('normalises the names the course API actually sends', () => {
    const post = toApiPost(rawPost)

    expect(post).not.toBeNull()
    expect(post).toMatchObject({
      id: 'p1',
      authorId: 'u1',
      content: 'أول منشور',
      shares: 4,
      images: [],
    })
    expect(post?.author?.name).toBe('مصطفي')
    expect(post?.likes).toEqual(['u2', 'u3'])
    expect(post?.comments).toHaveLength(1)
    expect(post?.comments[0]).toMatchObject({ id: 'c1', authorId: 'u2', content: 'جامد' })
  })

  it('rejects a record that cannot be a post instead of passing it through', () => {
    expect(toApiPost({ content: 'no id at all' })).toBeNull()
    expect(toApiPost('a string')).toBeNull()
    expect(toApiPost(null)).toBeNull()
  })

  it('keeps only reaction kinds the UI knows', () => {
    const post = toApiPost({ _id: 'p2', reactions: { u1: 'love', u2: 'explode' } })
    expect(post?.reactions).toEqual({ u1: 'love' })
  })

  it('reads a list payload with meta from either the body or the envelope', () => {
    const fromBody = parsePostsResponse({ posts: [rawPost], meta: { page: 2, pages: 5 } })
    expect(fromBody.posts).toHaveLength(1)
    expect(fromBody.meta).toMatchObject({ page: 2, pages: 5 })

    const fromEnvelope = parsePostsResponse([rawPost], { page: 1, totalPages: 3 })
    expect(fromEnvelope.posts).toHaveLength(1)
    expect(fromEnvelope.meta).toMatchObject({ page: 1, totalPages: 3 })
  })

  it('returns an empty page instead of throwing on an unusable body', () => {
    expect(parsePostsResponse(null).posts).toEqual([])
    expect(parsePostsResponse({ items: [rawPost] }).posts).toHaveLength(1)
  })

  it('reads one post from a wrapped or bare response', () => {
    expect(parsePostResponse({ post: rawPost })?.id).toBe('p1')
    expect(parsePostResponse(rawPost)?.id).toBe('p1')
    expect(parsePostResponse({ post: null })).toBeNull()
  })
})
