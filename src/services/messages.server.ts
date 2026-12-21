import { supabase } from '@/lib/supabase'
import { announceSessionLost } from '@/lib/session'
import { pick } from '@/lib/lang'
import { openChatWithFriend } from './server'
import type { Conversation, Message, MessageAttachment } from '@/types'

/**
 * Real-account conversations, on Vynk's own server. Threads and messages live in
 * `chat_threads` / `chat_messages` under row-level security, so only the two
 * people in a conversation can read or write it. The browser demo keeps its own
 * store; this module never touches it.
 */
export interface ServerThreadRow {
  id: string
  peer_id: string
  peer_name: string
  peer_avatar: string | null
  last_body: string | null
  last_at: string
  unread_count: number
}

interface ServerMessageRow {
  id: string
  thread_id: string
  sender_id: string
  body: string
  created_at: string
  reply_to_id: string | null
  attachment_url: string | null
  attachment_name: string | null
  attachment_type: string | null
  attachment_size: number | null
  read_at: string | null
}

/** The conversations loaded in this tab, so the page can render synchronously. */
const threads = new Map<string, Conversation>()
let viewerId = ''

function client() {
  if (!supabase) throw new Error(pick('النسخة دي مش متوصلة بالسيرفر.', 'This build is not connected to the server.'))
  return supabase
}

function fail(error: { message?: string } | null): never {
  const message = (error?.message ?? '').trim()
  if (/row-level security|permission denied|JWT|not authenticated|session/i.test(message)) {
    announceSessionLost()
  }
  throw new Error(pick('مش قادر أكمّل المحادثة دلوقتي. جرّب تاني.', 'Could not continue the conversation right now. Try again.'))
}

function toMessage(row: ServerMessageRow): Message {
  const attachment: MessageAttachment | undefined = row.attachment_url
    ? {
      kind: row.attachment_type?.startsWith('image/') ? 'image' : 'file',
      name: row.attachment_name ?? 'file',
      mime: row.attachment_type ?? 'application/octet-stream',
      size: row.attachment_size ?? 0,
      dataUrl: row.attachment_url,
    }
    : undefined
  return {
    id: row.id,
    senderId: row.sender_id,
    text: row.body,
    createdAt: row.created_at,
    read: !!row.read_at,
    readAt: row.read_at ?? undefined,
    replyToId: row.reply_to_id ?? undefined,
    attachment,
  }
}

/** The conversation list for the signed-in account. */
export async function listServerConversations(me: string): Promise<Conversation[]> {
  viewerId = me
  const { data, error } = await client().rpc('vynk_threads')
  if (error) fail(error)
  const rows = (data ?? []) as ServerThreadRow[]
  return rows.map((row) => {
    const known = threads.get(row.id)
    const lastText = row.last_body ?? known?.lastMessage?.text ?? ''
    const conversation: Conversation = {
      id: row.id,
      participantIds: [me, row.peer_id],
      messages: known?.messages ?? [],
      updatedAt: row.last_at,
      lastMessage: lastText
        ? { id: `${row.id}-last`, senderId: '', text: lastText, createdAt: row.last_at, read: true }
        : undefined,
      unreadCount: row.unread_count,
    }
    threads.set(row.id, conversation)
    return conversation
  })
}

export function getServerConversation(id: string): Conversation | undefined {
  return threads.get(id)
}

/** Loads one conversation's messages. */
export async function loadServerConversation(id: string): Promise<Conversation | undefined> {
  const { data, error } = await client().rpc('vynk_thread_messages', { p_thread: id })
  if (error) fail(error)
  const messages = ((data ?? []) as ServerMessageRow[]).slice().reverse().map(toMessage)
  const known = threads.get(id)
  const conversation: Conversation = known
    ? { ...known, messages }
    : { id, participantIds: [viewerId, ''], messages, updatedAt: messages.at(-1)?.createdAt ?? new Date().toISOString() }
  threads.set(id, conversation)
  return conversation
}

/** Uploads a chat attachment to the files bucket (path-scoped to its sender). */
export async function uploadChatAttachment(file: File, me: string): Promise<MessageAttachment> {
  const db = client()
  const safeName = file.name.replace(/[^\w.\-]+/g, '_').slice(-60) || 'file'
  const path = `${me}/chat/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`
  const { error } = await db.storage.from('vynk-files').upload(path, file, {
    contentType: file.type || 'application/octet-stream',
    upsert: false,
  })
  if (error) fail(error)
  const { data } = db.storage.from('vynk-files').getPublicUrl(path)
  if (!data?.publicUrl) throw new Error(pick('مش قادر أرفع الملف دلوقتي.', 'Could not upload the file right now.'))
  return {
    kind: file.type.startsWith('image/') ? 'image' : 'file',
    name: file.name,
    mime: file.type || 'application/octet-stream',
    size: file.size,
    dataUrl: data.publicUrl,
  }
}

/** Sends a message in a conversation. */
export async function sendServerMessage(
  threadId: string,
  me: string,
  text: string,
  options?: { attachment?: MessageAttachment; replyToId?: string },
): Promise<Message> {
  const attachment = options?.attachment
  const { data, error } = await client()
    .from('chat_messages')
    .insert({
      thread_id: threadId,
      body: text.trim() || attachment?.name || '📎',
      reply_to_id: options?.replyToId ?? null,
      attachment_url: attachment?.dataUrl ?? null,
      attachment_name: attachment?.name ?? null,
      attachment_type: attachment?.mime ?? null,
      attachment_size: attachment?.size ?? null,
    })
    .select('id,thread_id,sender_id,body,created_at,reply_to_id,attachment_url,attachment_name,attachment_type,attachment_size,read_at')
  if (error) fail(error)
  const row = (data as ServerMessageRow[] | null)?.[0]
  if (!row) throw new Error(pick('الرسالة ماوصلتش. جرّب تاني.', 'The message did not go through. Try again.'))
  const message = toMessage(row)
  const conversation = threads.get(threadId)
  if (conversation) {
    conversation.messages = [...conversation.messages, message]
    conversation.updatedAt = message.createdAt
    conversation.lastMessage = message
  }
  return message
}

/** Marks the other person's messages in a conversation as read. */
export async function markServerConversationRead(threadId: string): Promise<void> {
  const { error } = await client().rpc('vynk_thread_read', { p_thread: threadId })
  if (error) fail(error)
  const conversation = threads.get(threadId)
  if (conversation) {
    conversation.messages = conversation.messages.map((message) => ({ ...message, read: true }))
    conversation.unreadCount = 0
  }
}

/** Opens (or creates) the conversation with an accepted friend. */
export async function openServerConversation(peerId: string, me: string): Promise<string> {
  const id = await openChatWithFriend(peerId)
  if (!threads.has(id)) {
    threads.set(id, { id, participantIds: [me, peerId], messages: [], updatedAt: new Date().toISOString() })
  }
  return id
}

/**
 * Live updates: a message the other person sends appears without a refresh.
 * Returns an unsubscribe function.
 */
export function subscribeServerMessages(onChange: () => void): () => void {
  const db = supabase
  if (!db) return () => undefined
  const channel = db.channel('vynk-chat')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, (payload) => {
      const row = payload.new as ServerMessageRow
      const conversation = threads.get(row.thread_id)
      if (!conversation) return
      if (conversation.messages.some((message) => message.id === row.id)) return
      const message = toMessage(row)
      conversation.messages = [...conversation.messages, message]
      conversation.updatedAt = message.createdAt
      conversation.lastMessage = message
      onChange()
    })
    .subscribe()
  return () => { void db.removeChannel(channel) }
}
