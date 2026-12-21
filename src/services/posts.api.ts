import { asArray, firstCount, firstNumber, firstString, idList, isRecord, stringList } from '@/lib/validate'
import { REACTION_KINDS } from '@/lib/reactions'
import type { Comment, ReactionKind } from '@/types'

/**
 * One normalised shape per API object, built once at the network boundary.
 *
 * The course API is loose about names (`body`/`text`/`content`, `_id`/`id`,
 * four spellings of the share count), so the guessing lives here and nowhere
 * else: past this file every field has a single, checked name and type.
 */

export interface ApiAuthor {
  id: string
  name: string
  email: string
  avatar: string
  bio: string
  location: string
  work: string
  cover?: string
  joinedAt?: string
}

export interface ApiPost {
  id: string
  authorId: string
  author: ApiAuthor | null
  content: string
  images: string[]
  feeling?: string
  createdAt: string
  updatedAt?: string
  likes: string[]
  reactions?: Record<string, ReactionKind>
  comments: Comment[]
  commentsCount?: number
  shares: number
  sharedBy?: string[]
}

export interface PostsMeta {
  page?: number
  pages?: number
  totalPages?: number
  hasNextPage?: boolean
  nextPage?: number | null
}

function toAuthor(value: unknown): ApiAuthor | null {
  if (!isRecord(value)) return null
  const id = firstString(value, ['_id', 'id'])
  const name = firstString(value, ['name', 'username'])
    ?? [firstString(value, ['firstName']), firstString(value, ['lastName'])].filter(Boolean).join(' ')
  if (!id || !name) return null
  return {
    id,
    name,
    email: firstString(value, ['email']) ?? '',
    avatar: firstString(value, ['profilePhoto', 'photo', 'avatar', 'image']) ?? '',
    bio: firstString(value, ['bio']) ?? '',
    location: firstString(value, ['location']) ?? '',
    work: firstString(value, ['work']) ?? '',
    cover: firstString(value, ['cover']),
    joinedAt: firstString(value, ['joinedAt', 'createdAt']),
  }
}

function toComment(value: unknown): Comment | null {
  if (!isRecord(value)) return null
  const id = firstString(value, ['_id', 'id'])
  const content = firstString(value, ['content', 'text', 'body'])
  if (!id || !content) return null
  const nestedAuthor = isRecord(value.user) ? firstString(value.user, ['_id', 'id']) : undefined
  return {
    id,
    postId: firstString(value, ['postId']) ?? '',
    authorId: firstString(value, ['authorId', 'userId', 'ownerId']) ?? nestedAuthor ?? '',
    content,
    createdAt: firstString(value, ['createdAt']) ?? new Date().toISOString(),
    likes: idList(value.likes),
  }
}

function toReactions(value: unknown): Record<string, ReactionKind> | undefined {
  if (!isRecord(value)) return undefined
  const entries = Object.entries(value)
    .filter((entry): entry is [string, ReactionKind] =>
      typeof entry[1] === 'string' && REACTION_KINDS.includes(entry[1] as ReactionKind))
  return entries.length ? Object.fromEntries(entries) : undefined
}

function toImages(value: Record<string, unknown>): string[] {
  const images = stringList(value.images)
  if (images.length) return images
  const imageUrls = stringList(value.imageUrls)
  if (imageUrls.length) return imageUrls
  const single = firstString(value, ['image'])
  return single ? [single] : []
}

export function toApiPost(value: unknown): ApiPost | null {
  if (!isRecord(value)) return null
  const id = firstString(value, ['_id', 'id'])
  if (!id) return null
  const author = toAuthor(value.user) ?? toAuthor(value.author)
  const sharedBy = idList(value.sharedBy)
  const comments = asArray(value.comments)
    .map(toComment)
    .filter((comment): comment is Comment => comment !== null)

  return {
    id,
    authorId: firstString(value, ['authorId', 'userId', 'ownerId']) ?? author?.id ?? '',
    author,
    content: firstString(value, ['content', 'text', 'body']) ?? '',
    images: toImages(value),
    feeling: firstString(value, ['feeling']),
    createdAt: firstString(value, ['createdAt']) ?? new Date().toISOString(),
    updatedAt: firstString(value, ['updatedAt']),
    likes: idList(value.likes),
    reactions: toReactions(value.reactions),
    comments,
    commentsCount: firstCount(value, ['commentsCount', 'commentCount', 'comments_count']) ?? comments.length,
    shares: firstCount(value, ['shares', 'sharesCount', 'shareCount', 'shares_count']) ?? sharedBy.length,
    sharedBy: sharedBy.length ? sharedBy : undefined,
  }
}

function toMeta(...sources: Array<Record<string, unknown> | undefined>): PostsMeta {
  const meta: PostsMeta = {}
  for (const source of sources) {
    if (!source) continue
    if (meta.page === undefined) meta.page = firstCount(source, ['page'])
    if (meta.pages === undefined) meta.pages = firstCount(source, ['pages'])
    if (meta.totalPages === undefined) meta.totalPages = firstCount(source, ['totalPages'])
    if (meta.hasNextPage === undefined && typeof source.hasNextPage === 'boolean') {
      meta.hasNextPage = source.hasNextPage
    }
    if (meta.nextPage === undefined) {
      if (source.nextPage === null) meta.nextPage = null
      else {
        const next = firstNumber(source, ['nextPage'])
        if (next !== undefined) meta.nextPage = next
      }
    }
  }
  return meta
}

export function parsePostsResponse(
  raw: unknown,
  envelopeMeta?: Record<string, unknown>,
): { posts: ApiPost[]; meta: PostsMeta } {
  if (Array.isArray(raw)) {
    return { posts: raw.map(toApiPost).filter((post): post is ApiPost => post !== null), meta: toMeta(envelopeMeta) }
  }

  if (isRecord(raw)) {
    const list = asArray(raw.posts).length ? asArray(raw.posts) : asArray(raw.items)
    return {
      posts: list.map(toApiPost).filter((post): post is ApiPost => post !== null),
      meta: toMeta(envelopeMeta, isRecord(raw.meta) ? raw.meta : undefined),
    }
  }

  return { posts: [], meta: toMeta(envelopeMeta) }
}

/** One post, from either `{ post: {...} }` or the post object itself. */
export function parsePostResponse(raw: unknown): ApiPost | null {
  if (isRecord(raw) && isRecord(raw.post)) return toApiPost(raw.post)
  return toApiPost(raw)
}
