import { supabase } from '@/lib/supabase'
import type { ServerProfile } from '@/context/ServerAuthContext'

/**
 * The real-account data layer. Every call runs as the signed-in account and is
 * filtered by the Row Level Security policies in `server/supabase`. Nothing here
 * reads or writes the browser demo (`tawasol:*` storage keys).
 */
export interface ServerPost {
  id: string
  author_id: string
  author_name: string
  body: string
  audience: 'self' | 'friends'
  created_at: string
}

export interface ServerFriend {
  id: string
  peer_id: string
  peer_name: string
  state: 'pending' | 'accepted' | 'declined'
  incoming: boolean
}

export interface ServerThread {
  id: string
  peer_name: string
  last_at: string
}

export interface ServerMessage {
  id: string
  sender_id: string
  body: string
  created_at: string
}

export interface ServerNotice {
  id: string
  kind: 'message' | 'friend_request' | 'friend_accepted'
  actor_name: string
  thread_id: string | null
  created_at: string
  seen: boolean
}

export interface ServerListing {
  id: string
  owner_id: string
  title: string
  description: string
  price: number
  currency: 'EGP' | 'USD' | 'EUR'
  sold: boolean
  created_at: string
}

export interface ServerEvent {
  id: string
  owner_id: string
  title: string
  location: string
  starts_at: string
  created_at: string
}

export type Rsvp = 'going' | 'interested' | 'not_going'

/** Raised when the build has no Supabase configuration or a request fails. */
export class ServerError extends Error {
  constructor(public readonly reason: 'offline' | 'read' | 'write' | 'code' | 'duplicate') {
    super(reason)
  }
}

function client() {
  if (!supabase) throw new ServerError('offline')
  return supabase
}

export async function loadProfile(id: string): Promise<ServerProfile | null> {
  const { data, error } = await client().from('chat_profiles').select('display_name,bio,contact_code').eq('id', id).maybeSingle()
  if (error) throw new ServerError('read')
  return (data as ServerProfile | null) ?? null
}

export async function saveProfile(id: string, patch: { display_name: string; bio: string }): Promise<ServerProfile> {
  const { data, error } = await client()
    .from('chat_profiles')
    .update({ display_name: patch.display_name, bio: patch.bio })
    .eq('id', id)
    .select('display_name,bio,contact_code')
    .single()
  if (error || !data) throw new ServerError('write')
  return data as ServerProfile
}

export async function loadFeed(): Promise<ServerPost[]> {
  const { data, error } = await client().rpc('chat_feed')
  if (error) throw new ServerError('read')
  return (data ?? []) as ServerPost[]
}

export async function loadAuthorPosts(authorId: string): Promise<ServerPost[]> {
  const { data, error } = await client()
    .from('chat_posts')
    .select('id,author_id,body,audience,created_at')
    .eq('author_id', authorId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw new ServerError('read')
  const peer = await loadPeerProfile(authorId)
  return ((data ?? []) as Omit<ServerPost, 'author_name'>[]).map((post) => ({
    ...post,
    author_name: peer?.display_name ?? '',
  }))
}

export async function createPost(body: string, audience: 'self' | 'friends'): Promise<void> {
  const { error } = await client().from('chat_posts').insert({ body, audience })
  if (error) throw new ServerError('write')
}

export async function loadPeerProfile(id: string): Promise<Pick<ServerProfile, 'display_name' | 'bio'> | null> {
  const { data, error } = await client().rpc('chat_peer_profile', { person: id }).maybeSingle()
  if (error) throw new ServerError('read')
  return (data as Pick<ServerProfile, 'display_name' | 'bio'> | null) ?? null
}

export async function listFriends(): Promise<ServerFriend[]> {
  const { data, error } = await client().rpc('chat_friends_list')
  if (error) throw new ServerError('read')
  return (data ?? []) as ServerFriend[]
}

export async function requestFriend(code: string): Promise<void> {
  const { error } = await client().rpc('chat_friend_request', { code })
  if (!error) return
  if (error.code === '23505') throw new ServerError('duplicate')
  if (error.code === '22023' || error.code === '22P02') throw new ServerError('code')
  throw new ServerError('write')
}

export async function answerFriend(id: string, state: 'accepted' | 'declined'): Promise<void> {
  const { data, error } = await client().from('chat_friendships').update({ state }).eq('id', id).select('id')
  if (error || data?.length !== 1) throw new ServerError('write')
}

export async function openChatWithCode(code: string): Promise<string> {
  const { data, error } = await client().rpc('chat_open', { code })
  if (error || !data) throw new ServerError(error?.code === '22023' || error?.code === '22P02' ? 'code' : 'write')
  return data as string
}

export async function openChatWithFriend(person: string): Promise<string> {
  const { data, error } = await client().rpc('chat_open_friend', { person })
  if (error || !data) throw new ServerError(error?.code === '22023' ? 'code' : 'write')
  return data as string
}

export async function loadInbox(): Promise<ServerThread[]> {
  const { data, error } = await client().rpc('chat_inbox')
  if (error) throw new ServerError('read')
  return (data ?? []) as ServerThread[]
}

export async function loadMessages(threadId: string): Promise<ServerMessage[]> {
  const { data, error } = await client()
    .from('chat_messages')
    .select('id,sender_id,body,created_at')
    .eq('thread_id', threadId)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(100)
  if (error) throw new ServerError('read')
  return ((data ?? []) as ServerMessage[]).reverse()
}

export async function sendMessage(threadId: string, body: string): Promise<void> {
  const { error } = await client().from('chat_messages').insert({ thread_id: threadId, body })
  if (error) throw new ServerError('write')
}

export async function listNotices(): Promise<ServerNotice[]> {
  const { data, error } = await client()
    .from('chat_notifications')
    .select('id,kind,actor_name,thread_id,created_at,seen')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(50)
  if (error) throw new ServerError('read')
  return (data ?? []) as ServerNotice[]
}

export async function markNotice(id: string): Promise<void> {
  const { data, error } = await client().rpc('chat_mark_notice', { notice: id })
  if (error || data !== true) throw new ServerError('write')
}

export async function listListings(): Promise<ServerListing[]> {
  const { data, error } = await client()
    .from('chat_listings')
    .select('id,owner_id,title,description,price,currency,sold,created_at')
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw new ServerError('read')
  return (data ?? []) as ServerListing[]
}

export async function createListing(input: { title: string; description: string; price: number; currency: string }): Promise<void> {
  const { error } = await client().from('chat_listings').insert(input)
  if (error) throw new ServerError('write')
}

export async function markListingSold(id: string): Promise<void> {
  const { data, error } = await client().from('chat_listings').update({ sold: true }).eq('id', id).select('id')
  if (error || data?.length !== 1) throw new ServerError('write')
}

export async function listEvents(): Promise<ServerEvent[]> {
  const { data, error } = await client()
    .from('chat_events')
    .select('id,owner_id,title,location,starts_at,created_at')
    .gte('starts_at', new Date().toISOString())
    .order('starts_at')
    .limit(50)
  if (error) throw new ServerError('read')
  return (data ?? []) as ServerEvent[]
}

export async function createEvent(input: { title: string; location: string; starts_at: string }): Promise<void> {
  const { error } = await client().from('chat_events').insert(input)
  if (error) throw new ServerError('write')
}

export async function loadRsvps(): Promise<Record<string, Rsvp>> {
  const { data, error } = await client().from('chat_rsvps').select('event_id,choice').limit(100)
  if (error) throw new ServerError('read')
  return Object.fromEntries((data ?? []).map((row) => [row.event_id as string, row.choice as Rsvp]))
}

export async function answerRsvp(eventId: string, choice: Rsvp): Promise<void> {
  const { error } = await client().rpc('chat_rsvp', { event: eventId, response: choice })
  if (error) throw new ServerError('write')
}
