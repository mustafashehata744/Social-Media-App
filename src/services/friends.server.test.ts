import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  rows: {} as Record<string, unknown>,
  failures: {} as Record<string, { message?: string; code?: string }>,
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
  answerServerFriendRequest, personToUser, refreshServerFriends, removeServerFriend, searchServerPeople,
  sendServerFriendRequest, serverFriendIds, serverFriends, serverIncomingRequests, serverOutgoingRequests,
  serverPeople, serverPerson, subscribeServerFriends,
} = await import('./friends.server')

const ME = 'me-1'
const PEER = 'peer-1'

function friendRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'f-1', peer_id: PEER, peer_name: 'سارة', peer_username: 'sara',
    peer_avatar: 'https://files.example/sara.jpg', since: '2026-12-21T10:00:00.000Z',
    ...overrides,
  }
}

function requestRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'r-1', peer_id: 'peer-2', peer_name: 'كريم', peer_avatar: null,
    incoming: true, created_at: '2026-12-21T11:00:00.000Z',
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

describe('friends on the server', () => {
  it('loads friends and splits pending requests by direction', async () => {
    state.rows.vynk_friends = [friendRow()]
    state.rows.vynk_friend_requests = [requestRow(), requestRow({ id: 'r-2', peer_id: 'peer-3', incoming: false })]

    await refreshServerFriends(ME)

    expect(serverFriends().map((friend) => friend.name)).toEqual(['سارة'])
    expect(serverFriends()[0].avatar).toBe('https://files.example/sara.jpg')
    expect(serverFriendIds()).toEqual([PEER])
    expect(serverIncomingRequests()).toHaveLength(1)
    expect(serverIncomingRequests()[0]).toMatchObject({ id: 'r-1', fromId: 'peer-2', toId: ME, status: 'pending' })
    expect(serverOutgoingRequests()).toHaveLength(1)
    expect(serverOutgoingRequests()[0]).toMatchObject({ id: 'r-2', fromId: ME, toId: 'peer-3' })
  })

  it('keeps the names and photos of people in pending requests', async () => {
    state.rows.vynk_friends = []
    state.rows.vynk_friend_requests = [requestRow()]

    await refreshServerFriends(ME)

    expect(serverPerson('peer-2')?.name).toBe('كريم')
    expect(serverPerson('missing')).toBeUndefined()
  })

  it('asks the server for a friendship and reloads the lists', async () => {
    state.rows.vynk_friends = []
    state.rows.vynk_friend_requests = []

    await sendServerFriendRequest(PEER)

    expect(state.calls[0]).toEqual({ name: 'vynk_friend_request_to', args: { p_person: PEER } })
    // The lists are read again after the write, so the page never shows stale state.
    expect(state.calls.map((call) => call.name)).toContain('vynk_friends')
  })

  it('turns a duplicate request into a plain message', async () => {
    state.failures.vynk_friend_request_to = { message: 'Request or friendship already exists', code: '23505' }
    await expect(sendServerFriendRequest(PEER)).rejects.toThrow(/بالفعل|already/)
  })

  it('answers a request with the state the database expects', async () => {
    await answerServerFriendRequest('r-1', true)
    await answerServerFriendRequest('r-1', false)

    const answers = state.calls.filter((call) => call.name === 'vynk_friend_answer').map((call) => call.args)
    expect(answers).toEqual([
      { p_id: 'r-1', p_state: 'accepted' },
      { p_id: 'r-1', p_state: 'declined' },
    ])
  })

  it('removes a friend by person', async () => {
    await removeServerFriend(PEER)
    expect(state.calls[0]).toEqual({ name: 'vynk_friend_remove', args: { p_person: PEER } })
  })

  it('searches people and keeps the relation the server reported', async () => {
    state.rows.vynk_people_search = [
      { id: 'p-1', display_name: 'منى', username: 'mona', avatar_url: null, relation: 'friends' },
    ]

    const people = await searchServerPeople(' منى ')

    expect(state.calls[0]).toEqual({ name: 'vynk_people_search', args: { p_query: 'منى' } })
    expect(people[0].relation).toBe('friends')
    expect(serverPeople()).toHaveLength(1)
    expect(serverPerson('p-1')?.name).toBe('منى')
  })

  it('says so plainly when the server refuses the read', async () => {
    state.failures.vynk_friends = { message: 'boom' }
    await expect(refreshServerFriends(ME)).rejects.toThrow(/جرّب تاني|Try again/)
  })

  it('builds an app user out of a server row', () => {
    const user = personToUser({ id: 'x', display_name: 'نور', avatar_url: null })
    expect(user).toMatchObject({ id: 'x', name: 'نور', avatar: '', email: '' })
  })

  it('refreshes when a friendship changes elsewhere', async () => {
    state.rows.vynk_friends = []
    state.rows.vynk_friend_requests = []
    await refreshServerFriends(ME)
    const onChange = vi.fn()

    const stop = subscribeServerFriends(onChange)
    state.rows.vynk_friends = [friendRow()]
    state.listeners[0]({})
    await vi.waitFor(() => expect(onChange).toHaveBeenCalled())

    expect(serverFriends()).toHaveLength(1)
    stop()
    expect(state.removedChannels).toBe(1)
  })
})
