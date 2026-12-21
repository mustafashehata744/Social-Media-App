'use client'

import { useEffect, useMemo, useState } from 'react'
import { Sparkles } from 'lucide-react'
import Modal from '@/components/ui/Modal'
import Avatar from '@/components/ui/Avatar'
import { Link } from '@/lib/router'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { explainPost } from '@/services/ai'
import { findSimilarPosts } from '@/lib/assistant'
import { getVisiblePosts } from '@/services/posts.local'
import { isCoursePost } from '@/services/posts.cache'
import { getUser } from '@/services/users.service'
import type { Post } from '@/types'

interface Props {
  post: Post
  open: boolean
  onClose: () => void
}

/** A short Egyptian-Arabic summary of what the post is about, written as it streams. */
export function ExplainPostModal({ post, open, onClose }: Props) {
  const { t } = useLanguage()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const coursePost = isCoursePost(post)

  useEffect(() => {
    if (!open) return
    if (coursePost) {
      setText('')
      setError(t('بوستات كورس Route مش بتتبعت للمساعد.', 'Route course posts are not sent to the assistant.'))
      return
    }
    const controller = new AbortController()
    setText('')
    setError('')
    explainPost(post.content, (_delta, full) => setText(full), controller.signal)
      .then((full) => { if (full) setText(full) })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : t('مش قادر أشرح البوست دلوقتي.', 'I cannot explain this post right now.'))
      })
    return () => controller.abort()
  }, [open, post.content, t, coursePost])

  return (
    <Modal open={open} onClose={onClose} title={t('اشرح البوست ده', 'Explain this post')} size="md">
      <div className="space-y-3">
        <div className="rounded-xl border border-line bg-surface-2 p-3">
          <p className="text-[11px] font-extrabold text-primary">{getUser(post.authorId)?.name ?? t('مستخدم', 'User')}</p>
          <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted">{post.content}</p>
        </div>
        {error
          ? <p className="text-sm font-bold text-rose-500">{error}</p>
          : (
            <p dir="auto" className="whitespace-pre-line text-sm leading-loose text-ink">
              {text}
              {!text && <span className="inline-block h-3.5 w-[2px] animate-pulse bg-primary align-middle" />}
            </p>
          )}
      </div>
    </Modal>
  )
}

/** Related posts found in the store, shown as cards the visitor can open. */
export function SimilarPostsModal({ post, open, onClose }: Props) {
  const { user } = useAuth()
  const { t } = useLanguage()
  const similar = useMemo(
    () => (open ? findSimilarPosts(post, getVisiblePosts(user?.id ?? ''), 4) : []),
    [open, post, user?.id],
  )

  return (
    <Modal open={open} onClose={onClose} title={t('بوستات مشابهة', 'Similar posts')} size="md">
      {similar.length === 0
        ? <p className="text-sm text-muted">{t('مفيش بوستات شبهه في الموقع دلوقتي.', 'No similar posts on the site yet.')}</p>
        : (
          <div className="space-y-2">
            {similar.map((item) => {
              const author = getUser(item.authorId)
              return (
                <Link
                  key={item.id}
                  to={`/feed/?post=${item.id}`}
                  onClick={onClose}
                  className="flex gap-3 rounded-xl border border-line bg-surface-2 p-3 transition hover:border-primary"
                >
                  <Avatar user={author} size="sm" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold text-ink">{author?.name ?? t('مستخدم', 'User')}</p>
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted">{item.content}</p>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
        <Sparkles size={12} /> {t('اختيار آلي من بوستات الموقع', 'Picked automatically from posts on the site')}
      </p>
    </Modal>
  )
}
