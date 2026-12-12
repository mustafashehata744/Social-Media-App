import { beforeEach, describe, expect, it } from 'vitest'
import { KEYS, resetDB } from './db'
import { write } from '@/lib/storage'
import { getPostStats, getUserAnalytics, recordView } from './analytics.service'
import { addComment, createPost } from './posts.service'

beforeEach(() => {
  localStorage.clear()
  resetDB()
  write(KEYS.postViews, [])
  write(KEYS.posts, [])
})

describe('post analytics', () => {
  it('counts one view per account and ignores repeats', async () => {
    const post = await createPost('u1', 'منشور للتحليلات')
    recordView(post.id, 'u2')
    recordView(post.id, 'u2')
    recordView(post.id, 'u3')
    expect(getPostStats(post).views).toBe(2)
  })

  it('adds reactions, comments and shares into the interaction rate', async () => {
    const post = await createPost('u1', 'منشور بتفاعل')
    recordView(post.id, 'u2')
    recordView(post.id, 'u3')
    await addComment(post.id, 'u2', 'تعليق')
    const updated = (await import('./posts.service')).getPost(post.id)!
    const stats = getPostStats(updated)
    expect(stats.views).toBe(2)
    expect(stats.comments).toBe(1)
    expect(stats.interactionsPerView).toBeGreaterThan(0)
  })

  it('summarises only the owner posts and ranks the most viewed first', async () => {
    const first = await createPost('u1', 'الأول')
    const second = await createPost('u1', 'التاني')
    await createPost('u2', 'مش بتاعي')
    recordView(second.id, 'u2')
    recordView(second.id, 'u3')
    recordView(first.id, 'u2')
    const summary = getUserAnalytics('u1')
    expect(summary.posts).toBe(2)
    expect(summary.views).toBe(3)
    expect(summary.top[0].post.id).toBe(second.id)
    expect(getUserAnalytics('u3').posts).toBe(0)
  })
})
