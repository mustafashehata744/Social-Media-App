import { supabase } from '@/lib/supabase'
import { announceSessionLost } from '@/lib/session'
import { pick } from '@/lib/lang'
import type { ReactionKind } from '@/types'

/**
 * The real-account data layer: posts, comments, reactions and profiles that live
 * on Vynk's own Supabase project, shared between devices and between people.
 *
 * Everything here runs as the signed-in account, so the row-level security
 * policies in `server/supabase` decide what each person may read or write.
 * Nothing in this file touches the browser demo's `vynk:*` keys.
 */

export interface ServerPostRow {
  id: string
  author_id: string
  author_name: string
  author_username: string | null
  author_avatar: string | null
  body: string
  image_urls: string[] | null
  audience: 'public' | 'friends' | 'self'
  created_at: string
  updated_at: string | null
  reaction_count: number
  reaction_counts: Record<string, number> | null
  comment_count: number
  my_reaction: string | null
}

export interface ServerCommentRow {
  id: string
  post_id: string
  author_id: string
  author_name: string
  author_username: string | null
  author_avatar: string | null
  body: string
  parent_id: string | null
  created_at: string
}

export interface ServerProfileRow {
  id: string
  display_name: string
  username: string | null
  bio: string
  avatar_url: string | null
  location: string
  work: string
  created_at: string
}

export type ServerErrorKind = 'offline' | 'auth' | 'read' | 'write'

export type ServerHealth = 'ok' | 'asleep' | 'unreachable'

export class ServerError extends Error {
  constructor(public readonly kind: ServerErrorKind, message?: string) {
    super(message ?? kind)
    this.name = 'ServerError'
  }
}

function client() {
  if (!supabase) throw new ServerError('offline')
  return supabase
}

function fail(kind: ServerErrorKind, error: { message?: string } | null): never {
  const message = (error?.message ?? '').trim()
  if (kind === 'write' || kind === 'read') {
    if (/row-level security|permission denied|JWT|not authenticated|session/i.test(message)) {
      // The account is gone or expired mid-use: sign out instead of showing a
      // raw server message, so the visitor lands on the login page.
      announceSessionLost()
      throw new ServerError('auth', message)
    }
  }
  throw new ServerError(kind, message)
}

/**
 * One cheap round trip to the database. A free Supabase project pauses after a
 * week without use; while it sleeps every call fails, and the app says so
 * plainly instead of showing a broken page.
 */
export async function checkServerHealth(): Promise<ServerHealth> {
  if (!supabase) return 'unreachable'
  try {
    const { error } = await supabase.from('chat_profiles').select('id').limit(1)
    if (!error) return 'ok'
    if (/pause|not found|503|540|unavailable|timeout|refused/i.test(error.message)) return 'asleep'
    return 'ok'
  } catch {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'unreachable'
    return 'asleep'
  }
}

export async function serverFeed(limit = 20, before: string | null = null): Promise<ServerPostRow[]> {
  const { data, error } = await client().rpc('vynk_feed', { p_limit: limit, p_before: before })
  if (error) fail('read', error)
  return (data ?? []) as ServerPostRow[]
}

export async function serverByAuthor(authorId: string, limit = 30): Promise<ServerPostRow[]> {
  const { data, error } = await client().rpc('vynk_by_author', { p_author: authorId, p_limit: limit })
  if (error) fail('read', error)
  return (data ?? []) as ServerPostRow[]
}

/** One page of a group's posts, readable by its members. */
export async function serverGroupFeed(groupId: string, limit = 20, before: string | null = null): Promise<ServerPostRow[]> {
  const { data, error } = await client().rpc('vynk_group_posts', {
    p_group: groupId, p_limit: limit, p_before: before,
  })
  if (error) fail('read', error)
  return (data ?? []) as ServerPostRow[]
}

export async function serverOnePost(postId: string): Promise<ServerPostRow | null> {
  const { data, error } = await client().rpc('vynk_post', { p_id: postId })
  if (error) fail('read', error)
  const rows = (data ?? []) as ServerPostRow[]
  return rows[0] ?? null
}

export async function serverComments(postId: string): Promise<ServerCommentRow[]> {
  const { data, error } = await client().rpc('vynk_comments', { p_post: postId })
  if (error) fail('read', error)
  return (data ?? []) as ServerCommentRow[]
}

export async function serverPeople(ids?: string[]): Promise<ServerProfileRow[]> {
  const { data, error } = await client().rpc('vynk_people', { p_ids: ids ?? null })
  if (error) fail('read', error)
  return (data ?? []) as ServerProfileRow[]
}

export async function serverProfile(id: string): Promise<ServerProfileRow | null> {
  const rows = await serverPeople([id])
  return rows[0] ?? null
}

export async function serverCreatePost(input: {
  body: string
  imageUrls?: string[]
  audience?: 'public' | 'friends' | 'self'
  groupId?: string
}): Promise<string> {
  const { data, error } = await client()
    .from('chat_posts')
    .insert({
      body: input.body.trim(),
      image_urls: input.imageUrls?.length ? input.imageUrls : null,
      audience: input.audience ?? 'public',
      group_id: input.groupId ?? null,
    })
    .select('id')
  if (error) fail('write', error)
  const id = (data as Array<{ id: string }> | null)?.[0]?.id
  if (!id) throw new ServerError('write')
  return id
}

export async function serverUpdatePost(postId: string, patch: { body: string; imageUrls?: string[] }): Promise<void> {
  const { error } = await client()
    .from('chat_posts')
    .update({
      body: patch.body.trim(),
      image_urls: patch.imageUrls?.length ? patch.imageUrls : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', postId)
  if (error) fail('write', error)
}

export async function serverDeletePost(postId: string): Promise<void> {
  const { error } = await client().from('chat_posts').delete().eq('id', postId)
  if (error) fail('write', error)
}

/** Sets or clears this account's reaction on a post. */
export async function serverReact(postId: string, kind: ReactionKind | null): Promise<void> {
  const db = client()
  if (!kind) {
    const { error } = await db.from('chat_post_reactions').delete().eq('post_id', postId)
    if (error) fail('write', error)
    return
  }
  const { error } = await db
    .from('chat_post_reactions')
    .upsert({ post_id: postId, kind }, { onConflict: 'post_id,user_id' })
  if (error) fail('write', error)
}

export async function serverAddComment(postId: string, body: string, parentId?: string): Promise<void> {
  const { error } = await client()
    .from('chat_post_comments')
    .insert({ post_id: postId, body: body.trim(), parent_id: parentId ?? null })
  if (error) fail('write', error)
}

export async function serverDeleteComment(commentId: string): Promise<void> {
  const { error } = await client().from('chat_post_comments').delete().eq('id', commentId)
  if (error) fail('write', error)
}

export async function serverUpdateProfile(patch: {
  displayName?: string
  bio?: string
  avatarUrl?: string
  location?: string
  work?: string
}): Promise<void> {
  const row: Record<string, unknown> = {}
  if (patch.displayName !== undefined) row.display_name = patch.displayName
  if (patch.bio !== undefined) row.bio = patch.bio
  if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl
  if (patch.location !== undefined) row.location = patch.location
  if (patch.work !== undefined) row.work = patch.work
  if (!Object.keys(row).length) return
  const { error } = await client().from('chat_profiles').update(row).eq('id', (await currentUserId()) ?? '')
  if (error) fail('write', error)
}

async function currentUserId(): Promise<string | null> {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id ?? null
}

/** Uploads a photo to the public `vynk` bucket and returns its public URL. */
export async function serverUploadImage(blob: Blob, folder: 'posts' | 'avatars'): Promise<string> {
  const db = client()
  const uid = await currentUserId()
  if (!uid) throw new ServerError('auth')
  const extension = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : blob.type === 'image/gif' ? 'gif' : 'jpg'
  const path = `${uid}/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`
  const { error } = await db.storage.from('vynk').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false })
  if (error) fail('write', error)
  const { data } = db.storage.from('vynk').getPublicUrl(path)
  if (!data?.publicUrl) throw new ServerError('write')
  return data.publicUrl
}

/** Turns a stored data URL into an uploaded photo; leaves real URLs untouched. */
export async function ensureHostedImage(source: string, folder: 'posts' | 'avatars'): Promise<string> {
  if (!source.startsWith('data:')) return source
  const response = await fetch(source)
  const blob = await response.blob()
  return serverUploadImage(blob, folder)
}

export const serverMessages = {
  offline: () => pick(
    'النسخة دي مش متوصلة بالسيرفر. جرّب تحدّث الصفحة.',
    'This build is not connected to the server. Try reloading the page.',
  ),
  read: () => pick('مش قادر أجيب البيانات من السيرفر دلوقتي. جرّب تاني.', 'Could not load this from the server. Try again.'),
  write: () => pick('مش قادر أحفظ على السيرفر دلوقتي. جرّب تاني.', 'Could not save to the server. Try again.'),
  auth: () => pick('محتاج تسجّل دخول تاني عشان تعمل ده.', 'Please sign in again to do that.'),
}
