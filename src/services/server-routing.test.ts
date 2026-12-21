import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API_USER_KEY, setCachedApiUser } from '@/lib/api'
import type { User } from '@/types'

/**
 * The browser demo and a real account share one set of screens. These tests pin
 * down the wiring: once a real account is signed in, friends, notifications and
 * groups come from the server modules, never from the browser store.
 */

const serverFriends = vi.hoisted(() => ({
  serverFriendIds: vi.fn(() => ['peer-1']),
  serverFriends: vi.fn(() => [{
    id: 'peer-1', name: 'سارة', email: '', avatar: '', bio: '', location: '', work: '', cover: '', joinedAt: '2026-12-21T10:00:00.000Z',
  }]),
  serverIncomingRequests: vi.fn(() => [{ id: 'r-1', fromId: 'peer-1', toId: 'me-1', status: 'pending' as const, createdAt: '2026-12-21T10:00:00.000Z' }]),
  serverOutgoingRequests: vi.fn(() => []),
  serverPerson: vi.fn(() => undefined),
  serverPeople: vi.fn(() => []),
  sendServerFriendRequest: vi.fn(async () => undefined),
  answerServerFriendRequest: vi.fn(async () => undefined),
  removeServerFriend: vi.fn(async () => undefined),
}))

const serverNotifications = vi.hoisted(() => ({
  loadServerNotifications: vi.fn(async () => [{
    id: 'n-1', userId: 'me-1', type: 'like' as const, text: 'تفاعل مع منشورك', createdAt: '2026-12-21T12:00:00.000Z', read: false,
  }]),
  serverUnreadNotifications: vi.fn(() => 2),
  markServerNotificationRead: vi.fn(async () => undefined),
  markAllServerNotificationsRead: vi.fn(async () => undefined),
  clearServerNotifications: vi.fn(async () => undefined),
}))

const serverGroups = vi.hoisted(() => ({
  serverGroups: vi.fn(() => []),
  serverGroup: vi.fn(() => ({ id: 'g-1', name: 'مجموعة', description: '', ownerId: 'me-1', memberIds: [], createdAt: '2026-12-21T09:00:00.000Z', memberCount: 3, joined: true })),
  loadServerGroups: vi.fn(async () => [{ id: 'g-1', name: 'مجموعة', description: '', ownerId: 'me-1', memberIds: [], createdAt: '2026-12-21T09:00:00.000Z', memberCount: 3, joined: true }]),
  loadServerGroup: vi.fn(async () => ({ id: 'g-1', name: 'مجموعة', description: '', ownerId: 'me-1', memberIds: [], createdAt: '2026-12-21T09:00:00.000Z', memberCount: 3, joined: true })),
  loadServerGroupMembers: vi.fn(async () => []),
  createServerGroup: vi.fn(async () => ({ id: 'g-2', name: 'جديدة', description: '', ownerId: 'me-1', memberIds: [], createdAt: '2026-12-21T09:00:00.000Z', memberCount: 1, joined: true })),
  joinServerGroup: vi.fn(async () => undefined),
  leaveServerGroup: vi.fn(async () => undefined),
}))

vi.mock('@/lib/supabase', () => ({ serverConfigured: true, supabase: null }))
vi.mock('./friends.server', () => serverFriends)
vi.mock('./notifications.server', () => serverNotifications)
vi.mock('./groups.server', () => serverGroups)

const users = await import('./users.service')
const notifications = await import('./notifications.service')
const community = await import('./community.service')

const ME = 'me-1'

function signInRealAccount() {
  const user: User = {
    id: ME, name: 'مصطفى', email: 'mustafa@example.com', avatar: '', bio: '', location: '', work: '',
    cover: 'from-sky-400 via-indigo-500 to-violet-600', joinedAt: '2026-12-13T12:00:00.000Z',
  }
  setCachedApiUser(user)
  localStorage.setItem(API_USER_KEY, JSON.stringify(user))
}

beforeEach(() => {
  localStorage.clear()
  signInRealAccount()
  vi.clearAllMocks()
})

describe('a real account reads friends from the server', () => {
  it('takes the friends list, ids and requests from the server module', () => {
    expect(users.getFriends(ME).map((friend) => friend.name)).toEqual(['سارة'])
    expect(users.getFriendIds(ME)).toEqual(['peer-1'])
    expect(users.areFriends(ME, 'peer-1')).toBe(true)
    expect(users.areFriends(ME, 'stranger')).toBe(false)
    expect(users.getIncomingRequests(ME)).toHaveLength(1)
    expect(users.getOutgoingRequests(ME)).toHaveLength(0)
  })

  it('sends, accepts, declines and removes through the server', async () => {
    await users.sendFriendRequest(ME, 'peer-9')
    expect(serverFriends.sendServerFriendRequest).toHaveBeenCalledWith('peer-9')

    await users.acceptFriendRequest('r-1')
    expect(serverFriends.answerServerFriendRequest).toHaveBeenCalledWith('r-1', true)

    await users.rejectFriendRequest('r-1')
    expect(serverFriends.answerServerFriendRequest).toHaveBeenCalledWith('r-1', false)

    await users.removeFriend(ME, 'peer-1')
    expect(serverFriends.removeServerFriend).toHaveBeenCalledWith('peer-1')
  })

  it('still refuses a request to yourself without touching the server', async () => {
    await expect(users.sendFriendRequest(ME, ME)).rejects.toThrow()
    expect(serverFriends.sendServerFriendRequest).not.toHaveBeenCalled()
  })
})

describe('a real account reads notifications from the server', () => {
  it('lists them from the server and counts the unseen ones', async () => {
    const list = await notifications.listNotifications(ME)
    expect(serverNotifications.loadServerNotifications).toHaveBeenCalledWith(ME)
    expect(list[0].id).toBe('n-1')
    expect(notifications.unreadCount(ME)).toBe(2)
  })

  it('marks and clears them on the server', async () => {
    await notifications.markNotificationRead('n-1')
    expect(serverNotifications.markServerNotificationRead).toHaveBeenCalledWith('n-1')

    await notifications.markAllRead(ME)
    expect(serverNotifications.markAllServerNotificationsRead).toHaveBeenCalled()

    await notifications.clearNotifications(ME)
    expect(serverNotifications.clearServerNotifications).toHaveBeenCalled()
  })
})

describe('a real account reads groups from the server', () => {
  it('loads the list, creates, joins and leaves through the server', async () => {
    const groups = await community.loadGroups()
    expect(serverGroups.loadServerGroups).toHaveBeenCalled()
    expect(groups[0].memberCount).toBe(3)

    const created = await community.createGroup(ME, 'جديدة', '')
    expect(serverGroups.createServerGroup).toHaveBeenCalledWith('جديدة', '')
    expect(created.id).toBe('g-2')

    await community.setGroupMembership('g-1', ME, true)
    expect(serverGroups.joinServerGroup).toHaveBeenCalledWith('g-1')

    await community.setGroupMembership('g-1', ME, false)
    expect(serverGroups.leaveServerGroup).toHaveBeenCalledWith('g-1')
  })
})
