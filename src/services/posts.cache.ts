import { firstCount, isRecord } from '@/lib/validate'
import { read, writeSilently } from '@/lib/storage'
import { KEYS } from './db'
import { cacheApiUsers } from './users.service'
import { cacheApiPosts, readStorePosts } from './posts.local'
import { mapApiAuthor, mapApiPost, parsePostsResponse, type ApiPost } from './posts.api'
import type { Post, User } from '@/types'

/**
 * The Route course feed, mirrored into this browser.
 *
 * These posts come from the course API through the assistant's worker, so the
 * shared course token never ships in the browser bundle. They belong to other
 * people on someone else's API, so the assistant never receives them: their text
 * and their authors stay out of every model call.
 *
 * Everything about keeping that mirror healthy lives here (fetching a page,
 * repairing cached authors, restoring redacted media), so the API boundary in
 * `posts.api.ts` stays a boundary and nothing else grows every time the cache
 * needs another repair.
 */

const WORKER_URL = (process.env.NEXT_PUBLIC_AI_API_URL || '').replace(/\/$/, '')

export function isCoursePost(post: Post): boolean {
  return post.source === 'api' && !post.id.startsWith('sv:')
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

/** One page of the course feed, mirrored locally so likes and comments work. */
export async function fetchCoursePosts(limit = 12, page = 1): Promise<CoursePage> {
  if (!WORKER_URL) return { posts: [], hasMore: false }
  try {
    const response = await fetch(`${WORKER_URL}/route-feed?page=${page}&limit=${limit}`, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return { posts: [], hasMore: false }
    const payload = await response.json() as { data?: unknown; meta?: unknown }
    const { posts: rawPosts } = parsePostsResponse(
      payload?.data,
      isRecord(payload?.meta) ? payload.meta : undefined,
    )
    const authors = rawPosts.map(mapApiAuthor).filter((author): author is User => author !== null)
    cacheApiUsers(authors, { restoreRedactedCourseUsers: true })
    const deleted = read<string[]>(KEYS.deletedPosts, [])
    const mapped = rawPosts
      .filter((post) => !!post.id && !deleted.includes(post.id))
      .map(mapApiPost)
    cacheApiPosts(mapped)
    if (page === 1) await restoreCachedCourseAuthors()
    return { posts: mapped, hasMore: pageHasMore(payload?.meta, rawPosts.length, limit, page) }
  } catch {
    return { posts: [], hasMore: false }
  }
}

/** A page of course posts, and whether the course feed has another one. */
export interface CoursePage {
  posts: Post[]
  hasMore: boolean
}

/** The worker reports `meta.pagination`; older builds answered with `meta` itself. */
function pageHasMore(meta: unknown, count: number, limit: number, page: number): boolean {
  const source = isRecord(meta) && isRecord(meta.pagination) ? meta.pagination : isRecord(meta) ? meta : undefined
  if (source) {
    if (typeof source.nextPage === 'number') return true
    if (source.nextPage === null) return false
    const pages = firstCount(source, ['numberOfPages', 'pages', 'totalPages'])
    const current = firstCount(source, ['currentPage', 'page']) ?? page
    if (pages !== undefined) return current < pages
  }
  return count === limit
}
