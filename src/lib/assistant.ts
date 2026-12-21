import type { Post } from '@/types'
import { getVisiblePosts } from '@/services/posts.local'
import { isCoursePost } from '@/services/posts.cache'

const STOP_WORDS = new Set([
  'في', 'من', 'على', 'عن', 'الى', 'إلى', 'مع', 'كان', 'كانت', 'هو', 'هي', 'انا', 'أنا', 'احنا', 'إحنا',
  'ده', 'دي', 'دا', 'اللي', 'التي', 'الذي', 'كل', 'بس', 'و', 'او', 'أو', 'لو', 'ان', 'أن', 'إن', 'ما',
  'لا', 'مش', 'بعد', 'قبل', 'يوم', 'دلوقتي', 'كمان', 'زي', 'عشان', 'علشان', 'فيه', 'فيها', 'عندي',
  'the', 'and', 'for', 'with', 'this', 'that', 'from', 'you', 'your', 'are', 'was', 'have', 'has', 'not',
])

/** Arabic-aware normalisation so two spellings of the same word match. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}#\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function words(text: string): string[] {
  return normalizeText(text)
    .split(' ')
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
}

function hashtags(text: string): string[] {
  return (text.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((tag) => normalizeText(tag))
}

function overlapScore(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0
  const setB = new Set(b)
  let shared = 0
  for (const word of new Set(a)) if (setB.has(word)) shared += 1
  return shared / Math.sqrt(new Set(a).size * setB.size)
}

/** Posts that talk about the same thing, scored on shared words, hashtags and author. */
export function findSimilarPosts(target: Post, posts: Post[], limit = 3): Post[] {
  const targetWords = words(target.content)
  const targetTags = hashtags(target.content)
  const scored = posts
    .filter((post) => post.id !== target.id && post.content?.trim())
    .map((post) => {
      const wordScore = overlapScore(targetWords, words(post.content))
      const tagScore = overlapScore(targetTags, hashtags(post.content))
      const authorScore = post.authorId === target.authorId ? 0.08 : 0
      return { post, score: wordScore + tagScore * 0.5 + authorScore }
    })
    .filter((item) => item.score >= 0.1)
    .sort((a, b) => b.score - a.score)
  return scored.slice(0, limit).map((item) => item.post)
}

export interface AssistantPostRef {
  id: string
  author: string
  text: string
}

export interface AssistantContext {
  page: string
  post?: AssistantPostRef
  recent: Array<{ author: string; text: string }>
}

/** Everything the assistant is allowed to know about where the visitor is right now. */
export function buildAssistantContext(options: {
  pathname: string
  search: string
  viewerId: string
  authorName: (id: string) => string
}): AssistantContext {
  const { pathname, search, viewerId, authorName } = options
  // Course posts are other people's posts on Route's API; they are never model context.
  const posts = getVisiblePosts(viewerId)
    .filter((post) => !isCoursePost(post))
    .slice()
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  const postId = new URLSearchParams(search).get('post')
  const current = postId ? posts.find((post) => post.id === postId) : undefined
  const context: AssistantContext = {
    page: pathname || '/',
    recent: posts
      .filter((post) => post.id !== current?.id)
      .slice(0, 6)
      .map((post) => ({ author: authorName(post.authorId), text: post.content.slice(0, 140) })),
  }
  if (current) {
    context.post = { id: current.id, author: authorName(current.authorId), text: current.content.slice(0, 900) }
  }
  return context
}
