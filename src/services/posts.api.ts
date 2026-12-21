import { asArray, firstCount, firstNumber, firstString, idList, isRecord, stringList } from '@/lib/validate'
import { REACTION_KINDS } from '@/lib/reactions'
import { pick } from '@/lib/lang'
import { apiRequest, apiRequestWithMeta } from '@/lib/api'
import { read, writeSilently } from '@/lib/storage'
import { KEYS } from './db'
import { cacheApiUsers, getMutedIds } from './users.service'
import {
  canSeePost, cacheApiPosts, getLiveFeed, getPost, mergeById, readStorePosts, setLiveFeed, type PostsPage,
} from './posts.local'
import type { Comment, Post, ReactionKind, User } from '@/types'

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

// --- The Route course feed ---------------------------------------------------
//
// Real posts from the course API (route-posts.routemisr.com), read through the
// assistant's worker so the shared course token never ships in the browser
// bundle. These posts belong to other people on someone else's API, so the
// assistant never receives them: their text and their authors stay out of every
// model call.

const WORKER_URL = (process.env.NEXT_PUBLIC_AI_API_URL || '').replace(/\/$/, '')

/**
 * True for a post mirrored from the Route course API. Those belong to other
 * people on someone else's API, so the assistant never receives them: their
 * text and their authors stay out of every model call.
 */
export function isCoursePost(post: Post): boolean {
  return post.source === 'api' && !post.id.startsWith('sv:')
}

export function mapApiAuthor(apiPost: ApiPost): User | null {
  if (!apiPost.author) return null
  return {
    ...apiPost.author,
    cover: apiPost.author.cover ?? 'from-sky-400 via-indigo-500 to-violet-600',
    joinedAt: apiPost.author.joinedAt ?? '',
  }
}

export function mapApiPost(apiPost: ApiPost): Post {
  return {
    id: apiPost.id,
    authorId: apiPost.authorId || apiPost.author?.id || '',
    content: apiPost.content,
    image: apiPost.images[0],
    images: apiPost.images,
    feeling: apiPost.feeling,
    createdAt: apiPost.createdAt,
    updatedAt: apiPost.updatedAt,
    likes: apiPost.likes,
    reactions: apiPost.reactions,
    comments: apiPost.comments,
    commentsCount: apiPost.comments.length,
    shares: apiPost.shares,
    sharedBy: apiPost.sharedBy,
    source: 'api',
  }
}

/** Puts back the author and media of cached course posts that were once redacted. */
export function restoreCachedCoursePostData(apiPosts: ApiPost[]): string[] {
  if (apiPosts.length === 0) return []
  const freshById = new Map(apiPosts.map((apiPost) => [apiPost.id, mapApiPost(apiPost)]))
  const stored = readStorePosts()
  let changed = false
  const restoredIds: string[] = []
  const updated = stored.map((post) => {
    if (!isCoursePost(post) || !post.authorId.startsWith('course-author:')) return post
    const fresh = freshById.get(post.id)
    if (!fresh?.authorId) return post
    restoredIds.push(post.id)
    changed = true
    return {
      ...post,
      authorId: fresh.authorId,
      image: fresh.image,
      images: fresh.images,
      video: fresh.video,
    }
  })
  if (changed) writeSilently(KEYS.posts, updated)
  return restoredIds
}

let courseAuthorRestorePromise: Promise<void> | null = null

async function restoreCachedCourseAuthors(): Promise<void> {
  if (!WORKER_URL || read<boolean>(KEYS.courseAuthorsRestored, false)) return
  if (courseAuthorRestorePromise) return courseAuthorRestorePromise
  const pendingPosts = readStorePosts()
    .filter((post) => isCoursePost(post) && post.authorId.startsWith('course-author:'))
  const pendingIds = new Set(pendingPosts.map((post) => post.id))
  const pendingTimes = new Map(pendingPosts.map((post) => [post.id, Date.parse(post.createdAt)]))
  if (pendingIds.size === 0) return

  courseAuthorRestorePromise = (async () => {
    for (let page = 1; page <= 20 && pendingIds.size > 0; page += 1) {
      let response: Response
      try {
        response = await fetch(`${WORKER_URL}/route-feed?page=${page}&limit=30`, {
          headers: { Accept: 'application/json' },
        })
      } catch {
        return
      }
      if (!response.ok) return
      let rawPosts: ApiPost[]
      try {
        const payload = await response.json() as { data?: unknown; meta?: Record<string, unknown> }
        rawPosts = parsePostsResponse(payload?.data, payload?.meta).posts
      } catch {
        return
      }
      const relevantPosts = rawPosts.filter((post) => pendingIds.has(post.id) && !!post.authorId)
      cacheApiUsers(relevantPosts.map(mapApiAuthor).filter((author): author is User => author !== null), {
        restoreRedactedCourseUsers: true,
      })
      restoreCachedCoursePostData(relevantPosts).forEach((id) => pendingIds.delete(id))
      if (rawPosts.length === 0) break
      const pendingDates = [...pendingIds].map((id) => pendingTimes.get(id) ?? Number.NaN).filter(Number.isFinite)
      const pageDates = rawPosts.map((post) => Date.parse(post.createdAt)).filter(Number.isFinite)
      if (pendingDates.length && pageDates.length && Math.min(...pageDates) < Math.min(...pendingDates)) break
    }
    writeSilently(KEYS.courseAuthorsRestored, true)
  })()
  try {
    await courseAuthorRestorePromise
  } finally {
    courseAuthorRestorePromise = null
  }
}

/** One page of real course posts, mirrored locally so likes and comments work. */
export async function fetchCoursePosts(limit = 12): Promise<Post[]> {
  if (!WORKER_URL) return []
  try {
    const response = await fetch(`${WORKER_URL}/route-feed?page=1&limit=${limit}`, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return []
    const payload = await response.json() as { data?: unknown; meta?: Record<string, unknown> }
    const { posts: rawPosts } = parsePostsResponse(payload?.data, payload?.meta)
    const authors = rawPosts.map(mapApiAuthor).filter((author): author is User => author !== null)
    cacheApiUsers(authors, { restoreRedactedCourseUsers: true })
    const deleted = read<string[]>(KEYS.deletedPosts, [])
    const mapped = rawPosts
      .filter((post) => !!post.id && !deleted.includes(post.id))
      .map(mapApiPost)
    cacheApiPosts(mapped)
    await restoreCachedCourseAuthors()
    return mapped
  } catch {
    return []
  }
}

/** One page of the course API's own feed, for an account signed in with its token. */
export async function routeApiFeedPage(
  viewerId: string | undefined,
  page: number,
  limit: number,
): Promise<PostsPage> {
  const hidden = viewerId ? read<Record<string, string[]>>(KEYS.hiddenPosts, {})[viewerId] ?? [] : []
  const muted = viewerId ? getMutedIds(viewerId) : []
  const result = await apiRequestWithMeta(`/posts/feed?only=all&page=${page}&limit=${limit}`)
  const { posts: rawPosts, meta } = parsePostsResponse(result.data, result.meta)
  const currentPage = meta.page ?? page
  const totalPages = meta.pages ?? meta.totalPages
  const hasMore = meta.hasNextPage
    ?? (meta.nextPage !== undefined
      ? meta.nextPage !== null
      : totalPages != null
        ? currentPage < totalPages
        : rawPosts.length === limit)

  cacheApiUsers(rawPosts.map(mapApiAuthor).filter((author): author is User => author !== null))

  const reactionOverrides = read<Record<string, Record<string, ReactionKind>>>(KEYS.reactionOverrides, {})
  const deletedPosts = read<string[]>(KEYS.deletedPosts, [])
  const apiPosts = rawPosts
    .filter((post) => !deletedPosts.includes(post.id) && !hidden.includes(post.id) && !muted.includes(post.authorId))
    .filter((post) => canSeePost(post, viewerId))
    .map(mapApiPost).map((post) => {
      const reactions = reactionOverrides[post.id]
      if (!reactions) return post
      return { ...post, reactions, likes: Object.keys(reactions) }
    })

  cacheApiPosts(apiPosts)
  setLiveFeed(mergeById(getLiveFeed(), apiPosts))
  return {
    // Read back through the store so locally kept reactions and comments show.
    posts: apiPosts.map((post) => getPost(post.id) ?? post),
    hasMore,
    nextPage: hasMore ? (meta.nextPage ?? currentPage + 1) : null,
  }
}

/** Publishes a post on the course API and mirrors it locally. */
export async function createRoutePost(
  authorId: string,
  content: string,
  images: string[],
  feeling?: string,
): Promise<Post> {
  const requestPayload: Record<string, unknown> = { body: content.trim(), feeling }
  if (images.length > 0) {
    requestPayload.images = images
    requestPayload.image = images[0]
  }
  const apiPost = parsePostResponse(await apiRequest('/posts', {
    method: 'POST',
    body: JSON.stringify(requestPayload),
  }))
  if (!apiPost) {
    throw new Error(pick(
      'الخادم رجّع رد غير متوقع. جرّب تنشر تاني.',
      'The server returned an unexpected response. Try posting again.',
    ))
  }
  const mapped = mapApiPost(apiPost)
  const normalized: Post = {
    ...mapped,
    authorId: mapped.authorId || authorId,
    content: mapped.content || content.trim(),
    source: 'api',
  }
  cacheApiPosts([normalized])
  return normalized
}

/** Deletes a course-API post as its author. */
export async function deleteRoutePost(postId: string): Promise<void> {
  await apiRequest(`/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' })
}
