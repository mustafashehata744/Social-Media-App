import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  rows: {} as Record<string, unknown>,
  failures: {} as Record<string, unknown>,
  inserted: null as unknown,
  listeners: [] as Array<(payload: { new: unknown }) => void>,
  removedChannels: 0,
  uploaded: [] as Array<{ path: string; type: string }>,
}))

vi.mock('@/lib/supabase', () => {
  const channel = {
    on: (_event: string, _filter: unknown, handler: (payload: { new: unknown }) => void) => {
      state.listeners.push(handler)
      return channel
    },
    subscribe: () => channel,
  }
  return {
    supabase: {
      rpc: async (name: string) => (state.failures[name]
        ? { data: null, error: { message: String(state.failures[name]) } }
        : { data: state.rows[name] ?? [], error: null }),
      from: () => ({
        insert: () => ({
          select: async () => ({ data: state.inserted ? [state.inserted] : [], error: null }),
        }),
      }),
      storage: {
        from: () => ({
          upload: async (path: string, file: File) => {
            state.uploaded.push({ path, type: file.type })
            return { error: null }
          },
          getPublicUrl: (path: string) => ({ data: { publicUrl: `https://files.example/${path}` } }),
        }),
      },
      channel: () => channel,
      removeChannel: () => { state.removedChannels += 1 },
    },
  }
})

vi.mock('./server', () => ({ openChatWithFriend: async () => 'thread-opened' }))

const {
  getServerConversation, listServerConversations, loadServerConversation, markServerConversationRead,
  openServerConversation, sendServerMessage, subscribeServerMessages, uploadChatAttachment,
} = await import('./messages.server')
const { SESSION_LOST_EVENT } = await import('@/lib/session')

function threadRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'thread-1', peer_id: 'peer-1', peer_name: 'سارة', peer_avatar: null,
    last_body: 'آخر رسالة', last_at: '2026-12-20T10:00:00.000Z', unread_count: 2,
    ...overrides,
  }
}

function messageRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'm1', thread_id: 'thread-1', sender_id: 'me', body: 'أهلاً',
    created_at: '2026-12-20T09:00:00.000Z', reply_to_id: null,
    attachment_url: null, attachment_name: null, attachment_type: null, attachment_size: null, read_at: null,
    ...overrides,
  }
}

beforeEach(() => {
  state.rows = {}
  state.failures = {}
  state.inserted = null
  state.listeners = []
  state.removedChannels = 0
  state.uploaded = []
})

describe('messages.server', () => {
  it('lists conversations for the signed-in account with its unread count', async () => {
    state.rows.vynk_threads = [threadRow()]
    const [conversation] = await listServerConversations('me')

    expect(conversation.id).toBe('thread-1')
    expect(conversation.participantIds).toEqual(['me', 'peer-1'])
    expect(conversation.unreadCount).toBe(2)
    expect(conversation.lastMessage).toMatchObject({ text: 'آخر رسالة', createdAt: '2026-12-20T10:00:00.000Z' })
    expect(conversation.messages).toEqual([])
    expect(getServerConversation('thread-1')).toBe(conversation)
  })

  it('loads a thread oldest first and keeps the attachment and reply of each message', async () => {
    state.rows.vynk_thread_messages = [
      messageRow({ id: 'm2', body: 'التاني', read_at: '2026-12-20T11:00:00.000Z', reply_to_id: 'm1' }),
      messageRow({
        id: 'm1', body: '', attachment_url: 'https://files.example/a.png', attachment_name: 'a.png',
        attachment_type: 'image/png', attachment_size: 2048,
      }),
    ]
    const conversation = await loadServerConversation('thread-1')

    expect(conversation?.messages.map((message) => message.id)).toEqual(['m1', 'm2'])
    expect(conversation?.messages[0].attachment).toMatchObject({ kind: 'image', name: 'a.png', size: 2048 })
    expect(conversation?.messages[1]).toMatchObject({ replyToId: 'm1', read: true, text: 'التاني' })
  })

  it('sends a message, keeps it in the open thread, and falls back to the file name for an empty body', async () => {
    state.rows.vynk_thread_messages = [messageRow({ id: 'm1' })]
    await loadServerConversation('thread-1')

    state.inserted = messageRow({ id: 'm2', body: 'ملف.pdf', sender_id: 'me' })
    const message = await sendServerMessage('thread-1', '   ', {
      attachment: { kind: 'file', name: 'ملف.pdf', mime: 'application/pdf', size: 10, dataUrl: 'https://files.example/x.pdf' },
    })

    expect(message.id).toBe('m2')
    expect(getServerConversation('thread-1')?.messages.map((item) => item.id)).toEqual(['m1', 'm2'])
    expect(getServerConversation('thread-1')?.lastMessage?.text).toBe('ملف.pdf')
  })

  it('clears the unread count when a thread is marked read', async () => {
    state.rows.vynk_threads = [threadRow()]
    await listServerConversations('me')
    state.rows.vynk_thread_messages = [messageRow()]
    await loadServerConversation('thread-1')

    await markServerConversationRead('thread-1')

    expect(getServerConversation('thread-1')?.unreadCount).toBe(0)
    expect(getServerConversation('thread-1')?.messages.every((message) => message.read)).toBe(true)
  })

  it('uploads an attachment under the sender and cleans the file name', async () => {
    const file = new File(['x'], 'تقرير نهائي (1).png', { type: 'image/png' })
    const attachment = await uploadChatAttachment(file, 'user-9')

    expect(state.uploaded[0].path.startsWith('user-9/chat/')).toBe(true)
    expect(state.uploaded[0].path).not.toContain(' ')
    expect(attachment).toMatchObject({ kind: 'image', name: 'تقرير نهائي (1).png', mime: 'image/png' })
    expect(attachment.dataUrl).toContain('https://files.example/user-9/chat/')
  })

  it('opens a conversation with a friend and reuses it next time', async () => {
    const first = await openServerConversation('peer-1', 'me')
    const second = await openServerConversation('peer-1', 'me')

    expect(first).toBe('thread-opened')
    expect(second).toBe('thread-opened')
    expect(getServerConversation('thread-opened')?.participantIds).toEqual(['me', 'peer-1'])
  })

  it('signs the tab out and answers in plain words when the session is gone', async () => {
    state.failures.vynk_threads = 'JWT expired: not authenticated'
    const lost = vi.fn()
    window.addEventListener(SESSION_LOST_EVENT, lost)

    await expect(listServerConversations('me')).rejects.toThrow('مش قادر أكمّل المحادثة دلوقتي')
    expect(lost).toHaveBeenCalled()

    window.removeEventListener(SESSION_LOST_EVENT, lost)
  })

  it('adds a live message for a known thread and ignores one for a thread it never opened', async () => {
    state.rows.vynk_threads = [threadRow({ id: 'thread-live' })]
    await listServerConversations('me')
    const onChange = vi.fn()
    const unsubscribe = subscribeServerMessages(onChange)
    expect(state.listeners).toHaveLength(1)

    state.listeners[0]({ new: messageRow({ id: 'live-1', thread_id: 'thread-live', body: 'وصلت دلوقتي' }) })
    state.listeners[0]({ new: messageRow({ id: 'live-2', thread_id: 'unknown' }) })

    const conversation = getServerConversation('thread-live')
    expect(conversation?.messages.map((message) => message.id)).toEqual(['live-1'])
    expect(onChange).toHaveBeenCalledTimes(1)

    unsubscribe()
    expect(state.removedChannels).toBe(1)
  })
})
