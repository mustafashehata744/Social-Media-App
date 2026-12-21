import { supabase } from '@/lib/supabase'
import { pick } from '@/lib/lang'
import { announceSessionLost } from '@/lib/session'
import { announceChange } from '@/lib/storage'
import { personToUser } from './friends.server'
import type { CommunityGroup, User } from '@/types'

/**
 * Groups between real Vynk accounts: the group, its members and the posts written
 * inside it. A group is public to signed-in people, but what is posted in it is
 * readable only by members, and only members may post — enforced by the policies
 * on `chat_groups`, `chat_group_members` and `chat_posts.group_id`.
 *
 * The browser demo keeps its own groups in `community.service.ts`.
 */
export interface ServerGroupRow {
  id: string
  name: string
  description: string
  owner_id: string
  owner_name: string
  member_count: number
  joined: boolean
  created_at: string
}

export interface ServerGroupMemberRow {
  user_id: string
  display_name: string
  username: string | null
  avatar_url: string | null
  role: 'owner' | 'member'
  joined_at: string
}

const GROUPS_EVENT = 'server-groups'

let cache: CommunityGroup[] = []

function client() {
  if (!supabase) throw new Error(pick('النسخة دي مش متوصلة بالسيرفر.', 'This build is not connected to the server.'))
  return supabase
}

function fail(error: { message?: string; code?: string } | null): never {
  const message = (error?.message ?? '').trim()
  if (/row-level security|permission denied|JWT|not authenticated|session/i.test(message)) {
    announceSessionLost()
  }
  if (error?.code === '22023') {
    throw new Error(pick('المجموعة مش موجودة.', 'That group was not found.'))
  }
  throw new Error(pick('مش قادر أكمّل العملية على المجموعة دلوقتي. جرّب تاني.', 'Could not complete that group action right now. Try again.'))
}

function toGroup(row: ServerGroupRow): CommunityGroup {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    ownerId: row.owner_id,
    ownerName: row.owner_name,
    memberIds: [],
    memberCount: row.member_count,
    joined: row.joined,
    createdAt: row.created_at,
  }
}

/** Loads every group with its member count and whether this account is in it. */
export async function loadServerGroups(): Promise<CommunityGroup[]> {
  const { data, error } = await client().rpc('vynk_groups')
  if (error) fail(error)
  cache = ((data ?? []) as ServerGroupRow[]).map(toGroup)
  announceChange(GROUPS_EVENT)
  return cache
}

export function serverGroups(): CommunityGroup[] {
  return cache
}

export function serverGroup(id: string): CommunityGroup | undefined {
  return cache.find((group) => group.id === id)
}

/** One group, even when the page was opened from a shared link. */
export async function loadServerGroup(id: string): Promise<CommunityGroup | null> {
  const { data, error } = await client().rpc('vynk_group', { p_id: id })
  if (error) fail(error)
  const row = ((data ?? []) as ServerGroupRow[])[0]
  if (!row) return null
  const group = toGroup(row)
  cache = cache.some((item) => item.id === id)
    ? cache.map((item) => (item.id === id ? group : item))
    : [group, ...cache]
  announceChange(GROUPS_EVENT)
  return group
}

export async function loadServerGroupMembers(id: string): Promise<User[]> {
  const { data, error } = await client().rpc('vynk_group_members', { p_group: id })
  if (error) fail(error)
  return ((data ?? []) as ServerGroupMemberRow[]).map((row) => personToUser({
    id: row.user_id, name: row.display_name, avatar: row.avatar_url, since: row.joined_at,
  }))
}

export async function createServerGroup(name: string, description: string): Promise<CommunityGroup> {
  const trimmed = name.trim()
  if (trimmed.length < 3) throw new Error(pick('اسم المجموعة قصير أوي', 'That group name is too short'))
  const { data, error } = await client().rpc('vynk_group_create', {
    p_name: trimmed,
    p_description: description.trim(),
  })
  if (error) fail(error)
  const id = data as string
  const group = await loadServerGroup(id)
  await loadServerGroups()
  if (!group) throw new Error(pick('اتعملت المجموعة بس مش قادر أقراها.', 'The group was created but could not be read back.'))
  return group
}

export async function joinServerGroup(id: string): Promise<void> {
  const { error } = await client().rpc('vynk_group_join', { p_group: id })
  if (error) fail(error)
  await Promise.all([loadServerGroups(), loadServerGroup(id)])
}

export async function leaveServerGroup(id: string): Promise<void> {
  const { error } = await client().rpc('vynk_group_leave', { p_group: id })
  if (error) fail(error)
  await Promise.all([loadServerGroups(), loadServerGroup(id)])
}
