import { pick } from '@/lib/lang'
import { read, uid, write } from '@/lib/storage'
import { getCachedApiUser } from '@/lib/api'
import { serverConfigured } from '@/lib/supabase'
import { KEYS } from './db'
import { getUser } from './users.service'
import * as groupsServer from './groups.server'
import type { CommunityGroup, CommunityPageItem, ID, User } from '@/types'

const GROUPS_KEY = 'community-groups'
const PAGES_KEY = 'community-pages'

const seedGroups: CommunityGroup[] = [
  {
    id: 'g1',
    name: 'مطوري الويب العرب',
    description: 'مساحة لتبادل الشغل، الأسئلة، والأدوات اللي بنستخدمها كل يوم في الويب.',
    ownerId: 'u10',
    memberIds: ['u10', 'u1', 'u2', 'u7'],
    createdAt: '2026-09-02T10:00:00.000Z',
  },
]

const seedPages: CommunityPageItem[] = [
  {
    id: 'pg1',
    name: 'Vynk',
    description: 'الحساب الرسمي لموقع Vynk. التحديثات، المميزات الجديدة، وكل اللي بنشتغل عليه.',
    category: 'موقع',
    ownerId: 'u1',
    followerIds: ['u1', 'u2', 'u3', 'u7', 'u10'],
    createdAt: '2026-08-14T09:00:00.000Z',
  },
]

function ensure(): void {
  if (read<CommunityGroup[] | null>(GROUPS_KEY, null) === null) write(GROUPS_KEY, seedGroups)
  if (read<CommunityPageItem[] | null>(PAGES_KEY, null) === null) write(PAGES_KEY, seedPages)
}

/** True when the signed-in person is a real Vynk account rather than the browser demo. */
function realAccount(): boolean {
  return serverConfigured && !!getCachedApiUser() && read<{ userId: string } | null>(KEYS.session, null) === null
}

/** The groups loaded for this tab: the server's for a real account, the store otherwise. */
export function listGroups(): CommunityGroup[] {
  if (realAccount()) return groupsServer.serverGroups()
  ensure()
  return read<CommunityGroup[]>(GROUPS_KEY, [])
}

export function getGroup(id: string): CommunityGroup | undefined {
  if (realAccount()) return groupsServer.serverGroup(id)
  return listGroups().find((group) => group.id === id)
}

/** Loads the groups, from the server for a real account. */
export async function loadGroups(): Promise<CommunityGroup[]> {
  if (realAccount()) return groupsServer.loadServerGroups()
  return listGroups()
}

/** One group, even when the page was opened from a shared link. */
export async function loadGroup(id: string): Promise<CommunityGroup | undefined> {
  if (realAccount()) return (await groupsServer.loadServerGroup(id)) ?? undefined
  return getGroup(id)
}

export async function createGroup(ownerId: ID, name: string, description: string): Promise<CommunityGroup> {
  if (realAccount()) return groupsServer.createServerGroup(name, description)
  ensure()
  const trimmed = name.trim()
  if (trimmed.length < 3) throw new Error(pick('اسم المجموعة قصير أوي', 'That group name is too short'))
  const group: CommunityGroup = {
    id: uid('g'),
    name: trimmed,
    description: description.trim(),
    ownerId,
    memberIds: [ownerId],
    createdAt: new Date().toISOString(),
  }
  write(GROUPS_KEY, [group, ...listGroups()])
  return group
}

export async function setGroupMembership(groupId: string, userId: ID, joined: boolean): Promise<CommunityGroup> {
  if (realAccount()) {
    if (joined) await groupsServer.joinServerGroup(groupId)
    else await groupsServer.leaveServerGroup(groupId)
    const group = groupsServer.serverGroup(groupId)
    if (!group) throw new Error(pick('المجموعة غير موجودة', 'Group not found'))
    return group
  }
  ensure()
  const groups = listGroups()
  const group = groups.find((item) => item.id === groupId)
  if (!group) throw new Error(pick('المجموعة غير موجودة', 'Group not found'))
  const has = group.memberIds.includes(userId)
  if (joined && !has) group.memberIds = [...group.memberIds, userId]
  if (!joined && has) group.memberIds = group.memberIds.filter((id) => id !== userId)
  write(GROUPS_KEY, groups)
  return group
}

/** The people in a group, for the member list. */
export async function groupMembers(groupId: string): Promise<User[]> {
  if (realAccount()) return groupsServer.loadServerGroupMembers(groupId)
  const group = getGroup(groupId)
  return (group?.memberIds ?? []).map((id) => getUser(id)).filter((user): user is User => !!user)
}

export function listPages(): CommunityPageItem[] {
  ensure()
  return read<CommunityPageItem[]>(PAGES_KEY, [])
}

export function getPage(id: string): CommunityPageItem | undefined {
  return listPages().find((page) => page.id === id)
}

export function createPage(ownerId: ID, name: string, description: string, category: string): CommunityPageItem {
  ensure()
  const trimmed = name.trim()
  if (trimmed.length < 2) throw new Error(pick('اسم الصفحة قصير أوي', 'That page name is too short'))
  const page: CommunityPageItem = {
    id: uid('pg'),
    name: trimmed,
    description: description.trim(),
    category: category.trim() || 'عام',
    ownerId,
    followerIds: [ownerId],
    createdAt: new Date().toISOString(),
  }
  write(PAGES_KEY, [page, ...listPages()])
  return page
}

export function setPageFollow(pageId: string, userId: ID, following: boolean): CommunityPageItem {
  ensure()
  const pages = listPages()
  const page = pages.find((item) => item.id === pageId)
  if (!page) throw new Error(pick('الصفحة غير موجودة', 'Page not found'))
  const has = page.followerIds.includes(userId)
  if (following && !has) page.followerIds = [...page.followerIds, userId]
  if (!following && has) page.followerIds = page.followerIds.filter((id) => id !== userId)
  write(PAGES_KEY, pages)
  return page
}
