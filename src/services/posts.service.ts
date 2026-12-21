import { pick } from '@/lib/lang'
import { delay, getStorageVersion, read, uid, write, writeSilently } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { pushNotification } from './notifications.service'
import type { Comment, Poll, Post, PostPrivacy, ReactionKind, Report, User } from '@/types'
import { apiRequest, apiRequestWithMeta, getApiToken, getCachedApiUser } from '@/lib/api'
import { areFriends, cacheApiUsers, findUserByHandle, getMutedIds } from './users.service'
import { isServerMode } from './auth.service'
import {
  ensureHostedImage, serverAddComment, serverByAuthor, serverComments, serverCreatePost, serverDeleteComment,
  serverDeletePost, serverFeed, serverOnePost, serverReact, serverUpdatePost,
  type ServerCommentRow, type ServerPostRow,
} from './serverData'
import { isHiddenByModeration } from '@/lib/moderation'
import { extractMentions, extractTags } from '@/lib/utils'
import { reactionMeta } from '@/lib/reactions'
import { parsePostResponse, parsePostsResponse, type ApiPost } from './posts.api'

export interface PostsPage {
  posts: Post[]
  hasMore: boolean
  nextPage: number | null
}

function mapApiAuthor(apiPost: ApiPost): User | null {
  if (!apiPost.author) return null
  return {
    ...apiPost.author,
    cover: apiPost.author.cover ?? 'from-sky-400 via-indigo-500 to-violet-600',
    joinedAt: apiPost.author.joinedAt ?? '',
  }
}

function mapApiPost(apiPost: ApiPost): Post {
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

/**
 * Who may see a post: its author always, `only-me` nobody else, `friends`
 * only friends, and anything a moderator hid disappears for everyone.
 */
export function canSeePost(post: Post, viewerId: string | undefined): boolean {
  if (isHiddenByModeration(post.id)) return false
  const privacy = post.privacy ?? 'public'
  if (viewerId && post.authorId === viewerId) return true
  if (privacy === 'only-me') return false
  if (privacy === 'friends') return !!viewerId && areFriends(viewerId, post.authorId)
  return true
}

/** Notifies everyone mentioned with @handle, so a mention is never silent. */
function notifyMentions(text: string, actorId: string, label: string, href: string): void {
  extractMentions(text).forEach((handle) => {
    const person = findUserByHandle(handle)
    if (!person || person.id === actorId) return
    pushNotification({ userId: person.id, type: 'mention', actorId, text: label, href })
  })
}

/** Mirrors API posts locally so comments, reactions, bookmarks and profiles keep working. */
function cacheApiPosts(apiPosts: Post[]): void {
  if (apiPosts.length === 0) return
  const all = posts()
  const byId = new Map(all.map((post) => [post.id, post]))
  let changed = false
  apiPosts.forEach((apiPost) => {
    if (!apiPost.id) return
    const existing = byId.get(apiPost.id)
    if (!existing) {
      byId.set(apiPost.id, { ...apiPost, bookmarkedBy: apiPost.bookmarkedBy ?? [] })
      changed = true
      return
    }
    byId.set(apiPost.id, {
      ...existing,
      authorId: apiPost.authorId || existing.authorId,
      content: apiPost.content,
      image: apiPost.image,
      images: apiPost.images,
      feeling: apiPost.feeling,
      createdAt: apiPost.createdAt || existing.createdAt,
      commentsCount: existing.comments.length,
      shares: apiPost.shares,
      source: 'api',
      comments: existing.comments,
      reactions: existing.reactions ?? apiPost.reactions,
      likes: existing.likes.length ? existing.likes : apiPost.likes,
      bookmarkedBy: existing.bookmarkedBy ?? [],
      poll: existing.poll ?? apiPost.poll,
    })
    changed = true
  })
  if (changed) writeSilently(KEYS.posts, [...byId.values()])
}

/**
 * Posts that live on Vynk's own server carry this prefix, so every action can tell
 * a real post from a browser-demo one without another round trip.
 */
export const SERVER_POST_PREFIX = 'sv:'
const SERVER_COMMENT_PREFIX = 'svc:'

function isServerPostId(id: string): boolean {
  return id.startsWith(SERVER_POST_PREFIX)
}

/**
 * True for a post mirrored from the Route course API. Those belong to other
 * people on someone else's API, so the assistant never receives them: their
 * text and their authors stay out of every model call.
 */
export function isCoursePost(post: Post): boolean {
  return post.source === 'api' && !post.id.startsWith(SERVER_POST_PREFIX)
}

const COURSE_AUTHOR_PREFIX = 'course-author:'
const COURSE_COMMENT_PREFIX = 'course-comment:'
let courseCacheSanitized = false

function courseAuthorId(postId: string): string {
  return `${COURSE_AUTHOR_PREFIX}${postId}`
}

function courseViewerIds(): Set<string> {
  const localSession = read<{ userId?: string } | null>(KEYS.session, null)
  const cachedUser = getCachedApiUser()
  return new Set([localSession?.userId, cachedUser?.id].filter((id): id is string => !!id))
}

function anonymizedIds(ids: string[], scope: string, prefix: string, viewerIds: Set<string>): string[] {
  const own = ids.filter((id) => viewerIds.has(id))
  const placeholders = Array.from({ length: Math.max(0, ids.length - own.length) }, (_, index) => `${prefix}:${scope}:${index}`)
  return [...placeholders, ...own]
}

function anonymizedReactions(
  reactions: Record<string, ReactionKind> | undefined,
  scope: string,
  viewerIds: Set<string>,
): Record<string, ReactionKind> | undefined {
  if (!reactions) return undefined
  let index = 0
  return Object.fromEntries(Object.entries(reactions).map(([id, kind]) => [
    viewerIds.has(id) ? id : `course-reaction:${scope}:${index++}`,
    kind,
  ]))
}

/** Scrubs identities and media left by older cached copies of the Route feed. */
function sanitizeCourseCache(): void {
  if (courseCacheSanitized) return
  courseCacheSanitized = true
  const viewerIds = courseViewerIds()
  const stored = read<Post[]>(KEYS.posts, [])
  const courseAuthorIds = new Set<string>()
  let postsChanged = false
  const cleanPosts = stored.map((post) => {
    if (!isCoursePost(post)) return post
    if (post.authorId && !viewerIds.has(post.authorId)) courseAuthorIds.add(post.authorId)
    const comments = post.comments.map((comment) => {
      const own = viewerIds.has(comment.authorId)
      if (comment.authorId && !own) courseAuthorIds.add(comment.authorId)
      return {
        ...comment,
        authorId: own ? comment.authorId : `${COURSE_COMMENT_PREFIX}${comment.id}`,
        likes: anonymizedIds(comment.likes, comment.id, 'course-comment-like', viewerIds),
      }
    })
    const reactions = anonymizedReactions(post.reactions, post.id, viewerIds)
    const clean = {
      ...post,
      authorId: courseAuthorId(post.id),
      image: undefined,
      images: [],
      video: undefined,
      likes: anonymizedIds(post.likes, post.id, 'course-like', viewerIds),
      reactions,
      comments,
      sharedBy: [],
      bookmarkedBy: post.bookmarkedBy?.filter((id) => viewerIds.has(id)),
      reportedBy: post.reportedBy?.filter((id) => viewerIds.has(id)),
    }
    if (JSON.stringify(clean) !== JSON.stringify(post)) postsChanged = true
    return clean
  })
  if (postsChanged) writeSilently(KEYS.posts, cleanPosts)

  if (courseAuthorIds.size) {
    const users = read<User[]>(KEYS.users, [])
    let usersChanged = false
    const cleanUsers = users.map((user) => {
      if (!courseAuthorIds.has(user.id) || viewerIds.has(user.id)) return user
      usersChanged = true
      return {
        ...user,
        name: pick('طالب من الكورس', 'Course student'),
        email: '',
        avatar: '',
        bio: '',
        location: '',
        work: '',
        cover: 'from-sky-400 via-indigo-500 to-violet-600',
        verified: undefined,
        lastSeen: undefined,
        followers: [],
        following: [],
      }
    })
    if (usersChanged) writeSilently(KEYS.users, cleanUsers)
  }
}

function mapCoursePost(apiPost: ApiPost): Post {
  const post = mapApiPost(apiPost)
  return {
    ...post,
    authorId: courseAuthorId(apiPost.id),
    content: apiPost.content || pick('منشور من الكورس', 'Course post'),
    image: undefined,
    images: [],
    video: undefined,
    comments: apiPost.comments.map((comment) => ({
      ...comment,
      authorId: `${COURSE_COMMENT_PREFIX}${comment.id}`,
      likes: comment.likes.map((_, index) => `course-comment-like:${comment.id}:${index}`),
    })),
    commentsCount: apiPost.commentsCount ?? apiPost.comments.length,
    sharedBy: undefined,
    source: 'api',
  }
}

function cacheCoursePosts(apiPosts: Post[]): void {
  if (!apiPosts.length) return
  sanitizeCourseCache()
  const viewerIds = courseViewerIds()
  const all = read<Post[]>(KEYS.posts, [])
  const byId = new Map(all.map((post) => [post.id, post]))
  let changed = false

  apiPosts.forEach((apiPost) => {
    const existing = byId.get(apiPost.id)
    if (!existing) {
      byId.set(apiPost.id, { ...apiPost, bookmarkedBy: [] })
      changed = true
      return
    }
    const commentsById = new Map(existing.comments.map((comment) => [comment.id, {
      ...comment,
      authorId: viewerIds.has(comment.authorId) ? comment.authorId : `${COURSE_COMMENT_PREFIX}${comment.id}`,
      likes: anonymizedIds(comment.likes, comment.id, 'course-comment-like', viewerIds),
    }]))
    apiPost.comments.forEach((comment) => commentsById.set(comment.id, comment))
    const comments = [...commentsById.values()]
    const hasOwnReaction = [...viewerIds].some((id) => existing.likes.includes(id))
    const likes = [
      ...apiPost.likes.map((_, index) => `course-like:${apiPost.id}:${index}`),
      ...(hasOwnReaction ? [...viewerIds].filter((id) => existing.likes.includes(id)) : []),
    ]
    byId.set(apiPost.id, {
      ...existing,
      authorId: apiPost.authorId,
      content: apiPost.content,
      image: undefined,
      images: [],
      video: undefined,
      feeling: undefined,
      createdAt: apiPost.createdAt || existing.createdAt,
      updatedAt: undefined,
      commentsCount: Math.max(apiPost.commentsCount ?? 0, comments.length),
      shares: apiPost.shares,
      source: 'api',
      comments,
      reactions: anonymizedReactions(existing.reactions, apiPost.id, viewerIds),
      likes,
      sharedBy: [],
      bookmarkedBy: existing.bookmarkedBy?.filter((id) => viewerIds.has(id)) ?? [],
    })
    changed = true
  })
  if (changed) writeSilently(KEYS.posts, [...byId.values()])
}

function serverUuid(id: string): string {
  return id.startsWith(SERVER_POST_PREFIX) ? id.slice(SERVER_POST_PREFIX.length) : id
}

function commentUuid(id: string): string {
  return id.startsWith(SERVER_COMMENT_PREFIX) ? id.slice(SERVER_COMMENT_PREFIX.length) : id
}

/** The last feed the visitor saw, server posts plus the course feed. */
let liveFeed: Post[] = []

function byNewest(posts: Post[]): Post[] {
  return [...posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Adds or replaces posts by id, newest first. */
function mergeById(current: Post[], incoming: Post[]): Post[] {
  const byId = new Map(current.map((post) => [post.id, post]))
  incoming.forEach((post) => byId.set(post.id, post))
  return byNewest([...byId.values()])
}

function serverAuthor(row: ServerPostRow): User {
  return {
    id: row.author_id,
    name: row.author_name || pick('عضو في Vynk', 'Vynk member'),
    email: '',
    avatar: row.author_avatar ?? '',
    bio: '',
    location: '',
    work: '',
    cover: 'from-sky-400 via-indigo-500 to-violet-600',
    joinedAt: row.created_at,
  }
}

/**
 * The server sends counts per reaction, not the people behind them. The app's
 * reaction row only needs the counts and the viewer's own pick, so the counts are
 * expanded into stand-in ids that summarise to the same numbers.
 */
function reactionsFromCounts(
  counts: Record<string, number> | null,
  mine: string | null,
  viewerId: string | undefined,
): Record<string, ReactionKind> {
  const reactions: Record<string, ReactionKind> = {}
  const remaining = { ...(counts ?? {}) }
  if (mine && viewerId) {
    reactions[viewerId] = mine as ReactionKind
    remaining[mine] = Math.max(0, (remaining[mine] ?? 1) - 1)
  }
  Object.entries(remaining).forEach(([kind, count]) => {
    for (let index = 0; index < count; index += 1) reactions[`sv-r-${kind}-${index}`] = kind as ReactionKind
  })
  return reactions
}

function mapServerPost(row: ServerPostRow, viewerId?: string): Post {
  const images = row.image_urls ?? []
  const reactions = reactionsFromCounts(row.reaction_counts, row.my_reaction, viewerId)
  return {
    id: SERVER_POST_PREFIX + row.id,
    authorId: row.author_id,
    content: row.body,
    image: images[0],
    images,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? undefined,
    likes: Object.keys(reactions),
    reactions,
    comments: [],
    commentsCount: row.comment_count,
    shares: 0,
    source: 'api',
    privacy: row.audience === 'public' ? 'public' : row.audience === 'friends' ? 'friends' : 'only-me',
  }
}

function mapServerComment(row: ServerCommentRow): Comment {
  return {
    id: SERVER_COMMENT_PREFIX + row.id,
    postId: SERVER_POST_PREFIX + row.post_id,
    parentId: row.parent_id ? SERVER_COMMENT_PREFIX + row.parent_id : undefined,
    authorId: row.author_id,
    content: row.body,
    createdAt: row.created_at,
    likes: [],
  }
}

function cacheCommentAuthors(rows: ServerCommentRow[]): void {
  const people = rows.map((row) => ({
    id: row.author_id,
    name: row.author_name || pick('عضو في Vynk', 'Vynk member'),
    email: '',
    avatar: row.author_avatar ?? '',
    bio: '', location: '', work: '',
    cover: 'from-sky-400 via-indigo-500 to-violet-600',
    joinedAt: row.created_at,
  }))
  cacheApiUsers(people)
}

/**
 * Real posts from the Route course API, read through the assistant's worker so the
 * shared course token never ships in the browser bundle.
 */
const WORKER_URL = (process.env.NEXT_PUBLIC_AI_API_URL || '').replace(/\/$/, '')

async function fetchCoursePosts(limit = 12): Promise<Post[]> {
  sanitizeCourseCache()
  if (!WORKER_URL) return []
  try {
    const response = await fetch(`${WORKER_URL}/route-feed?page=1&limit=${limit}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
    if (!response.ok) return []
    const payload = await response.json() as { data?: unknown; meta?: Record<string, unknown> }
    const { posts: rawPosts } = parsePostsResponse(payload?.data, payload?.meta)
    const deleted = read<string[]>(KEYS.deletedPosts, [])
    const mapped = rawPosts
      .filter((post) => !!post.id && !deleted.includes(post.id))
      .map(mapCoursePost)
    // Local comments, reactions, bookmarks and hides remain on the visitor's device.
    cacheCoursePosts(mapped)
    return mapped
  } catch {
    return []
  }
}

/** Loads one page of the real server feed, with its comments, then the course feed. */
async function listServerFeedPage(viewerId: string | undefined, page: number, limit: number): Promise<PostsPage> {
  const before = page === 1 ? null : serverCursor
  const rows = await serverFeed(limit, before)
  const posts = rows.map((row) => mapServerPost(row, viewerId))
  cacheApiUsers(rows.map(serverAuthor))
  await Promise.all(posts.map(async (post) => {
    try {
      const rowsForPost = await serverComments(serverUuid(post.id))
      cacheCommentAuthors(rowsForPost)
      post.comments = rowsForPost.map(mapServerComment)
      post.commentsCount = post.comments.length
    } catch {
      // A post whose comments failed still shows; opening it retries nothing.
    }
  }))
  serverCursor = rows.length ? rows[rows.length - 1].created_at : serverCursor
  if (page === 1) {
    const course = await fetchCoursePosts()
    liveFeed = mergeById(posts, course)
    return { posts: liveFeed, hasMore: rows.length === limit, nextPage: rows.length === limit ? 2 : null }
  }
  liveFeed = mergeById(liveFeed, posts)
  return { posts, hasMore: rows.length === limit, nextPage: rows.length === limit ? page + 1 : null }
}

let serverCursor: string | null = null

export function getLiveFeed(): Post[] {
  return liveFeed
}

/** Every post the visitor could act on right now: demo posts plus the live feed. */
export async function listPostsPage(viewerId: string | undefined, page = 1, limit = 10): Promise<PostsPage> {
  ensureDB()
  if (isServerMode()) return listServerFeedPage(viewerId, page, limit)
  const hidden = viewerId ? read<Record<string, string[]>>(KEYS.hiddenPosts, {})[viewerId] ?? [] : []
  const muted = viewerId ? getMutedIds(viewerId) : []
  const localSession = read<{ userId: string } | null>(KEYS.session, null)
  if (!localSession && getApiToken()) {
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
    return {
      posts: apiPosts.map((post) => getPost(post.id) ?? post),
      hasMore,
      nextPage: hasMore ? (meta.nextPage ?? currentPage + 1) : null,
    }
  }

  await delay(220)
  const all = posts().filter((post) => !hidden.includes(post.id) && !muted.includes(post.authorId) && canSeePost(post, viewerId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const start = (page - 1) * limit
  const pagePosts = all.slice(start, start + limit)
  if (page === 1) {
    // The course feed rides along so the site is never empty, even for a demo account.
    const course = await fetchCoursePosts()
    liveFeed = mergeById(pagePosts, course)
    return {
      posts: liveFeed,
      hasMore: start + limit < all.length,
      nextPage: start + limit < all.length ? page + 1 : null,
    }
  }
  return {
    posts: pagePosts,
    hasMore: start + limit < all.length,
    nextPage: start + limit < all.length ? page + 1 : null,
  }
}

let postsSnapshot: Post[] | null = null
let postsSnapshotVersion = -1

/**
 * The post list, re-derived only when the store actually changed. Reads are
 * cheap now, but callers sit in render paths, so the mapping is memoized too.
 */
function posts(): Post[] {
  sanitizeCourseCache()
  const version = getStorageVersion()
  if (postsSnapshot && postsSnapshotVersion === version) return postsSnapshot
  postsSnapshot = read<Post[]>(KEYS.posts, [])
    .map((post) => ({
      ...post,
      commentsCount: isCoursePost(post) ? post.commentsCount ?? post.comments.length : post.comments.length,
    }))
  postsSnapshotVersion = version
  return postsSnapshot
}

/** Posts hidden or deleted for this viewer, so a refresh can drop them locally. */
export function getHiddenPostIds(viewerId: string): string[] {
  const hidden = read<Record<string, string[]>>(KEYS.hiddenPosts, {})[viewerId] ?? []
  const deleted = read<string[]>(KEYS.deletedPosts, [])
  return [...hidden, ...deleted]
}

/** The store's view of the feed for one viewer: no hidden or deleted posts. */
export function getVisiblePosts(viewerId: string): Post[] {
  const hidden = getHiddenPostIds(viewerId)
  const muted = getMutedIds(viewerId)
  const local = posts().filter((post) => !hidden.includes(post.id) && !muted.includes(post.authorId) && canSeePost(post, viewerId))
  const extra = liveFeed.filter((post) => !hidden.includes(post.id) && !local.some((item) => item.id === post.id))
  return byNewest([...local, ...extra])
}

export async function listPosts(viewerId?: string): Promise<Post[]> {
  const firstPage = await listPostsPage(viewerId, 1, 100)
  return firstPage.posts
}

export function getPost(id: string): Post | undefined {
  return liveFeed.find((post) => post.id === id) ?? posts().find((post) => post.id === id)
}

/** Resolves a shared post by id, walking API pages when necessary. */
export async function findPostById(id: string): Promise<Post | undefined> {
  const local = getPost(id)
  if (local) return local
  if (isServerPostId(id)) {
    try {
      const row = await serverOnePost(serverUuid(id))
      if (!row) return undefined
      const post = mapServerPost(row, undefined)
      const rows = await serverComments(serverUuid(id))
      cacheCommentAuthors(rows)
      post.comments = rows.map(mapServerComment)
      post.commentsCount = post.comments.length
      liveFeed = mergeById(liveFeed, [post])
      return post
    } catch {
      return undefined
    }
  }
  if (!getApiToken()) return undefined
  for (let page = 1; page <= 10; page += 1) {
    const result = await listPostsPage(undefined, page, 20)
    const found = result.posts.find((post) => post.id === id)
    if (found) return found
    if (!result.hasMore) break
  }
  return undefined
}

export function getPostsByGroup(groupId: string): Post[] {
  ensureDB()
  return posts()
    .filter((post) => post.groupId === groupId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/**
 * One account's posts for their profile page. On a real account this asks the
 * server, because the in-memory feed snapshot is empty on a direct page load.
 */
export async function listPostsByAuthor(authorId: string, viewerId?: string): Promise<Post[]> {
  if (!isServerMode()) return getPostsByAuthor(authorId, viewerId)
  try {
    const rows = await serverByAuthor(authorId)
    const posts = rows.map((row) => mapServerPost(row, viewerId))
    cacheApiUsers(rows.map(serverAuthor))
    liveFeed = mergeById(liveFeed, posts)
    return byNewest(posts)
  } catch {
    return getPostsByAuthor(authorId, viewerId)
  }
}

export function getPostsByAuthor(authorId: string, viewerId?: string): Post[] {
  return byNewest(liveFeed.filter((post) => post.authorId === authorId))
    .concat(posts()
      .filter((post) => post.authorId === authorId && canSeePost(post, viewerId ?? authorId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
}

export async function createPost(
  authorId: string,
  content: string,
  images?: string[],
  feeling?: string,
  poll?: Poll,
  privacy: PostPrivacy = 'public',
  video?: string,
  groupId?: string,
): Promise<Post> {
  ensureDB()
  const localSession = read<{ userId: string } | null>(KEYS.session, null)
  const list = images ?? []
  if (!content.trim() && list.length === 0 && !poll && !video) {
    throw new Error(pick('اكتب شيئًا أو أضف صورة قبل النشر', 'Write something or add a photo before posting'))
  }

  if (isServerMode()) {
    if (poll) throw new Error(pick('الاستطلاعات لسه مش على السيرفر. انشر بدون استطلاع.', 'Polls are not on the server yet. Post without one.'))
    if (video) throw new Error(pick('الفيديو لسه مش على السيرفر. انشر صورة أو نص دلوقتي.', 'Video is not on the server yet. Post a photo or text for now.'))
    if (groupId) throw new Error(pick('الجروبات لسه على النسخة التجريبية. انشر من الفيد الأساسي.', 'Groups are still on the demo version. Post from the main feed.'))
    const imageUrls: string[] = []
    for (const image of list) imageUrls.push(await ensureHostedImage(image, 'posts'))
    const audience: 'public' | 'friends' | 'self' = privacy === 'only-me' ? 'self' : privacy === 'friends' ? 'friends' : 'public'
    const id = await serverCreatePost({ body: content, imageUrls, audience })
    const row = await serverOnePost(id)
    if (!row) throw new Error(pick('المنشور اتنشر بس مش قادر أقراه. حدّث الصفحة.', 'Your post was saved but could not be read back. Refresh the page.'))
    const post = mapServerPost(row, authorId)
    cacheApiUsers([serverAuthor(row)])
    liveFeed = mergeById([post], liveFeed)
    notifyMentions(post.content, authorId, 'أشار إليك في منشور', '/feed')
    return post
  }

  if (!localSession && getApiToken()) {
    // The posts API contract has no poll field; polls are a local demo feature.
    // Refuse loudly instead of silently dropping the poll the user just wrote.
    if (poll) {
      throw new Error(pick(
        'الاستطلاعات غير متاحة أثناء الربط بالخادم حاليًا. انشر بدون استطلاع، أو جرّبها من حساب تجريبي محلي.',
        'Polls are not available while connected to the server yet. Publish without the poll, or try it from a local demo account.',
      ))
    }
    const requestPayload: Record<string, unknown> = { body: content.trim(), feeling }
    if (list.length > 0) {
      requestPayload.images = list
      requestPayload.image = list[0]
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
    notifyMentions(normalized.content, authorId, 'أشار إليك في منشور', '/feed')
    return normalized
  }

  await delay(500)
  const post: Post = {
    id: uid('p'), authorId, content: content.trim(), images: list, video, groupId, feeling, poll, privacy,
    createdAt: new Date().toISOString(), likes: [], comments: [], shares: 0,
    bookmarkedBy: [], source: 'local',
  }
  write(KEYS.posts, [post, ...posts()])
  notifyMentions(post.content, authorId, 'أشار إليك في منشور', '/feed')
  return post
}

export async function updatePost(postId: string, authorId: string, patch: { content: string; images: string[] }): Promise<Post> {
  ensureDB()
  if (isServerPostId(postId)) {
    if (!patch.content.trim() && patch.images.length === 0) throw new Error(pick('أضف نصًا أو صورة قبل حفظ التعديلات', 'Add text or a photo before saving'))
    const imageUrls: string[] = []
    for (const image of patch.images) imageUrls.push(await ensureHostedImage(image, 'posts'))
    await serverUpdatePost(serverUuid(postId), { body: patch.content, imageUrls })
    const row = await serverOnePost(serverUuid(postId))
    if (!row) throw new Error(pick('مش قادر أقرا المنشور بعد التعديل.', 'Could not read the post after editing.'))
    const updated = mapServerPost(row, authorId)
    liveFeed = mergeById(liveFeed, [updated])
    return updated
  }
  await delay(300)
  const all = posts()
  const post = all.find((item) => item.id === postId)
  if (!post || post.authorId !== authorId) throw new Error(pick('لا تملك صلاحية تعديل هذا المنشور', 'You are not allowed to edit this post'))
  if (!patch.content.trim() && patch.images.length === 0) throw new Error(pick('أضف نصًا أو صورة قبل حفظ التعديلات', 'Add text or a photo before saving'))
  post.content = patch.content.trim()
  post.images = [...patch.images]
  delete post.image
  post.updatedAt = new Date().toISOString()
  write(KEYS.posts, all)
  return post
}

export async function hidePost(postId: string, userId: string): Promise<void> {
  ensureDB()
  const hidden = read<Record<string, string[]>>(KEYS.hiddenPosts, {})
  const userHidden = hidden[userId] ?? []
  if (!userHidden.includes(postId)) hidden[userId] = [...userHidden, postId]
  write(KEYS.hiddenPosts, hidden)
}

export async function unhidePost(postId: string, userId: string): Promise<void> {
  ensureDB()
  const hidden = read<Record<string, string[]>>(KEYS.hiddenPosts, {})
  hidden[userId] = (hidden[userId] ?? []).filter((id) => id !== postId)
  write(KEYS.hiddenPosts, hidden)
}

export function getHiddenCommentIds(userId: string): string[] {
  return read<Record<string, string[]>>(KEYS.hiddenComments, {})[userId] ?? []
}

export async function hideComment(commentId: string, userId: string): Promise<void> {
  ensureDB()
  const hidden = read<Record<string, string[]>>(KEYS.hiddenComments, {})
  const userHidden = hidden[userId] ?? []
  if (!userHidden.includes(commentId)) hidden[userId] = [...userHidden, commentId]
  write(KEYS.hiddenComments, hidden)
}

export async function updateComment(postId: string, commentId: string, authorId: string, content: string): Promise<Comment> {
  ensureDB()
  await delay(180)
  const all = posts()
  const post = all.find((item) => item.id === postId)
  const comment = post?.comments.find((item) => item.id === commentId)
  if (!comment || comment.authorId !== authorId) throw new Error(pick('لا تملك صلاحية تعديل هذا التعليق', 'You are not allowed to edit this comment'))
  if (!content.trim()) throw new Error(pick('لا يمكن أن يكون التعليق فارغًا', 'A comment cannot be empty'))
  comment.content = content.trim()
  comment.updatedAt = new Date().toISOString()
  write(KEYS.posts, all)
  return comment
}

export async function deleteComment(postId: string, commentId: string, authorId: string): Promise<void> {
  ensureDB()
  if (isServerPostId(postId)) {
    await serverDeleteComment(commentUuid(commentId))
    const rows = await serverComments(serverUuid(postId))
    const post = liveFeed.find((item) => item.id === postId)
    if (post) {
      post.comments = rows.map(mapServerComment)
      post.commentsCount = post.comments.length
      liveFeed = mergeById(liveFeed, [post])
    }
    return
  }
  await delay(180)
  const all = posts()
  const post = all.find((item) => item.id === postId)
  const comment = post?.comments.find((item) => item.id === commentId)
  if (!post || !comment || comment.authorId !== authorId) throw new Error(pick('لا تملك صلاحية حذف هذا التعليق', 'You are not allowed to delete this comment'))
  post.comments = post.comments.filter((item) => item.id !== commentId)
  post.commentsCount = post.comments.length
  write(KEYS.posts, all)
}

export async function setReaction(postId: string, userId: string, reaction: ReactionKind | null): Promise<Post> {
  ensureDB()
  if (isServerPostId(postId)) {
    await serverReact(serverUuid(postId), reaction)
    const row = await serverOnePost(serverUuid(postId))
    if (!row) throw new Error(pick('المنشور غير موجود', 'Post not found'))
    const post = mapServerPost(row, userId)
    const known = liveFeed.find((item) => item.id === postId)
    if (known) post.comments = known.comments
    liveFeed = mergeById(liveFeed, [post])
    return post
  }
  await delay(120)
  const all = posts()
  const post = all.find((item) => item.id === postId)
  if (!post) {
    if (!getApiToken()) throw new Error(pick('المنشور غير موجود', 'Post not found'))
    const overrides = read<Record<string, Record<string, ReactionKind>>>(KEYS.reactionOverrides, {})
    const reactions = { ...(overrides[postId] ?? {}) }
    if (reaction) reactions[userId] = reaction
    else delete reactions[userId]
    overrides[postId] = reactions
    writeSilently(KEYS.reactionOverrides, overrides)
    return {
      id: postId, authorId: '', content: '', createdAt: new Date().toISOString(),
      likes: Object.keys(reactions), reactions, comments: [], shares: 0,
    }
  }
  const reactions = post.reactions ?? Object.fromEntries(post.likes.map((id) => [id, 'like' as const]))
  const hadReaction = Object.prototype.hasOwnProperty.call(reactions, userId)
  if (reaction) reactions[userId] = reaction
  else delete reactions[userId]
  post.reactions = reactions
  post.likes = Object.keys(reactions)
  writeSilently(KEYS.posts, all)
  if (!hadReaction && reaction && post.authorId !== userId) {
    const label = reactionMeta(reaction).ar
    pushNotification({ userId: post.authorId, type: 'like', actorId: userId, text: `${label} على منشورك`, href: '/feed' })
  }
  return post
}

export async function toggleLike(postId: string, userId: string): Promise<Post> {
  const post = getPost(postId)
  if (!post) throw new Error(pick('المنشور غير موجود', 'Post not found'))
  return setReaction(postId, userId, post.likes.includes(userId) ? null : 'like')
}

export async function addComment(
  postId: string,
  authorId: string,
  content: string,
  audio?: { dataUrl: string; seconds: number },
  parentId?: string,
): Promise<Comment> {
  ensureDB()
  if (!content.trim() && !audio) throw new Error(pick('لا يمكن أن يكون التعليق فارغًا', 'A comment cannot be empty'))
  if (isServerPostId(postId)) {
    if (audio) throw new Error(pick('التعليقات الصوتية لسه على النسخة التجريبية.', 'Voice comments are still on the demo version.'))
    await serverAddComment(serverUuid(postId), content, parentId ? commentUuid(parentId) : undefined)
    const rows = await serverComments(serverUuid(postId))
    cacheCommentAuthors(rows)
    const post = liveFeed.find((item) => item.id === postId)
    const mapped = rows.map(mapServerComment)
    if (post) {
      post.comments = mapped
      post.commentsCount = mapped.length
      liveFeed = mergeById(liveFeed, [post])
    }
    const mine = [...mapped].reverse().find((comment) => comment.authorId === authorId && comment.content === content.trim())
    return mine ?? {
      id: SERVER_COMMENT_PREFIX + Date.now().toString(36), postId, parentId, authorId,
      content: content.trim(), createdAt: new Date().toISOString(), likes: [],
    }
  }
  if (audio && audio.dataUrl.length > 2_000_000) throw new Error(pick('التسجيل طويل أوي، جرّب تسجيل أقصر', 'That recording is too long, try a shorter one'))
  await delay(280)
  const all = posts()
  const post = all.find((item) => item.id === postId)
  if (!post) throw new Error(pick('المنشور غير موجود', 'Post not found'))
  const comment: Comment = {
    id: uid('c'), postId, parentId, authorId, content: content.trim(),
    createdAt: new Date().toISOString(), likes: [],
    audio: audio?.dataUrl,
    audioSeconds: audio ? Math.max(1, Math.round(audio.seconds)) : undefined,
  }
  post.comments.push(comment)
  post.commentsCount = post.comments.length
  write(KEYS.posts, all)
  if (post.authorId !== authorId) {
    pushNotification({
      userId: post.authorId, type: 'comment', actorId: authorId,
      text: `علّق على منشورك: «${comment.content.slice(0, 60)}»`, href: '/feed',
    })
  }
  notifyMentions(comment.content, authorId, 'أشار إليك في تعليق', '/feed')
  return comment
}

export async function toggleCommentLike(postId: string, commentId: string, userId: string): Promise<void> {
  ensureDB()
  if (isServerPostId(postId)) return
  const all = posts()
  const post = all.find((item) => item.id === postId)
  const comment = post?.comments.find((item) => item.id === commentId)
  if (!comment) return
  comment.likes = comment.likes.includes(userId)
    ? comment.likes.filter((id) => id !== userId)
    : [...comment.likes, userId]
  write(KEYS.posts, all)
}

export async function sharePost(postId: string, userId: string): Promise<Post> {
  ensureDB()
  if (isServerPostId(postId)) {
    const known = liveFeed.find((post) => post.id === postId)
    if (!known) throw new Error(pick('المنشور غير موجود', 'Post not found'))
    return known
  }
  await delay(220)
  const all = posts()
  const post = all.find((item) => item.id === postId)
  if (!post) throw new Error(pick('المنشور غير موجود', 'Post not found'))
  const sharedBy = post.sharedBy ?? []
  if (sharedBy.includes(userId)) return post
  post.sharedBy = [...sharedBy, userId]
  post.shares += 1
  write(KEYS.posts, all)
  if (post.authorId !== userId) {
    pushNotification({ userId: post.authorId, type: 'share', actorId: userId, text: 'شارك منشورك', href: '/feed' })
  }
  return post
}

export async function deletePost(postId: string, authorId: string): Promise<void> {
  ensureDB()
  if (isServerPostId(postId)) {
    await serverDeletePost(serverUuid(postId))
    liveFeed = liveFeed.filter((post) => post.id !== postId)
    return
  }
  await delay(300)
  const all = posts()
  const post = all.find((item) => item.id === postId)
  if (post) {
    if (post.authorId !== authorId) throw new Error(pick('لا تملك صلاحية حذف هذا المنشور', 'You are not allowed to delete this post'))
    if (post.source === 'api' && getApiToken()) {
      await apiRequest(`/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' })
    }
    write(KEYS.posts, all.filter((item) => item.id !== postId))
    return
  }

  if (getApiToken()) {
    await apiRequest(`/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' })
    const deletedPosts = read<string[]>(KEYS.deletedPosts, [])
    writeSilently(KEYS.deletedPosts, [...deletedPosts.filter((id) => id !== postId), postId])
    return
  }
  throw new Error(pick('لا تملك صلاحية حذف هذا المنشور', 'You are not allowed to delete this post'))
}

// --- Bookmarks ---------------------------------------------------------------

export function isBookmarked(postId: string, userId: string): boolean {
  return !!getPost(postId)?.bookmarkedBy?.includes(userId)
}

/** Bookmarks on real server posts live in this browser only, like the demo's own. */
const SERVER_BOOKMARKS_KEY = 'server-bookmarks'

function serverBookmarks(userId: string): string[] {
  return read<Record<string, string[]>>(SERVER_BOOKMARKS_KEY, {})[userId] ?? []
}

export async function toggleBookmark(postId: string, userId: string): Promise<boolean> {
  ensureDB()
  if (isServerPostId(postId)) {
    const all = read<Record<string, string[]>>(SERVER_BOOKMARKS_KEY, {})
    const mine = all[userId] ?? []
    const next = mine.includes(postId) ? mine.filter((id) => id !== postId) : [...mine, postId]
    all[userId] = next
    write(SERVER_BOOKMARKS_KEY, all)
    return next.includes(postId)
  }
  const all = posts()
  const post = all.find((item) => item.id === postId)
  if (!post) throw new Error(pick('المنشور غير موجود', 'Post not found'))
  const bookmarkedBy = post.bookmarkedBy ?? []
  const next = bookmarkedBy.includes(userId)
    ? bookmarkedBy.filter((id) => id !== userId)
    : [...bookmarkedBy, userId]
  post.bookmarkedBy = next
  write(KEYS.posts, all)
  return next.includes(userId)
}

export function getBookmarkedPosts(userId: string): Post[] {
  const saved = new Set(serverBookmarks(userId))
  const local = posts()
    .filter((post) => post.bookmarkedBy?.includes(userId))
  const live = liveFeed.filter((post) => saved.has(post.id))
  return byNewest([...local, ...live])
}

// --- Polls -------------------------------------------------------------------

export async function votePoll(postId: string, optionId: string, userId: string): Promise<Post> {
  ensureDB()
  await delay(160)
  const all = posts()
  const post = all.find((item) => item.id === postId)
  if (!post?.poll) throw new Error(pick('لا يوجد استطلاع في هذا المنشور', 'This post has no poll'))
  if (post.poll.closesAt && new Date(post.poll.closesAt).getTime() < Date.now()) {
    throw new Error(pick('انتهى الاستطلاع', 'This poll has closed'))
  }
  const option = post.poll.options.find((item) => item.id === optionId)
  if (!option) throw new Error(pick('الخيار غير موجود', 'Option not found'))
  const voted = post.poll.options.some((item) => item.votes.includes(userId))
  if (voted && !post.poll.multiple) throw new Error(pick('صوّتت في هذا الاستطلاع من قبل', 'You already voted in this poll'))
  if (option.votes.includes(userId)) throw new Error(pick('اخترت هذا الخيار من قبل', 'You already picked this option'))
  option.votes.push(userId)
  write(KEYS.posts, all)
  return post
}

// --- Reports & discovery -----------------------------------------------------

export async function reportPost(postId: string, reporterId: string, reason: string): Promise<void> {
  ensureDB()
  await delay(200)
  const reports = read<Report[]>(KEYS.reports, [])
  if (reports.some((item) => item.reporterId === reporterId && item.targetType === 'post' && item.targetId === postId)) {
    throw new Error(pick('أبلغت عن هذا المنشور من قبل', 'You already reported this post'))
  }
  reports.push({
    id: uid('r'), reporterId, targetType: 'post', targetId: postId,
    reason: reason.trim() || pick('محتوى غير لائق', 'Inappropriate content'),
    createdAt: new Date().toISOString(),
  })
  write(KEYS.reports, reports)
}

export function searchPosts(query: string, viewerId?: string): Post[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  return posts()
    .filter((post) => canSeePost(post, viewerId))
    .filter((post) => post.content.toLowerCase().includes(q) ||
      post.feeling?.toLowerCase().includes(q) ||
      extractTags(post.content).some((tag) => tag.includes(q.replace(/^#/, ''))))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function getPostsByHashtag(tag: string, viewerId?: string): Post[] {
  const clean = tag.replace(/^#/, '').toLowerCase()
  return posts().filter((post) => canSeePost(post, viewerId)).filter((post) => extractTags(post.content).includes(clean))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/**
 * Trending hashtags, ranked by how much recent activity they carry: a post from
 * today counts double, engagement (reactions, comments, shares) adds weight, and
 * older posts fade. The number shown is the real post count.
 */
export function getTrendingTags(limit = 8, now = Date.now()): Array<{ tag: string; count: number }> {
  const scored = new Map<string, { count: number; score: number }>()

  posts().forEach((post) => {
    const ageHours = (now - new Date(post.createdAt).getTime()) / 3_600_000
    const recency = ageHours <= 24 ? 2 : ageHours <= 24 * 7 ? 1 : 0.25
    const engagement = 1 + post.likes.length + post.comments.length * 2 + post.shares

    extractTags(post.content).forEach((tag) => {
      const current = scored.get(tag) ?? { count: 0, score: 0 }
      scored.set(tag, { count: current.count + 1, score: current.score + engagement * recency })
    })
  })

  return [...scored.entries()]
    .map(([tag, value]) => ({ tag, ...value }))
    .sort((a, b) => b.score - a.score || b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, limit)
    .map(({ tag, count }) => ({ tag, count }))
}
