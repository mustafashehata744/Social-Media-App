import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, CornerUpLeft, FileText, MessageCircle, Paperclip, Search, Send, X } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import EmptyState from '@/components/ui/EmptyState'
import RichText from '@/components/ui/RichText'
import TypingDots from '@/components/ui/TypingDots'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { relativeTime } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { clearDraft, getDraft, saveDraft } from '@/services/drafts.service'
import { getUser } from '@/services/users.service'
import {
  getConversation, getTyping, listConversations, loadConversation, markConversationRead, sendMessage,
  setTyping, subscribeConversationUpdates, subscribeTyping,
} from '@/services/messages.service'
import { isServerMode } from '@/services/auth.service'
import type { Conversation, Message, MessageAttachment } from '@/types'

export default function MessagesPage() {
  const { user } = useAuth()
  const { t, language } = useLanguage()
  const { toast } = useToast()
  const version = useDataVersion()
  const [params, setParams] = useSearchParams()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(params.get('c'))
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [query, setQuery] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const typingTimer = useRef<number | null>(null)
  const [typingIds, setTypingIds] = useState<string[]>([])
  const [attachment, setAttachment] = useState<MessageAttachment | null>(null)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const serverMode = isServerMode()

  useEffect(() => {
    if (!user) return
    listConversations(user.id).then(setConversations)
  }, [user, version])

  // A message the other person sends arrives without a refresh.
  useEffect(() => {
    if (!user) return
    return subscribeConversationUpdates(() => {
      void listConversations(user.id).then(setConversations)
    })
  }, [user])

  const selected = selectedId ? getConversation(selectedId) ?? null : null
  const active = selected?.participantIds.includes(user?.id ?? '') ? selected : null

  const activeId = active?.id
  const userId = user?.id
  const messageCount = active?.messages.length
  const draftKey = activeId ? `message:${activeId}:${userId ?? 'guest'}` : 'message:none'

  useEffect(() => { setText(getDraft(draftKey)) }, [draftKey])

  useEffect(() => {
    if (!activeId || !text.trim()) {
      clearDraft(draftKey)
      return
    }
    const timer = window.setTimeout(() => saveDraft(draftKey, text), 400)
    return () => window.clearTimeout(timer)
  }, [text, draftKey, activeId])

  useEffect(() => {
    if (!activeId) return
    const update = () => setTypingIds(getTyping(activeId).filter((id) => id !== userId))
    update()
    return subscribeTyping(update)
  }, [activeId, userId])

  useEffect(() => {
    return () => { if (typingTimer.current) window.clearTimeout(typingTimer.current) }
  }, [])

  useEffect(() => {
    if (!activeId || !userId) return
    const conversation = getConversation(activeId)
    const hasUnread = (conversation?.unreadCount ?? 0) > 0
      || !!conversation?.messages.some((message) => message.senderId !== userId && !message.read)
    if (hasUnread) void markConversationRead(activeId)
  }, [activeId, userId, version])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messageCount, sending])

  if (!user) return null

  function select(id: string) {
    setSelectedId(id)
    setParams({ c: id })
    // Real conversations load their messages from the server on open.
    void loadConversation(id).then((conversation) => {
      if (!conversation) return
      setConversations((current) => current.map((item) => (item.id === id ? conversation : item)))
    })
  }

  function back() {
    setSelectedId(null)
    setParams({})
  }

  function stopTyping(conversationId: string) {
    if (!user) return
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    setTyping(conversationId, user.id, false)
  }

  function onTextChange(value: string) {
    setText(value)
    if (!active || !user || !value.trim()) {
      if (active) stopTyping(active.id)
      return
    }
    setTyping(active.id, user.id, true)
    if (typingTimer.current) window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => stopTyping(active.id), 1400)
  }

  function pickFile(file: File) {
    if (file.size > 2_000_000) {
      toast(t('الملف كبير أوي، الحد ٢ ميجا', 'That file is too big, the limit is 2 MB'), 'error')
      return
    }
    const reader = new FileReader()
    reader.onloadend = () => {
      setAttachment({
        kind: file.type.startsWith('image/') ? 'image' : 'file',
        name: file.name,
        mime: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl: String(reader.result),
      })
    }
    reader.readAsDataURL(file)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!user || (!text.trim() && !attachment) || !active || sending) return
    setSending(true)
    const value = text.trim()
    const conversation = active
    const otherId = conversation.participantIds.find((id) => id !== user.id)
    stopTyping(conversation.id)
    setText('')
    clearDraft(draftKey)
    const pendingAttachment = attachment ?? undefined
    const pendingReply = replyTo?.id
    setAttachment(null)
    setReplyTo(null)
    try {
      await sendMessage(conversation.id, user.id, value, { attachment: pendingAttachment, replyToId: pendingReply })
      setConversations(await listConversations(user.id))
      if (otherId && !serverMode) {
        // Demo only: a real conversation gets its typing state from the other person.
        setTyping(conversation.id, otherId, true)
        window.setTimeout(() => setTyping(conversation.id, otherId, false), 1800)
      }
    } catch (error) {
      toast((error as Error).message, 'error')
      setText(value)
      setAttachment(pendingAttachment ?? null)
    } finally {
      setSending(false)
    }
  }

  const visible = conversations.filter((conversation) => {
    if (!query.trim()) return true
    const other = getUser(conversation.participantIds.find((id) => id !== user.id) ?? '')
    return other?.name.includes(query.trim()) || other?.email.includes(query.trim())
  })

  return (
    <div className="card flex h-[calc(100dvh-12rem)] min-h-[480px] overflow-hidden md:h-[calc(100dvh-8.5rem)]">
      <aside className={cn('w-full shrink-0 flex-col border-line md:flex md:w-80 md:border-l', active ? 'hidden' : 'flex')}>
        <div className="border-b border-line p-3">
          <h1 className="mb-1 px-1 text-lg font-extrabold text-ink">{t('الرسائل', 'Messages')}</h1>
          <p className="mb-3 px-1 text-[10px] leading-relaxed text-muted">
            {serverMode
              ? t('محادثاتك مع أصدقائك محفوظة على السيرفر، وتفتحها من أي جهاز.', 'Your conversations with friends are saved on the server and open on any device.')
              : t('محادثات تجريبية محفوظة على جهازك فقط، وعلامات التسليم والقراءة محاكاة.', 'Demo conversations stored on this device only; delivery and read receipts are simulated.')}
          </p>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('ابحث في المحادثات', 'Search conversations')} className="input py-2 pr-9 text-xs" />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {visible.length === 0 && <p className="p-5 text-center text-xs text-muted">{t('لا توجد محادثات', 'No conversations')}</p>}
          {visible.map((conversation) => {
            const otherId = conversation.participantIds.find((id) => id !== user.id) ?? ''
            const other = getUser(otherId)
            const last = conversation.messages.at(-1) ?? conversation.lastMessage
            const unread = conversation.unreadCount
              ?? conversation.messages.filter((message) => message.senderId !== user.id && !message.read).length
            return (
              <button
                key={conversation.id}
                onClick={() => select(conversation.id)}
                className={cn('flex w-full items-center gap-3 border-b border-line/60 p-3 text-right transition hover:bg-surface-2', active?.id === conversation.id && 'bg-primary-soft/70')}
              >
                <Avatar user={other} size="md" online />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-extrabold text-ink">{other?.name ?? t('مستخدم', 'User')}</p>
                    <span className="shrink-0 text-[10px] text-muted">{last ? relativeTime(last.createdAt, language) : ''}</span>
                  </div>
                  <p className="truncate text-xs text-muted">{last?.text || t('ابدأ المحادثة', 'Start a conversation')}</p>
                </div>
                {unread > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">{unread}</span>}
              </button>
            )
          })}
        </div>
      </aside>

      <section className={cn('min-w-0 flex-1 flex-col', active ? 'flex' : 'hidden md:flex')}>
        {!active ? (
          <div className="grid flex-1 place-items-center p-5">
            <EmptyState icon={MessageCircle} title={t('اختر محادثة', 'Choose a conversation')} description={t('اختر صديقًا من القائمة لتبدأ المحادثة', 'Select a friend to start chatting')} />
          </div>
        ) : (
          <>
            {(() => {
              const otherId = active.participantIds.find((id) => id !== user.id) ?? ''
              const other = getUser(otherId)
              return (
                <header className="flex items-center gap-3 border-b border-line p-3">
                  <button onClick={back} className="icon-btn md:hidden" aria-label={t('رجوع', 'Back')}><ArrowRight size={18} /></button>
                  <Link to={`/profile/${otherId}`}><Avatar user={other} size="sm" verified={other?.verified} /></Link>
                  <div className="min-w-0 flex-1">
                    <Link to={`/profile/${otherId}`} className="block truncate text-sm font-extrabold text-ink hover:text-primary">{other?.name ?? t('مستخدم', 'User')}</Link>
                    <p className="text-[10px] text-muted">
                      {typingIds.length > 0
                        ? t('بيكتب...', 'Typing...')
                        : serverMode
                          ? t('محادثة محفوظة على السيرفر', 'A conversation saved on the server')
                          : t('محادثة على الجهاز ده', 'A conversation on this device')}
                    </p>
                  </div>
                </header>
              )
            })()}

            <div className="flex-1 space-y-3 overflow-y-auto bg-surface-2/40 p-3 sm:p-5">
              {active.messages.length === 0 && <p className="mt-10 text-center text-xs text-muted">{t('قل أهلًا وابدأ المحادثة 👋', 'Say hello to start the conversation 👋')}</p>}
              {active.messages.map((message) => {
                const mine = message.senderId === user.id
                const quoted = message.replyToId ? active.messages.find((item) => item.id === message.replyToId) : undefined
                return (
                  <div key={message.id} className={cn('group flex items-end gap-1.5', mine ? 'justify-start' : 'justify-end')}>
                    <div className={cn('max-w-[78%] rounded-2xl px-3.5 py-2.5 shadow-card sm:max-w-[65%]', mine ? 'rounded-br-sm bg-primary text-white' : 'rounded-bl-sm bg-surface text-ink')}>
                      {quoted && (
                        <p className={cn('mb-1.5 rounded-lg border-s-2 px-2 py-1 text-[11px] leading-relaxed', mine ? 'border-white/50 bg-white/10 text-white/85' : 'border-primary/50 bg-surface-2 text-muted')}>
                          <span className="block truncate">{quoted.attachment ? quoted.attachment.name : quoted.text}</span>
                        </p>
                      )}
                      {message.attachment?.kind === 'image' && (
                        <a href={message.attachment.dataUrl} target="_blank" rel="noreferrer" className="mb-1 block">
                          <img src={message.attachment.dataUrl} alt={message.attachment.name} className="max-h-64 w-full rounded-xl object-cover" />
                        </a>
                      )}
                      {message.attachment?.kind === 'file' && (
                        <a
                          href={message.attachment.dataUrl}
                          download={message.attachment.name}
                          className={cn('mb-1 flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold', mine ? 'bg-white/15 text-white' : 'bg-surface-2 text-ink')}
                        >
                          <FileText size={16} className="shrink-0" />
                          <span className="min-w-0 flex-1 truncate">{message.attachment.name}</span>
                          <span className="shrink-0 text-[10px] opacity-80">{Math.max(1, Math.round(message.attachment.size / 1024))} KB</span>
                        </a>
                      )}
                      {message.text && <RichText text={message.text} className="block whitespace-pre-line text-sm leading-relaxed" />}
                      <p className={cn('mt-1 flex items-center gap-1 text-left text-[9px]', mine ? 'text-white/70' : 'text-muted')}>
                        {relativeTime(message.createdAt, language)}
                        {mine && (message.read ? ` · ${t('مقروء ✓✓', 'Read ✓✓')}` : message.deliveredAt ? ` · ${t('تم التسليم ✓✓', 'Delivered ✓✓')}` : ' · ✓')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTo(message)}
                      aria-label={t('رد على الرسالة', 'Reply to message')}
                      className="mb-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted opacity-0 transition hover:bg-surface-2 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <CornerUpLeft size={14} />
                    </button>
                  </div>
                )
              })}
              {sending && <div className="flex justify-start"><TypingDots label={t('جارٍ الإرسال...', 'Sending...')} /></div>}
              <div ref={bottomRef} />
            </div>

            <div className="border-t border-line p-3">
              {replyTo && (
                <div className="mb-2 flex items-center justify-between rounded-lg bg-surface-2 px-3 py-1.5 text-[11px] font-bold text-muted">
                  <span className="min-w-0 truncate">{t('رد على', 'Replying to')} {replyTo.senderId === user.id ? t('رسالتك', 'your message') : getUser(replyTo.senderId)?.name ?? t('مستخدم', 'User')}: {replyTo.attachment?.name ?? replyTo.text}</span>
                  <button type="button" onClick={() => setReplyTo(null)} aria-label={t('إلغاء الرد', 'Cancel reply')} className="grid h-6 w-6 shrink-0 place-items-center rounded-md hover:bg-surface"><X size={13} /></button>
                </div>
              )}
              {attachment && (
                <div className="mb-2 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-[11px] font-bold text-muted">
                  {attachment.kind === 'image'
                    ? <img src={attachment.dataUrl} alt="" className="h-10 w-10 rounded-md object-cover" />
                    : <FileText size={16} className="shrink-0" />}
                  <span className="min-w-0 flex-1 truncate">{attachment.name}</span>
                  <button type="button" onClick={() => setAttachment(null)} aria-label={t('إزالة المرفق', 'Remove attachment')} className="grid h-6 w-6 shrink-0 place-items-center rounded-md hover:bg-surface"><X size={13} /></button>
                </div>
              )}
              <form onSubmit={submit} className="flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*,.pdf,.txt,.doc,.docx,.zip"
                  className="hidden"
                  onChange={(event) => { const file = event.target.files?.[0]; if (file) pickFile(file); event.target.value = '' }}
                />
                <button type="button" onClick={() => fileRef.current?.click()} className="icon-btn h-11 w-11 shrink-0" aria-label={t('إرفاق صورة أو ملف', 'Attach a photo or file')}>
                  <Paperclip size={18} />
                </button>
                <input value={text} onChange={(event) => onTextChange(event.target.value)} placeholder={t('اكتب رسالة...', 'Write a message...')} className="input min-w-0 flex-1 py-2.5" />
                <button type="submit" className="btn-primary h-11 w-11 !px-0" disabled={(!text.trim() && !attachment) || sending} aria-label={t('إرسال الرسالة', 'Send message')}>
                  <Send size={18} />
                </button>
              </form>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
