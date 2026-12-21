import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  rows: {} as Record<string, unknown>,
  failures: {} as Record<string, { message?: string; code?: string }>,
  calls: [] as Array<{ name: string; args: unknown }>,
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: async (name: string, args: unknown) => {
      state.calls.push({ name, args })
      return state.failures[name]
        ? { data: null, error: state.failures[name] }
        : { data: state.rows[name] ?? [], error: null }
    },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => undefined,
  },
}))

const {
  createServerGroup, joinServerGroup, leaveServerGroup, loadServerGroup, loadServerGroupMembers,
  loadServerGroups, serverGroup, serverGroups,
} = await import('./groups.server')

function groupRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'g-1', name: 'مطوري الويب', description: 'مساحة للأسئلة', owner_id: 'owner-1',
    owner_name: 'سارة', member_count: 3, joined: false, created_at: '2026-12-21T09:00:00.000Z',
    ...overrides,
  }
}

beforeEach(() => {
  state.rows = {}
  state.failures = {}
  state.calls = []
})

describe('groups on the server', () => {
  it('lists groups with their member count and whether this account joined', async () => {
    state.rows.vynk_groups = [groupRow(), groupRow({ id: 'g-2', joined: true, member_count: 1 })]

    const groups = await loadServerGroups()

    expect(groups[0]).toMatchObject({ id: 'g-1', name: 'مطوري الويب', memberCount: 3, joined: false, ownerName: 'سارة' })
    expect(serverGroups()).toHaveLength(2)
    expect(serverGroup('g-2')?.joined).toBe(true)
  })

  it('loads a single group opened from a link and keeps it in the list', async () => {
    state.rows.vynk_group = [groupRow({ id: 'g-9', name: 'مجموعة جديدة' })]

    const group = await loadServerGroup('g-9')

    expect(group?.name).toBe('مجموعة جديدة')
    expect(serverGroup('g-9')).toBeDefined()
  })

  it('returns null for a group that is gone', async () => {
    state.rows.vynk_group = []
    expect(await loadServerGroup('missing')).toBeNull()
  })

  it('reads the member list', async () => {
    state.rows.vynk_group_members = [
      { user_id: 'u-1', display_name: 'سارة', username: 'sara', avatar_url: null, role: 'owner', joined_at: '2026-12-21T09:00:00.000Z' },
      { user_id: 'u-2', display_name: 'كريم', username: null, avatar_url: 'https://files.example/k.jpg', role: 'member', joined_at: '2026-12-21T09:30:00.000Z' },
    ]

    const members = await loadServerGroupMembers('g-1')

    expect(members.map((member) => member.name)).toEqual(['سارة', 'كريم'])
    expect(members[1].avatar).toBe('https://files.example/k.jpg')
  })

  it('creates a group, then reloads it and the list', async () => {
    state.rows.vynk_group_create = 'g-new'
    state.rows.vynk_group = [groupRow({ id: 'g-new', name: 'مجموعة الفحص', joined: true, member_count: 1 })]
    state.rows.vynk_groups = [groupRow({ id: 'g-new', name: 'مجموعة الفحص', joined: true, member_count: 1 })]

    const group = await createServerGroup('  مجموعة الفحص  ', ' للتجربة ')

    expect(state.calls[0]).toEqual({
      name: 'vynk_group_create',
      args: { p_name: 'مجموعة الفحص', p_description: 'للتجربة' },
    })
    expect(group.name).toBe('مجموعة الفحص')
    expect(state.calls.map((call) => call.name)).toContain('vynk_groups')
  })

  it('refuses a name that is too short before it reaches the server', async () => {
    await expect(createServerGroup('ab', '')).rejects.toThrow(/قصير|short/)
    expect(state.calls).toHaveLength(0)
  })

  it('joins and leaves a group', async () => {
    state.rows.vynk_groups = [groupRow({ joined: true, member_count: 4 })]
    state.rows.vynk_group = [groupRow({ joined: true, member_count: 4 })]

    await joinServerGroup('g-1')
    await leaveServerGroup('g-1')

    expect(state.calls[0]).toEqual({ name: 'vynk_group_join', args: { p_group: 'g-1' } })
    expect(state.calls.map((call) => call.name)).toContain('vynk_group_leave')
  })

  it('says so plainly when a group action fails', async () => {
    state.failures.vynk_group_join = { message: 'boom' }
    await expect(joinServerGroup('g-1')).rejects.toThrow(/جرّب تاني|Try again/)
  })
})
