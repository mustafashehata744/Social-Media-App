import { beforeEach, describe, expect, it } from 'vitest'
import { resetDB } from './db'
import { addComment, createPost, listPostsPage } from './posts.service'
import { canSeePost, getPost, getPostsByAuthor, searchPosts } from './posts.local'
import { buildExport, deleteAccount } from './export.service'
import {
  decideVerification, getVerification, listReports, requestVerification, resolveReport,
} from './moderation.service'
import { getAchievements, getMemories } from './achievements.service'
import { acceptFriendRequest, getIncomingRequests, sendFriendRequest } from './users.service'
import { read, write } from '@/lib/storage'
import { KEYS } from './db'

beforeEach(() => {
  localStorage.clear()
  resetDB()
})

describe('post privacy', () => {
  it('shows public posts to everyone and only-me posts to the author', async () => {
    const publicPost = await createPost('u5', 'منشور عام')
    const privatePost = await createPost('u5', 'منشور لنفسي', undefined, undefined, undefined, 'only-me')

    expect(canSeePost(publicPost, 'u6')).toBe(true)
    expect(canSeePost(privatePost, 'u6')).toBe(false)
    expect(canSeePost(privatePost, 'u5')).toBe(true)

    const feed = (await listPostsPage('u6', 1, 50)).posts.map((post) => post.id)
    expect(feed).toContain(publicPost.id)
    expect(feed).not.toContain(privatePost.id)
  })

  it('shows friends-only posts to friends and hides them from strangers', async () => {
    const post = await createPost('u5', 'للأصدقاء بس', undefined, undefined, undefined, 'friends')

    expect(canSeePost(post, 'u6')).toBe(false)

    await sendFriendRequest('u5', 'u6')
    await acceptFriendRequest(getIncomingRequests('u6')[0].id)

    expect(canSeePost(post, 'u6')).toBe(true)
    expect((await listPostsPage('u6', 1, 50)).posts.map((item) => item.id)).toContain(post.id)
    expect(getPostsByAuthor('u5', 'u6').map((item) => item.id)).toContain(post.id)
    expect(searchPosts('للأصدقاء', 'u6').map((item) => item.id)).toContain(post.id)
  })
})

describe('moderation', () => {
  it('hides reported content from every feed without deleting it', async () => {
    const post = await createPost('u5', 'محتوى مخالف')
    const report = await (await import('./moderation.service')).reportContent('u6', 'post', post.id, 'بريد عشوائي')

    expect(listReports()).toHaveLength(1)
    await resolveReport(report.id, 'hidden')

    expect(getPost(post.id)).toBeTruthy()
    expect(canSeePost(getPost(post.id)!, 'u6')).toBe(false)
    expect((await listPostsPage('u6', 1, 50)).posts.map((item) => item.id)).not.toContain(post.id)
    expect(listReports()[0].status).toBe('actioned')
  })

  it('removes reported content and dismisses reports', async () => {
    const post = await createPost('u5', 'هيتم حذفه')
    const moderation = await import('./moderation.service')
    const first = await moderation.reportContent('u6', 'post', post.id, 'مضايقة')
    await resolveReport(first.id, 'removed')
    expect(getPost(post.id)).toBeUndefined()

    const other = await createPost('u5', 'بلاغ هيتم تجاهله')
    const second = await moderation.reportContent('u6', 'post', other.id, 'معلومات مضللة')
    await resolveReport(second.id, 'dismissed')
    expect(listReports().find((item) => item.id === second.id)?.status).toBe('dismissed')
    expect(getPost(other.id)).toBeTruthy()
  })

  it('keeps the reporter private from the reported person', async () => {
    const post = await createPost('u5', 'بلاغ')
    const moderation = await import('./moderation.service')
    const report = await moderation.reportContent('u6', 'post', post.id, 'إزعاج')

    // The moderator sees who reported; the reported author's own view does not.
    expect(listReports()[0].reporterId).toBe('u6')
    expect(buildExport('u5').notifications.some((item: unknown) =>
      JSON.stringify(item).includes(report.reporterId))).toBe(false)
  })
})

describe('verification', () => {
  it('only shows the badge after approval', async () => {
    const request = await requestVerification('u5', 'لينك شغل')
    expect(getVerification('u5')?.status).toBe('pending')
    expect((await import('./users.service')).getUser('u5')?.verified).toBeFalsy()

    await decideVerification(request.id, 'approved')

    expect(getVerification('u5')?.status).toBe('approved')
    expect((await import('./users.service')).getUser('u5')?.verified).toBe(true)
  })

  it('refuses a second request while one is pending', async () => {
    await requestVerification('u5', 'أول طلب')
    await expect(requestVerification('u5', 'تاني')).rejects.toThrow()
  })
})

describe('export and deletion', () => {
  it('exports only this account’s data', async () => {
    const own = await createPost('u5', 'منشوري')
    await createPost('u6', 'منشور غيري')
    const data = buildExport('u5')

    expect(data.account?.id).toBe('u5')
    expect(data.posts.map((post) => post.id)).toContain(own.id)
    expect(data.posts.every((post) => post.authorId === 'u5')).toBe(true)
    expect(JSON.stringify(data)).not.toContain('منشور غيري')
  })

  it('deletes the account without touching other people’s posts', async () => {
    const mine = await createPost('u_p4', 'هيتمسح')
    const theirs = await createPost('u6', 'يفضل')
    await addComment(theirs.id, 'u_p4', 'تعليقي على منشور غيري')

    const { removedPosts } = deleteAccount('u_p4')

    expect(removedPosts).toBe(1)
    expect(getPost(mine.id)).toBeUndefined()
    expect(getPost(theirs.id)?.content).toBe('يفضل')
    expect(getPost(theirs.id)?.comments).toHaveLength(0)
    expect(read(KEYS.users, []).some((user: { id: string }) => user.id === 'u_p4')).toBe(false)
  })
})

describe('achievements and memories', () => {
  it('earns achievements from real activity only', async () => {
    const before = getAchievements('u_p4')
    expect(before.find((item) => item.id === 'first-post')?.earned).toBe(false)

    const post = await createPost('u_p4', 'أول منشور')
    const after = getAchievements('u_p4')
    expect(after.find((item) => item.id === 'first-post')?.earned).toBe(true)
    expect(after.find((item) => item.id === 'ten-posts')?.earned).toBe(false)

    for (let index = 0; index < 10; index += 1) {
      await (await import('./posts.service')).setReaction(post.id, `u${index + 6}`, 'love')
    }
    expect(getAchievements('u_p4').find((item) => item.id === 'reactions-25')?.progress).toBe(10)
  })

  it('finds memories from the same day in earlier months', async () => {
    const now = new Date(2026, 11, 12, 10, 0, 0)
    const older = new Date(2025, 11, 12, 9, 0, 0).toISOString()
    write(KEYS.posts, [
      ...read<unknown[]>(KEYS.posts, []),
      {
        id: 'mem1', authorId: 'u5', content: 'ذكرى', createdAt: older, likes: [], comments: [], shares: 0,
      },
    ])

    const memories = getMemories('u5', now)
    expect(memories.map((memory) => memory.post.id)).toContain('mem1')
    expect(memories[0].yearsAgo).toBe(1)
  })
})

describe('voice comments', () => {
  it('stores a recorded note and refuses one that is too large', async () => {
    const { addComment } = await import('./posts.service')
    const post = await createPost('u1', 'منشور للصوت')
    const comment = await addComment(post.id, 'u2', '', { dataUrl: 'data:audio/webm;base64,AAAA', seconds: 3 })
    expect(comment.audio?.startsWith('data:audio')).toBe(true)
    expect(comment.audioSeconds).toBe(3)
    await expect(addComment(post.id, 'u2', '', { dataUrl: `data:audio/webm;base64,${'A'.repeat(2_000_001)}`, seconds: 3 })).rejects.toThrow()
  })
})
