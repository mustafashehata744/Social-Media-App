import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetDB, KEYS } from './db'
import { write } from '@/lib/storage'
import type { ApiPost } from './posts.api'
import { addComment, createPost, deleteComment, deletePost, listPostsPage, setReaction, sharePost } from './posts.service'
import { getPost, getTrendingTags } from './posts.local'
import { restoreCachedCoursePostData } from './posts.cache'
import { listNotifications } from './notifications.service'
import { setApiToken } from '@/lib/api'
import { getUser } from './users.service'

beforeEach(() => {
  localStorage.clear()
  resetDB()
})

describe('posts.service', () => {
  it('restores cached Route author and media fields without replacing local interactions', () => {
    const cached = {
      id: 'route-post-1',
      authorId: 'course-author:route-post-1',
      content: 'cached post',
      images: [],
      createdAt: '2026-12-20T00:00:00.000Z',
      likes: ['course-like:route-post-1:0'],
      comments: [{ id: 'local-comment', postId: 'route-post-1', authorId: 'course-comment:local-comment', content: 'hello', createdAt: '2026-12-20T00:00:00.000Z', likes: [] }],
      shares: 0,
      source: 'api' as const,
    }
    write(KEYS.posts, [cached])
    const apiPost: ApiPost = {
      id: 'route-post-1',
      authorId: 'route-author-1',
      author: {
        id: 'route-author-1', name: 'Route Author', email: '', avatar: 'https://example.com/avatar.jpg',
        bio: '', location: '', work: '',
      },
      content: 'cached post',
      images: ['https://example.com/photo.jpg'],
      createdAt: '2026-12-20T00:00:00.000Z',
      likes: [],
      comments: [],
      shares: 0,
    }

    expect(restoreCachedCoursePostData([apiPost])).toEqual(['route-post-1'])
    expect(getPost('route-post-1')).toMatchObject({
      authorId: 'route-author-1',
      image: 'https://example.com/photo.jpg',
      images: ['https://example.com/photo.jpg'],
      likes: ['course-like:route-post-1:0'],
      comments: [{ id: 'local-comment', authorId: 'course-comment:local-comment' }],
    })
  })

  it('creates a post and rejects an empty one', async () => {
    const post = await createPost('u_test', 'hello')
    expect(getPost(post.id)?.content).toBe('hello')
    await expect(createPost('u_test', '   ')).rejects.toThrow()
  })

  it('creates a text-only API post with a body field', async () => {
    setApiToken('test-token')
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: { id: 'api-text-post', body: 'hello from API' },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)

    await createPost('u_test', 'hello from API')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const requestPayload = JSON.parse(String(init.body)) as Record<string, unknown>
    expect(requestPayload.body).toBe('hello from API')
    expect(requestPayload).not.toHaveProperty('content')
    expect(requestPayload).not.toHaveProperty('text')
    expect(requestPayload).not.toHaveProperty('image')
    expect(requestPayload).not.toHaveProperty('images')
    setApiToken(null)
  })

  it('counts a share only once per user', async () => {
    const post = await createPost('u_author', 'share me')
    await sharePost(post.id, 'u_a')
    await sharePost(post.id, 'u_a')
    await sharePost(post.id, 'u_b')
    expect(getPost(post.id)?.shares).toBe(2)
  })

  it('sets and clears a reaction', async () => {
    const post = await createPost('u_author', 'react')
    await setReaction(post.id, 'u_a', 'love')
    expect(getPost(post.id)?.likes).toEqual(['u_a'])
    await setReaction(post.id, 'u_a', null)
    expect(getPost(post.id)?.likes).toEqual([])
  })

  it('stores any of the six reactions and switches between them', async () => {
    const post = await createPost('u_author', 'react twice')
    await setReaction(post.id, 'u_a', 'haha')
    await setReaction(post.id, 'u_b', 'angry')
    expect(getPost(post.id)?.reactions).toEqual({ u_a: 'haha', u_b: 'angry' })

    await setReaction(post.id, 'u_a', 'sad')
    expect(getPost(post.id)?.reactions?.u_a).toBe('sad')
    expect(getPost(post.id)?.likes).toEqual(['u_a', 'u_b'])
  })

  it('notifies the person mentioned in a post, and only them', async () => {
    await createPost('u_test', 'شكرًا @أحمد_محمد على الشغل')

    const mentions = (await listNotifications('u1')).filter((item) => item.type === 'mention')
    expect(mentions).toHaveLength(1)
    expect(mentions[0].actorId).toBe('u_test')
    expect((await listNotifications('u2')).filter((item) => item.type === 'mention')).toHaveLength(0)
  })

  it('notifies a mention inside a comment', async () => {
    const post = await createPost('u_author', 'منشور')
    await addComment(post.id, 'u_test', 'رأي @سارة_عبدالله؟')

    const mentions = (await listNotifications('u2')).filter((item) => item.type === 'mention')
    expect(mentions).toHaveLength(1)
  })

  it('ranks trending tags by recent engagement, not raw count', async () => {
    const quiet = await createPost('u_a', 'كلام عن #هادئ')
    const busy = await createPost('u_b', 'كلام عن #متفاعل')
    await setReaction(busy.id, 'u1', 'love')
    await setReaction(busy.id, 'u2', 'haha')
    await setReaction(quiet.id, 'u1', 'like')

    const tags = getTrendingTags(8)
    const order = tags.map((item) => item.tag)
    expect(order.indexOf('متفاعل')).toBeLessThan(order.indexOf('هادئ'))
    expect(tags.find((item) => item.tag === 'متفاعل')?.count).toBe(1)
  })

  it('only lets the author delete a post', async () => {
    const post = await createPost('u_author', 'mine')
    await expect(deletePost(post.id, 'u_other')).rejects.toThrow()
    await deletePost(post.id, 'u_author')
    expect(getPost(post.id)).toBeUndefined()
  })

  it('adds a comment to a post', async () => {
    const post = await createPost('u_author', 'comment here')
    await addComment(post.id, 'u_a', ' nice ')
    expect(getPost(post.id)?.comments[0].content).toBe('nice')
  })

  it('uses total page metadata when the API omits nextPage and hasNextPage', async () => {
    setApiToken('test-token')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: { posts: [{ id: 'api-post', content: 'hello' }] },
      meta: { page: 1, totalPages: 2 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })))

    await expect(listPostsPage('u1')).resolves.toMatchObject({
      hasMore: true,
      nextPage: 2,
    })
  })

  it('caches API post authors with their names and profile photos', async () => {
    setApiToken('test-token')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: {
        posts: [{
          id: 'api-post',
          content: 'hello',
          user: { _id: 'api-author', name: 'API Author', photo: 'https://example.com/avatar.jpg' },
        }],
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })))

    await listPostsPage('u1')

    expect(getUser('api-author')).toMatchObject({
      name: 'API Author',
      avatar: 'https://example.com/avatar.jpg',
    })
  })

  it('counts only available comments, not inaccessible API totals', async () => {
    setApiToken('test-token')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: {
        posts: [
          { id: 'api-post-1', content: 'first', commentsCount: 2, sharesCount: 1 },
          { id: 'api-post-2', content: 'second', commentCount: '7', shareCount: '3' },
        ],
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })))

    const result = await listPostsPage('u1')

    expect(result.posts.map(({ commentsCount, shares }) => [commentsCount, shares])).toEqual([[0, 1], [0, 3]])
  })
})

 it('keeps real comment counts after add, delete and a fresh read', async () => {
    const post = await createPost('u_author', 'comment lifecycle')
    expect(getPost(post.id)?.commentsCount).toBe(0)
    const comment = await addComment(post.id, 'u_a', 'visible comment')
    expect(getPost(post.id)?.commentsCount).toBe(1)
    expect(getPost(post.id)?.comments[0].content).toBe('visible comment')
    await deleteComment(post.id, comment.id, 'u_a')
    expect(getPost(post.id)?.commentsCount).toBe(0)
    await expect(addComment(post.id, 'u_a', '  ')).rejects.toThrow()
  })
