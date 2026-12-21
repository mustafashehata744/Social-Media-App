import { supabase } from '@/lib/supabase'
import { pick } from '@/lib/lang'
import { announceSessionLost } from '@/lib/session'
import { announceChange } from '@/lib/storage'
import type { FriendRequest, User } from '@/types'

/**
 * Friends between real Vynk accounts. The rows live in `chat_friendships` under
 * row-level security, so only the two people in a friendship can read it, and the
 * "friends only" audience on a post is enforced by the database from the same rows.
 *
 * Screens read the lists synchronously, the way the browser demo does, so this
 * module keeps the last loaded lists in memory; `refreshServerFriends()` is what
 * fills them, and every action refreshes them again before it returns.
 */
export interface ServerFriendRow {
  id: string
  peer_id: string
  peer_name: string
  peer_username: string | null
  peer_avatar: string | null
  since: string
}

export interface ServerFriendRequestRow {
  id: string
  peer_id: string
  peer_name: string
  peer_avatar: string | null
  incoming: boolean
  created_at: string
}

export interface ServerPersonRow {
  id: string
  display_name: string
  username: string | null
  avatar_url: string | null
  relation: 'none' | 'friends' | 'outgoing' | 'incoming'
}

const FRIENDS_EVENT = 'server-friends'

let viewerId = ''
let friends: User[] = []
let incoming: FriendRequest[] = []
let outgoing: FriendRequest[] = []
let friendIds: string[] = []
let people: ServerPersonRow[] = []
const peers = new Map<string, User>()
let loaded = false

function client() {
  if (!supabase) throw new Error(pick('النسخة دي مش متوصلة بالسيرفر.', 'This build is not connected to the server.'))
  return supabase
}

function fail(error: { message?: string; code?: string } | null): never {
  const message = (error?.message ?? '').trim()
  if (/row-level security|permission denied|JWT|not authenticated|session/i.test(message)) {
    announceSessionLost()
  }
  if (error?.code === '23505') {
    throw new Error(pick('فيه طلب صداقة أو صداقة بالفعل.', 'There is already a request or a friendship.'))
  }
  if (error?.code === '22023') {
    throw new Error(pick('مش قادر ألاقي الحساب ده.', 'Could not find that account.'))
  }
  throw new Error(pick('مش قادر أكمّل العملية دلوقتي. جرّب تاني.', 'Could not complete that right now. Try again.'))
}

/** One row of a real account, in the shape the app's screens already use. */
export function personToUser(row: {
  id: string
  display_name?: string | null
  name?: string | null
  username?: string | null
  avatar_url?: string | null
  avatar?: string | null
  since?: string
  created_at?: string
}): User {
  return {
    id: row.id,
    name: row.display_name ?? row.name ?? pick('عضو في Vynk', 'Vynk member'),
    email: '',
    avatar: row.avatar_url ?? row.avatar ?? '',
    bio: '',
    location: '',
    work: '',
    cover: 'from-sky-400 via-indigo-500 to-violet-600',
    joinedAt: row.since ?? row.created_at ?? new Date().toISOString(),
  }
}

function toRequest(row: ServerFriendRequestRow, me: string): FriendRequest {
  return {
    id: row.id,
    fromId: row.incoming ? row.peer_id : me,
    toId: row.incoming ? me : row.peer_id,
    status: 'pending',
    createdAt: row.created_at,
  }
}

/** Loads the account's friends and pending requests from the server. */
export async function refreshServerFriends(me: string): Promise<void> {
  viewerId = me
  const db = client()
  const [friendRows, requestRows] = await Promise.all([
    db.rpc('vynk_friends'),
    db.rpc('vynk_friend_requests'),
  ])
  if (friendRows.error) fail(friendRows.error)
  if (requestRows.error) fail(requestRows.error)
  const friendList = (friendRows.data ?? []) as ServerFriendRow[]
  const requestList = (requestRows.data ?? []) as ServerFriendRequestRow[]
  friends = friendList.map((row) => personToUser({
    id: row.peer_id, name: row.peer_name, avatar: row.peer_avatar, since: row.since,
  }))
  requestList.forEach((row) => {
    peers.set(row.peer_id, personToUser({ id: row.peer_id, name: row.peer_name, avatar: row.peer_avatar }))
  })
  friends.forEach((friend) => peers.set(friend.id, friend))
  friendIds = friendList.map((row) => row.peer_id)
  incoming = requestList.filter((row) => row.incoming).map((row) => toRequest(row, me))
  outgoing = requestList.filter((row) => !row.incoming).map((row) => toRequest(row, me))
  loaded = true
  announceChange(FRIENDS_EVENT)
}

export function serverFriendsLoaded(): boolean {
  return loaded
}

export function serverFriends(): User[] {
  return friends
}

export function serverIncomingRequests(): FriendRequest[] {
  return incoming
}

export function serverOutgoingRequests(): FriendRequest[] {
  return outgoing
}

export function serverFriendIds(): string[] {
  return friendIds
}

/** A person this tab has already loaded, so avatars and names show without a fetch. */
export function serverPerson(personId: string): User | undefined {
  return peers.get(personId) ?? people.map((row) => personToUser({
    id: row.id, name: row.display_name, avatar: row.avatar_url,
  })).find((user) => user.id === personId)
}

export function serverFriendName(personId: string): string | undefined {
  return friends.find((friend) => friend.id === personId)?.name
}

/**
 * Searches every real account by name or @username, minus the viewer. The result
 * also carries the current relation so the page can show the right button.
 */
export async function searchServerPeople(query: string): Promise<ServerPersonRow[]> {
  const { data, error } = await client().rpc('vynk_people_search', { p_query: query.trim() })
  if (error) fail(error)
  people = (data ?? []) as ServerPersonRow[]
  people.forEach((row) => {
    if (!peers.has(row.id)) peers.set(row.id, personToUser({ id: row.id, name: row.display_name, avatar: row.avatar_url }))
  })
  announceChange(FRIENDS_EVENT)
  return people
}

/** The people from the last search, for the synchronous suggestion list. */
export function serverPeople(): ServerPersonRow[] {
  return people
}

export async function sendServerFriendRequest(personId: string): Promise<void> {
  const { error } = await client().rpc('vynk_friend_request_to', { p_person: personId })
  if (error) fail(error)
  if (viewerId) await refreshServerFriends(viewerId)
}

export async function answerServerFriendRequest(id: string, accept: boolean): Promise<void> {
  const { error } = await client().rpc('vynk_friend_answer', {
    p_id: id,
    p_state: accept ? 'accepted' : 'declined',
  })
  if (error) fail(error)
  if (viewerId) await refreshServerFriends(viewerId)
}

export async function removeServerFriend(personId: string): Promise<void> {
  const { error } = await client().rpc('vynk_friend_remove', { p_person: personId })
  if (error) fail(error)
  if (viewerId) await refreshServerFriends(viewerId)
}

/**
 * A request the other side sends, or an answer, reaches an open tab without a
 * refresh. Returns an unsubscribe function.
 */
export function subscribeServerFriends(onChange: () => void): () => void {
  const db = supabase
  if (!db) return () => undefined
  const channel = db.channel('vynk-friends')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_friendships' }, () => {
      if (!viewerId) return
      void refreshServerFriends(viewerId).then(onChange).catch(() => undefined)
    })
    .subscribe()
  return () => { void db.removeChannel(channel) }
}
