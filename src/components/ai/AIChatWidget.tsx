'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Bot, Send, Sparkles, X } from 'lucide-react'
import { Link } from '@/lib/router'
import TypingDots from '@/components/ui/TypingDots'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { explainPost, streamAssistant, warmAssistantToken } from '@/services/ai'
import { buildAssistantContext, findSimilarPosts } from '@/lib/assistant'
import { getVisiblePosts } from '@/services/posts.local'
import { isCoursePost } from '@/services/posts.cache'
import { getUser } from '@/services/users.service'
import { cn } from '@/lib/utils'
import type { Post } from '@/types'

type Item =
  | { id: number; kind: 'user' | 'bot'; text: string; streaming?: boolean }
  | { id: number; kind: 'posts'; posts: Post[] }

let counter = 0
const nextId = () => ++counter

const SIMILAR = /مشابه|متشابه|زي\s*ده|شبه|similar/i
const EXPLAIN = /اشرح|شرح|عن ايه|عن إيه|بتقول ايه|explain|summar/i

export default function AIChatWidget() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Item[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [chips, setChips] = useState<string[]>([])
  const bottomRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const viewerId = user?.id ?? ''
  const greeting = t(
    'أهلًا. أنا مساعد Vynk. اسألني عن أي بوست في الموقع، أو اطلب فكرة أو شرح.',
    'Hi. I am the Vynk assistant. Ask about any post here, or ask for an idea or an explanation.',
  )

  useEffect(() => { bottomRef.current?.scrollIntoView({ block: 'end' }) }, [items, busy])

  useEffect(() => () => abortRef.current?.abort(), [])

  const currentPost = useCallback((): Post | undefined => {
    if (typeof window === 'undefined') return undefined
    const id = new URLSearchParams(window.location.search).get('post')
    if (!id) return undefined
    return getVisiblePosts(viewerId).find((post) => post.id === id && !isCoursePost(post))
  }, [viewerId])

  useEffect(() => {
    if (!open) return
    void warmAssistantToken()
    const post = currentPost()
    setChips(post
      ? [t('اشرح البوست ده', 'Explain this post'), t('بوستات مشابهة', 'Similar posts'), t('اقترح فكرة بوست', 'Suggest a post idea')]
      : [t('اقترح فكرة بوست', 'Suggest a post idea'), t('إيه الجديد في الموقع؟', "What's new on the site?")])
  }, [open, pathname, currentPost, t])

  const pushBot = useCallback((text: string) => {
    setItems((list) => [...list, { id: nextId(), kind: 'bot', text }])
  }, [])

  const showSimilar = useCallback(() => {
    const post = currentPost()
    if (!post) {
      pushBot(t('افتح بوست الأول وبعدها أقولك على بوستات شبهه.', 'Open a post first and I will show similar ones.'))
      return
    }
    const similar = findSimilarPosts(post, getVisiblePosts(viewerId), 3)
    if (!similar.length) {
      pushBot(t('مفيش بوستات شبهه في الموقع دلوقتي.', 'No similar posts on the site yet.'))
      return
    }
    setItems((list) => [...list, { id: nextId(), kind: 'posts', posts: similar }])
  }, [currentPost, pushBot, t, viewerId])

  const send = useCallback(async (raw: string) => {
    const text = raw.trim()
    if (!text || busy) return
    setInput('')
    setItems((list) => [...list, { id: nextId(), kind: 'user', text }])
    if (SIMILAR.test(text)) { showSimilar(); return }

    const post = currentPost()
    const wantsExplain = !!post && EXPLAIN.test(text)
    const botId = nextId()
    setItems((list) => [...list, { id: botId, kind: 'bot', text: '', streaming: true }])
    setBusy(true)
    const controller = new AbortController()
    abortRef.current = controller

    const append = (_delta: string, full: string) => {
      setItems((list) => list.map((item) => (item.id === botId && item.kind === 'bot' ? { ...item, text: full } : item)))
    }

    try {
      if (wantsExplain && post) {
        await explainPost(post.content, append, controller.signal)
      } else {
        const context = buildAssistantContext({
          pathname,
          search: typeof window === 'undefined' ? '' : window.location.search,
          viewerId,
          authorName: (id) => getUser(id)?.name ?? t('مستخدم', 'User'),
        })
        await streamAssistant({
          messages: [...items.filter((item): item is Extract<Item, { kind: 'user' | 'bot' }> => item.kind !== 'posts')
            .slice(-6)
            .map((item) => ({ role: item.kind === 'user' ? 'user' as const : 'assistant' as const, content: item.text })), { role: 'user', content: text }],
          context,
          signal: controller.signal,
          onDelta: append,
        })
      }
    } catch (error) {
      const message = error instanceof DOMException && error.name === 'AbortError'
        ? ''
        : error instanceof Error ? error.message : t('حصل خطأ. حاول تاني.', 'Something went wrong. Try again.')
      setItems((list) => list.map((item) => (item.id === botId && item.kind === 'bot'
        ? { ...item, text: item.text || message || t('تم إلغاء الطلب.', 'Request canceled.'), streaming: false }
        : item)))
    } finally {
      setItems((list) => list.map((item) => (item.id === botId && item.kind === 'bot' ? { ...item, streaming: false } : item)))
      setBusy(false)
      abortRef.current = null
    }
  }, [busy, currentPost, items, pathname, showSimilar, t, viewerId])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t('افتح مساعد Vynk', 'Open the Vynk assistant')}
        className={cn(
          'fixed bottom-20 left-4 z-40 grid h-12 w-12 place-items-center rounded-full bg-primary text-white shadow-lg transition hover:bg-primary-hover active:scale-95',
          'md:bottom-6 md:left-6 md:h-14 md:w-14',
          open && 'hidden',
        )}
      >
        <Sparkles size={22} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('مساعد Vynk', 'Vynk assistant')}
          className="fixed inset-x-0 bottom-0 z-[75] flex max-h-[86vh] flex-col rounded-t-2xl border-t border-line bg-surface shadow-pop sm:inset-x-auto sm:bottom-6 sm:left-6 sm:max-h-[min(78vh,620px)] sm:w-[400px] sm:rounded-2xl sm:border"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <Bot size={17} className="text-primary" />
              <h2 className="text-sm font-extrabold text-ink">{t('مساعد Vynk', 'Vynk assistant')}</h2>
            </div>
            <button type="button" onClick={() => { abortRef.current?.abort(); setOpen(false) }} className="icon-btn h-8 w-8" aria-label={t('إغلاق المساعد', 'Close the assistant')}>
              <X size={17} />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
            <p dir="auto" className="max-w-[92%] whitespace-pre-line rounded-2xl rounded-bl-sm bg-surface-2 px-3.5 py-2.5 text-sm leading-relaxed text-ink shadow-card">
              {greeting}
            </p>
            {items.map((item) => {
              if (item.kind === 'posts') {
                return (
                  <div key={item.id} className="space-y-2">
                    {item.posts.map((post) => (
                      <Link
                        key={post.id}
                        to={`/feed/?post=${post.id}`}
                        onClick={() => setOpen(false)}
                        className="block rounded-xl border border-line bg-surface-2 p-3 transition hover:border-primary"
                      >
                        <p className="text-[11px] font-extrabold text-primary">{getUser(post.authorId)?.name ?? t('مستخدم', 'User')}</p>
                        <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-ink">{post.content}</p>
                        <span className="mt-1 inline-block text-[11px] font-bold text-muted">{t('افتح البوست', 'Open post')}</span>
                      </Link>
                    ))}
                  </div>
                )
              }
              return (
                <p
                  key={item.id}
                  dir="auto"
                  className={cn(
                    'max-w-[92%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                    item.kind === 'user'
                      ? 'ml-auto rounded-br-sm bg-primary text-white'
                      : 'rounded-bl-sm bg-surface-2 text-ink shadow-card',
                  )}
                >
                  {item.text}
                  {item.streaming && <span className="ms-1 inline-block h-3.5 w-[2px] animate-pulse bg-current align-middle" />}
                </p>
              )
            })}
            {busy && items[items.length - 1]?.kind === 'bot' && (items[items.length - 1] as { text?: string }).text === '' && (
              <div className="flex justify-start"><TypingDots /></div>
            )}
            <div ref={bottomRef} />
          </div>

          <div className="flex gap-2 overflow-x-auto px-3 pb-2 no-scrollbar">
            {chips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => void send(chip)}
                disabled={busy}
                className="shrink-0 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-[11px] font-bold text-muted transition hover:border-primary hover:text-primary disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(event) => { event.preventDefault(); void send(input) }}
            className="flex items-center gap-2 border-t border-line px-3 py-2.5"
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t('اكتب رسالتك...', 'Write your message...')}
              aria-label={t('رسالتك للمساعد', 'Your message to the assistant')}
              className="input flex-1 py-2.5"
            />
            <button type="submit" className="btn-primary h-11 w-11 !px-0" disabled={!input.trim()} aria-label={t('إرسال', 'Send')}>
              <Send size={18} />
            </button>
          </form>
        </div>
      )}
    </>
  )
}
