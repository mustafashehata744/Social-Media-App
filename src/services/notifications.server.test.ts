import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  rows: {} as Record<string, unknown>,
  failures: {} as Record<string, { message?: string }>,
  calls: [] as Array<{ name: string; args: unknown }>,
  listeners: [] as Array<(payload: unknown) => void>,
  removedChannels: 0,
}))

vi.mock('@/lib/supabase', () => {
  const channel = {
    on: (_event: string, _filter: unknown, handler: (payload: unknown) => void) => {
      state.listeners.push(handler)
      return channel
    },
    subscribe: () => channel,
  }
  return {
    supabase: {
      rpc: async (name: string, args: unknown) => {
        state.calls.push({ name, args })
        return state.failures[name]
          ? { data: null, error: state.failures[name] }
          : { data: state.rows[name] ?? [], error: null }
      },
      channel: () => channel,
      removeChannel: () => { state.removedChannels += 1 },
    },
  }
})

const {
  clearServerNotifications, loadServerNotifications, markAllServerNotificationsRead, markServerNotificationRead,
  serverNotifications, serverUnreadNotifications, subscribeServerNotifications, toAppNotification,
} = await import('./notifications.server')

const ME = 'me-1'

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'n-1', kind: 'reaction', actor_id: 'peer-1', actor_name: 'سارة', actor_avatar: null,
    post_id: 'post-1', thread_id: null, created_at: '2026-12-21T12:00:00.000Z', seen: false,
    ...overrides,
  }
}

beforeEach(() => {
  state.rows = {}
  state.failures = {}
  state.calls = []
  state.listeners = []
  state.removedChannels = 0
})

describe('notifications on the server', () => {
  it('maps every kind to the app type, wording and link', () => {
    const reaction = toAppNotification(row() as never, ME)
    expect(reaction).toMatchObject({ type: 'like', read: false, href: '/feed?post=sv:post-1', serverKind: 'reaction' })

    const comment = toAppNotification(row({ kind: 'comment' }) as never, ME)
    expect(comment).toMatchObject({ type: 'comment', href: '/feed?post=sv:post-1' })

    const request = toAppNotification(row({ kind: 'friend_request', post_id: null }) as never, ME)
    expect(request).toMatchObject({ type: 'friend', href: '/friends' })

    const accepted = toAppNotification(row({ kind: 'friend_accepted', post_id: null }) as never, ME)
    expect(accepted.type).toBe('friend')

    const message = toAppNotification(row({ kind: 'message', post_id: null, thread_id: 't-1' }) as never, ME)
    expect(message).toMatchObject({ type: 'message', href: '/messages' })
  })

  it('keeps the actor so a notice about someone new still shows a face and a name', () => {
    const notice = toAppNotification(row({ actor_avatar: 'https://files.example/sara.jpg' }) as never, ME)
    expect(notice.actorId).toBe('peer-1')
    expect(notice.actorName).toBe('سارة')
    expect(notice.actorAvatar).toBe('https://files.example/sara.jpg')
  })

  it('loads the list and counts the unseen ones', async () => {
    state.rows.vynk_notifications = [row(), row({ id: 'n-2', seen: true })]

    const list = await loadServerNotifications(ME)

    expect(state.calls[0]).toEqual({ name: 'vynk_notifications', args: { p_limit: 50 } })
    expect(list).toHaveLength(2)
    expect(serverNotifications()).toHaveLength(2)
    expect(serverUnreadNotifications()).toBe(1)
  })

  it('marks one notice read and keeps the cached list in step', async () => {
    state.rows.vynk_notifications = [row()]
    await loadServerNotifications(ME)

    await markServerNotificationRead('n-1')

    expect(state.calls.at(-1)).toEqual({ name: 'vynk_notification_read', args: { p_id: 'n-1' } })
    expect(serverUnreadNotifications()).toBe(0)
    expect(serverNotifications()[0].read).toBe(true)
  })

  it('marks everything read, then clears the list', async () => {
    state.rows.vynk_notifications = [row(), row({ id: 'n-2' })]
    await loadServerNotifications(ME)

    await markAllServerNotificationsRead()
    expect(serverUnreadNotifications()).toBe(0)

    await clearServerNotifications()
    expect(serverNotifications()).toHaveLength(0)
    expect(state.calls.map((call) => call.name)).toContain('vynk_notifications_clear')
  })

  it('says so plainly when the server refuses the read', async () => {
    state.failures.vynk_notifications = { message: 'boom' }
    await expect(loadServerNotifications(ME)).rejects.toThrow(/جرّب تاني|Try again/)
  })

  it('reloads when a notice arrives in an open tab', async () => {
    state.rows.vynk_notifications = []
    await loadServerNotifications(ME)
    const onChange = vi.fn()

    const stop = subscribeServerNotifications(onChange)
    state.rows.vynk_notifications = [row()]
    state.listeners[0]({})
    await vi.waitFor(() => expect(onChange).toHaveBeenCalled())

    expect(serverUnreadNotifications()).toBe(1)
    stop()
    expect(state.removedChannels).toBe(1)
  })
})
