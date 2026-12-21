import { pick } from '@/lib/lang'
import { delay, read, uid, write, writeSilently } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { pushNotification } from './notifications.service'
import { canMessage } from './users.service'
import { isServerMode } from './auth.service'
import * as server from './messages.server'
import type { Conversation, ID, Message, MessageAttachment } from '@/types'

/**
 * Conversations. A real account's chats live on Vynk's own server
 * (`messages.server.ts`); the browser demo keeps its own store here. The page
 * talks to this file either way.
 */
const TYPING_EVENT = 'vynk:typing'
const typing = new Map<ID, Set<ID>>()

/** Unread total for the badges, from the last server list this tab loaded. */
let serverUnread = 0

function conversations(): Conversation[] {
  return read<Conversation[]>(KEYS.conversations, [])
}

export async function listConversations(userId: string): Promise<Conversation[]> {
  ensureDB()
  if (isServerMode()) {
    const list = await server.listServerConversations(userId)
    serverUnread = list.reduce((total, conversation) => total + (conversation.unreadCount ?? 0), 0)
    return list
  }
  await delay(160)
  return conversations()
    .filter((conversation) => conversation.participantIds.includes(userId))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function getConversation(id: string): Conversation | undefined {
  if (isServerMode()) return server.getServerConversation(id)
  return conversations().find((item) => item.id === id)
}

/** Loads a conversation's messages (server accounts only need this). */
export async function loadConversation(id: string): Promise<Conversation | undefined> {
  if (!isServerMode()) return getConversation(id)
  return server.loadServerConversation(id)
}

/** True when a chat is already there to open, without creating one. */
export async function getOrCreateConversation(a: string, b: string): Promise<Conversation> {
  ensureDB()
  if (isServerMode()) {
    const id = await server.openServerConversation(b, a)
    return server.getServerConversation(id)
      ?? { id, participantIds: [a, b], messages: [], updatedAt: new Date().toISOString() }
  }
  if (!canMessage(a, b)) {
    throw new Error(pick('لا يمكنك مراسلة هذا المستخدم', 'You cannot message this user'))
  }
  const all = conversations()
  const existing = all.find((c) => c.participantIds.includes(a) && c.participantIds.includes(b))
  if (existing) return existing
  const conversation: Conversation = {
    id: uid('conv'), participantIds: [a, b], messages: [], updatedAt: new Date().toISOString(),
  }
  write(KEYS.conversations, [conversation, ...all])
  return conversation
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  text: string,
  options?: { attachment?: MessageAttachment; replyToId?: string },
): Promise<Message> {
  ensureDB()
  if (isServerMode()) {
    let attachment = options?.attachment
    if (attachment?.dataUrl.startsWith('data:')) {
      // Picked in this browser: upload it before the message can point at it.
      const blob = await (await fetch(attachment.dataUrl)).blob()
      attachment = await server.uploadChatAttachment(
        new File([blob], attachment.name, { type: attachment.mime }),
        senderId,
      )
    }
    return server.sendServerMessage(conversationId, senderId, text, { attachment, replyToId: options?.replyToId })
  }
  await delay(220)
  const all = conversations()
  const conversation = all.find((item) => item.id === conversationId)
  if (!conversation) throw new Error(pick('المحادثة غير موجودة', 'Conversation not found'))
  const recipientId = conversation.participantIds.find((id) => id !== senderId)
  if (recipientId && !canMessage(senderId, recipientId)) {
    throw new Error(pick('لا يمكنك مراسلة هذا المستخدم', 'You cannot message this user'))
  }
  if (!text.trim() && !options?.attachment) throw new Error(pick('الرسالة فاضية', 'The message is empty'))
  const message: Message = {
    id: uid('m'), senderId, text: text.trim(), createdAt: new Date().toISOString(), read: false,
    replyToId: options?.replyToId,
    attachment: options?.attachment,
  }
  conversation.messages.push(message)
  conversation.updatedAt = message.createdAt
  write(KEYS.conversations, all)

  if (recipientId) {
    pushNotification({ userId: recipientId, type: 'message', actorId: senderId, text: 'أرسل لك رسالة جديدة', href: '/messages' })
    scheduleDemoReceipt(conversationId, message.id)
  }
  return message
}

/** Simulated demo delivery/read receipts. A real account gets these from the server. */
function scheduleDemoReceipt(conversationId: string, messageId: string): void {
  window.setTimeout(() => {
    const all = conversations()
    const conversation = all.find((item) => item.id === conversationId)
    const message = conversation?.messages.find((item) => item.id === messageId)
    if (!message) return
    message.deliveredAt = new Date().toISOString()
    writeSilently(KEYS.conversations, all)
  }, 700)
  window.setTimeout(() => {
    const all = conversations()
    const conversation = all.find((item) => item.id === conversationId)
    const message = conversation?.messages.find((item) => item.id === messageId)
    if (!message || message.read) return
    message.read = true
    message.readAt = new Date().toISOString()
    writeSilently(KEYS.conversations, all)
    window.dispatchEvent(new CustomEvent('vynk:changed', { detail: { key: KEYS.conversations } }))
  }, 2600)
}

export async function markConversationRead(conversationId: string): Promise<void> {
  if (isServerMode()) {
    await server.markServerConversationRead(conversationId)
    const list = server.getServerConversation(conversationId)
    serverUnread = Math.max(0, serverUnread - (list?.unreadCount ?? 0))
    return
  }
  const all = conversations()
  const conversation = all.find((item) => item.id === conversationId)
  if (!conversation) return
  let changed = false
  conversation.messages.forEach((message) => {
    if (!message.read) { message.read = true; message.readAt = new Date().toISOString(); changed = true }
  })
  if (changed) write(KEYS.conversations, all)
}

export function unreadMessagesCount(userId: string): number {
  if (isServerMode()) return serverUnread
  return conversations()
    .filter((c) => c.participantIds.includes(userId))
    .reduce((total, c) => total + c.messages.filter((m) => m.senderId !== userId && !m.read).length, 0)
}

/** A message the other person just sent, without a refresh. */
export function subscribeConversationUpdates(onChange: () => void): () => void {
  if (!isServerMode()) return () => undefined
  return server.subscribeServerMessages(onChange)
}

// --- Typing indicators (in-memory, demo only) --------------------------------

export function setTyping(conversationId: string, userId: ID, isTyping: boolean): void {
  const users = typing.get(conversationId) ?? new Set<ID>()
  if (isTyping) users.add(userId)
  else users.delete(userId)
  typing.set(conversationId, users)
  window.dispatchEvent(new CustomEvent(TYPING_EVENT, { detail: { conversationId } }))
}

export function getTyping(conversationId: string): ID[] {
  return [...(typing.get(conversationId) ?? [])]
}

export function subscribeTyping(callback: () => void): () => void {
  window.addEventListener(TYPING_EVENT, callback)
  return () => window.removeEventListener(TYPING_EVENT, callback)
}
