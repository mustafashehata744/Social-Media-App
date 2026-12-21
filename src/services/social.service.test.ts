import { beforeEach, describe, expect, it } from 'vitest'
import { resetDB } from './db'
import {
  acceptFriendRequest, areFriends, getFollowerIds, getFollowingIds, getFriends,
  getIncomingRequests, getUser, isFollowing, isMuted, removeFriend, sendFriendRequest,
  toggleFollow, toggleMute,
} from './users.service'
import { listNotifications, markAllRead, unreadCount } from './notifications.service'
import { createPost, listPostsPage } from './posts.service'
import { getVisiblePosts } from './posts.local'

beforeEach(() => {
  localStorage.clear()
  resetDB()
})

describe('friend requests', () => {
  it('sends, notifies, accepts and shows up in both friend lists', async () => {
    await sendFriendRequest('u5', 'u6')

    expect(getIncomingRequests('u6')).toHaveLength(1)
    expect((await listNotifications('u6')).some((item) => item.type === 'friend')).toBe(true)

    const request = getIncomingRequests('u6')[0]
    await acceptFriendRequest(request.id)

    expect(areFriends('u5', 'u6')).toBe(true)
    expect(getFriends('u5').map((person) => person.id)).toContain('u6')
    expect(getFriends('u6').map((person) => person.id)).toContain('u5')
    expect((await listNotifications('u5')).some((item) => item.text.includes('قبل طلب الصداقة'))).toBe(true)
  })

  it('does not send a second request while one is pending', async () => {
    await sendFriendRequest('u5', 'u6')
    await expect(sendFriendRequest('u5', 'u6')).rejects.toThrow()
  })

  it('removing a friend clears the state for both sides', async () => {
    await sendFriendRequest('u5', 'u6')
    await acceptFriendRequest(getIncomingRequests('u6')[0].id)
    await removeFriend('u5', 'u6')

    expect(areFriends('u5', 'u6')).toBe(false)
    expect(getFriends('u6').map((person) => person.id)).not.toContain('u5')
    expect(getFriends('u5').map((person) => person.id)).not.toContain('u6')
  })
})

describe('follow', () => {
  it('follows and unfollows, updating both counts', async () => {
    expect(await toggleFollow('u1', 'u2')).toBe(true)
    expect(isFollowing('u1', 'u2')).toBe(true)
    expect(getFollowingIds('u1')).toContain('u2')
    expect(getFollowerIds('u2')).toContain('u1')

    expect(await toggleFollow('u1', 'u2')).toBe(false)
    expect(getFollowingIds('u1')).not.toContain('u2')
  })

  it('refuses to follow yourself', async () => {
    await expect(toggleFollow('u1', 'u1')).rejects.toThrow()
  })
})

describe('mute', () => {
  it('hides a muted person’s posts from the feed without unfriending', async () => {
    await createPost('u3', 'منشور من صديق هكتمه')
    const before = (await listPostsPage('u1', 1, 50)).posts.filter((post) => post.authorId === 'u3')
    expect(before.length).toBeGreaterThan(0)

    await toggleMute('u1', 'u3')

    expect(isMuted('u1', 'u3')).toBe(true)
    expect(areFriends('u1', 'u3')).toBe(true)
    expect((await listPostsPage('u1', 1, 50)).posts.some((post) => post.authorId === 'u3')).toBe(false)
    expect(getVisiblePosts('u1').some((post) => post.authorId === 'u3')).toBe(false)

    // Still visible to everyone else.
    expect((await listPostsPage('u6', 1, 50)).posts.some((post) => post.authorId === 'u3')).toBe(true)
  })
})

describe('notification badge', () => {
  it('counts exactly the unread notifications and drops to zero when marked read', async () => {
    const before = unreadCount('u6')
    await sendFriendRequest('u5', 'u6')
    await toggleFollow('u5', 'u6')

    const unread = unreadCount('u6')
    expect(unread).toBe(before + 2)
    expect((await listNotifications('u6')).filter((item) => !item.read)).toHaveLength(unread)

    await markAllRead('u6')
    expect(unreadCount('u6')).toBe(0)
  })

  it('keeps the mention setting honoured', async () => {
    await createPost('u2', 'مرحبًا @أحمد_محمد')
    expect((await listNotifications('u1')).some((item) => item.type === 'mention')).toBe(true)
    expect(getUser('u1')?.id).toBe('u1')
  })
})
