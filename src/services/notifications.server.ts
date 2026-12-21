import { supabase } from '@/lib/supabase'
import { pick } from '@/lib/lang'
import { announceSessionLost } from '@/lib/session'
import { announceChange } from '@/lib/storage'
import { SERVER_POST_PREFIX } from '@/lib/serverIds'
import type { AppNotification, NotificationType } from '@/types'

/**
 * A real account's notifications, written by the database itself: a reaction, a
 * comment, a friend request, an accepted request or a new message inserts a row
 * for the person it concerns, and this module reads them for the app.
 *
 * The browser demo keeps its own store in `notifications.service.ts`; this file
 * never touches it.
 */
export interface ServerNotificationRow {
  id: string
  kind: 'reaction' | 'comment' | 'friend_request' | 'friend_accepted' | 'message'
  actor_id: string | null
  actor_name: string
  actor_avatar: string | null
  post_id: string | null
  thread_id: string | null
  created_at: string
  seen: boolean
}

const NOTICE_EVENT = 'server-notifications'

let viewerId = ''
let cache: AppNotification[] = []

function client() {
  if (!supabase) throw new Error(pick('النسخة دي مش متوصلة بالسيرفر.', 'This build is not connected to the server.'))
  return supabase
}

function fail(error: { message?: string } | null): never {
  const message = (error?.message ?? '').trim()
  if (/row-level security|permission denied|JWT|not authenticated|session/i.test(message)) {
    announceSessionLost()
  }
  throw new Error(pick('مش قادر أجيب الإشعارات دلوقتي. جرّب تاني.', 'Could not load notifications right now. Try again.'))
}

const typeFor: Record<ServerNotificationRow['kind'], NotificationType> = {
  reaction: 'like',
  comment: 'comment',
  friend_request: 'friend',
  friend_accepted: 'friend',
  message: 'message',
}

const arabicText: Record<ServerNotificationRow['kind'], string> = {
  reaction: 'تفاعل مع منشورك',
  comment: 'علّق على منشورك',
  friend_request: 'أرسل لك طلب صداقة',
  friend_accepted: 'قبل طلب الصداقة الخاص بك 🎉',
  message: 'أرسل لك رسالة جديدة',
}

function hrefFor(row: ServerNotificationRow): string | undefined {
  if (row.post_id) return `/feed?post=${SERVER_POST_PREFIX}${row.post_id}`
  if (row.kind === 'message') return '/messages'
  if (row.kind === 'friend_request' || row.kind === 'friend_accepted') return '/friends'
  return undefined
}

export function toAppNotification(row: ServerNotificationRow, me: string): AppNotification {
  return {
    id: row.id,
    userId: me,
    type: typeFor[row.kind] ?? 'system',
    actorId: row.actor_id ?? undefined,
    text: arabicText[row.kind] ?? '',
    createdAt: row.created_at,
    read: row.seen,
    href: hrefFor(row),
    serverKind: row.kind,
    actorName: row.actor_name || undefined,
    actorAvatar: row.actor_avatar ?? undefined,
  }
}

/** Loads the newest notifications for the signed-in account. */
export async function loadServerNotifications(me: string, limit = 50): Promise<AppNotification[]> {
  viewerId = me
  const { data, error } = await client().rpc('vynk_notifications', { p_limit: limit })
  if (error) fail(error)
  cache = ((data ?? []) as ServerNotificationRow[]).map((row) => toAppNotification(row, me))
  announceChange(NOTICE_EVENT)
  return cache
}

/** The list from the last load, for screens that render synchronously. */
export function serverNotifications(): AppNotification[] {
  return cache
}

export function serverUnreadNotifications(): number {
  return cache.filter((item) => !item.read).length
}

export async function markServerNotificationRead(id: string): Promise<void> {
  const { error } = await client().rpc('vynk_notification_read', { p_id: id })
  if (error) fail(error)
  cache = cache.map((item) => (item.id === id ? { ...item, read: true } : item))
  announceChange(NOTICE_EVENT)
}

export async function markAllServerNotificationsRead(): Promise<void> {
  const { error } = await client().rpc('vynk_notifications_read_all')
  if (error) fail(error)
  cache = cache.map((item) => ({ ...item, read: true }))
  announceChange(NOTICE_EVENT)
}

export async function clearServerNotifications(): Promise<void> {
  const { error } = await client().rpc('vynk_notifications_clear')
  if (error) fail(error)
  cache = []
  announceChange(NOTICE_EVENT)
}

/**
 * A new notice arrives in an open tab, so the badge and the list move without a
 * refresh. Returns an unsubscribe function.
 */
export function subscribeServerNotifications(onChange: () => void): () => void {
  const db = supabase
  if (!db) return () => undefined
  const channel = db.channel('vynk-notifications')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_notifications' }, () => {
      if (!viewerId) return
      void loadServerNotifications(viewerId).then(onChange).catch(() => undefined)
    })
    .subscribe()
  return () => { void db.removeChannel(channel) }
}
