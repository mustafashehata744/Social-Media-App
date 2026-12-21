import { pick } from '@/lib/lang'
import { delay, getStorageVersion, read, uid, write, writeSilently } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { pushNotification } from './notifications.service'
import { areFriends, findUserByHandle, getMutedIds } from './users.service'
import { isServerMode } from './auth.service'
import { isHiddenByModeration } from '@/lib/moderation'
import { extractMentions, extractTags } from '@/lib/utils'
import { reactionMeta } from '@/lib/reactions'
import type { Comment, Poll, Post, PostPrivacy, ReactionKind, Report } from '@/types'

/**
 * The browser-demo post store (`vynk:*` keys). Everything here is the demo's own
 * data: seeded people, local posts, and the course feed mirrored locally so likes
 * and comments work before a network round trip. Real accounts never write here.
 */
export interface PostsPage {
  posts: Post[]
  hasMore: boolean
  nextPage: number | null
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
export function notifyMentions(text: string, actorId: string, label: string, href: string): void {
  extractMentions(text).forEach((handle) => {
    const person = findUserByHandle(handle)
    if (!person || person.id === actorId) return
    pushNotification({ userId: person.id, type: 'mention', actorId, text: label, href })
  })
}

let postsSnapshot: Post[] | null = null
let postsSnapshotVersion = -1

/**
 * The post list, re-derived only when the store actually changed. Reads are
 * cheap now, but callers sit in render paths, so the mapping is memoized too.
 */
export function readStorePosts(): Post[] {
  const version = getStorageVersion()
  if (postsSnapshot && postsSnapshotVersion === version) return postsSnapshot
  postsSnapshot = read<Post[]>(KEYS.posts, [])
    .map((post) => ({ ...post, commentsCount: post.comments.length }))
  postsSnapshotVersion = version
  return postsSnapshot
}

export function writeStorePostsSilently(list: Post[]): void {
  writeSilently(KEYS.posts, list)
}

/**
 * What a real account may read out of the browser store. A real visitor only has
 * mirrored course posts there; the seeded demo people are kept for demo mode, so
 * nobody lands on a feed full of accounts that do not exist.
 */
export function storePosts(): Post[] {
  const all = readStorePosts()
  return isServerMode() ? all.filter((post) => post.source === 'api') : all
}

/** Mirrors API posts locally so comments, reactions, bookmarks and profiles keep working. */
export function cacheApiPosts(apiPosts: Post[]): void {
  if (apiPosts.length === 0) return
  const all = readStorePosts()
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
  if (changed) writeStorePostsSilently([...byId.values()])
}

/** The last feed the visitor saw, server posts plus the course feed. */
let liveFeed: Post[] = []

export function getLiveFeed(): Post[] {
  return liveFeed
}

export function setLiveFeed(next: Post[]): void {
  liveFeed = next
}

export function byNewest(list: Post[]): Post[] {
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Adds or replaces posts by id, newest first. */
export function mergeById(current: Post[], incoming: Post[]): Post[] {
  const byId = new Map(current.map((post) => [post.id, post]))
  incoming.forEach((post) => byId.set(post.id, post))
  return byNewest([...byId.values()])
}

/** Everything search and hashtags may look at: the store's posts plus the live feed. */
export function searchablePosts(): Post[] {
  return mergeById(storePosts(), liveFeed)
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
  const local = storePosts().filter((post) => !hidden.includes(post.id) && !muted.includes(post.authorId) && canSeePost(post, viewerId))
  const extra = liveFeed.filter((post) => !hidden.includes(post.id) && !local.some((item) => item.id === post.id))
  return byNewest([...local, ...extra])
}

export function getPost(id: string): Post | undefined {
  return liveFeed.find((post) => post.id === id) ?? storePosts().find((post) => post.id === id)
}

export function getPostsByGroup(groupId: string): Post[] {
  ensureDB()
  return storePosts()
    .filter((post) => post.groupId === groupId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function getPostsByAuthor(authorId: string, viewerId?: string): Post[] {
  return byNewest(liveFeed.filter((post) => post.authorId === authorId))
    .concat(storePosts()
      .filter((post) => post.authorId === authorId && canSeePost(post, viewerId ?? authorId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
}

/** One page of the demo feed. */
export async function localFeedPage(
  viewerId: string | undefined,
  page: number,
  limit: number,
  course: Post[],
): Promise<PostsPage> {
  const hidden = viewerId ? read<Record<string, string[]>>(KEYS.hiddenPosts, {})[viewerId] ?? [] : []
  const muted = viewerId ? getMutedIds(viewerId) : []
  await delay(220)
  const visible = () => storePosts()
    .filter((post) => !hidden.includes(post.id) && !muted.includes(post.authorId) && canSeePost(post, viewerId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const start = (page - 1) * limit
  if (page === 1) {
    const refreshed = visible()
    const firstPage = refreshed.slice(start, start + limit)
    const merged = mergeById(firstPage, course)
    setLiveFeed(merged)
    return {
      posts: merged,
      hasMore: start + limit < refreshed.length,
      nextPage: start + limit < refreshed.length ? page + 1 : null,
    }
  }
  const all = visible()
  return {
    posts: all.slice(start, start + limit),
    hasMore: start + limit < all.length,
    nextPage: start + limit < all.length ? page + 1 : null,
  }
}

export async function createLocalPost(
  authorId: string,
  content: string,
  images?: string[],
  feeling?: string,
  poll?: Poll,
  privacy: PostPrivacy = 'public',
  video?: string,
  groupId?: string,
): Promise<Post> {
  await delay(500)
  const post: Post = {
    id: uid('p'), authorId, content: content.trim(), images: images ?? [], video, groupId, feeling, poll, privacy,
    createdAt: new Date().toISOString(), likes: [], comments: [], shares: 0,
    bookmarkedBy: [], source: 'local',
  }
  write(KEYS.posts, [post, ...readStorePosts()])
  notifyMentions(post.content, authorId, 'أشار إليك في منشور', '/feed')
  return post
}

export async function updateLocalPost(
  postId: string,
  authorId: string,
  patch: { content: string; images: string[] },
): Promise<Post> {
  await delay(300)
  const all = readStorePosts()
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

export async function updateLocalComment(postId: string, commentId: string, authorId: string, content: string): Promise<Comment> {
  ensureDB()
  await delay(180)
  const all = readStorePosts()
  const post = all.find((item) => item.id === postId)
  const comment = post?.comments.find((item) => item.id === commentId)
  if (!comment || comment.authorId !== authorId) throw new Error(pick('لا تملك صلاحية تعديل هذا التعليق', 'You are not allowed to edit this comment'))
  if (!content.trim()) throw new Error(pick('لا يمكن أن يكون التعليق فارغًا', 'A comment cannot be empty'))
  comment.content = content.trim()
  comment.updatedAt = new Date().toISOString()
  write(KEYS.posts, all)
  return comment
}

export async function deleteLocalComment(postId: string, commentId: string, authorId: string): Promise<void> {
  ensureDB()
  await delay(180)
  const all = readStorePosts()
  const post = all.find((item) => item.id === postId)
  const comment = post?.comments.find((item) => item.id === commentId)
  if (!post || !comment || comment.authorId !== authorId) throw new Error(pick('لا تملك صلاحية حذف هذا التعليق', 'You are not allowed to delete this comment'))
  post.comments = post.comments.filter((item) => item.id !== commentId)
  post.commentsCount = post.comments.length
  write(KEYS.posts, all)
}

export async function setLocalReaction(postId: string, userId: string, reaction: ReactionKind | null): Promise<Post> {
  await delay(120)
  const all = readStorePosts()
  const post = all.find((item) => item.id === postId)
  if (!post) {
    // A course post that is not mirrored yet: keep the pick for when it arrives.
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

export async function addLocalComment(
  postId: string,
  authorId: string,
  content: string,
  audio?: { dataUrl: string; seconds: number },
  parentId?: string,
): Promise<Comment> {
  if (audio && audio.dataUrl.length > 2_000_000) throw new Error(pick('التسجيل طويل أوي، جرّب تسجيل أقصر', 'That recording is too long, try a shorter one'))
  await delay(280)
  const all = readStorePosts()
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

export async function toggleLocalCommentLike(postId: string, commentId: string, userId: string): Promise<void> {
  ensureDB()
  const all = readStorePosts()
  const post = all.find((item) => item.id === postId)
  const comment = post?.comments.find((item) => item.id === commentId)
  if (!comment) return
  comment.likes = comment.likes.includes(userId)
    ? comment.likes.filter((id) => id !== userId)
    : [...comment.likes, userId]
  write(KEYS.posts, all)
}

export async function shareLocalPost(postId: string, userId: string): Promise<Post> {
  await delay(220)
  const all = readStorePosts()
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

export function findStorePost(postId: string): Post | undefined {
  return readStorePosts().find((post) => post.id === postId)
}

export function removeStorePost(postId: string): void {
  write(KEYS.posts, readStorePosts().filter((post) => post.id !== postId))
}

export function markDeletedPost(postId: string): void {
  const deletedPosts = read<string[]>(KEYS.deletedPosts, [])
  writeSilently(KEYS.deletedPosts, [...deletedPosts.filter((id) => id !== postId), postId])
}

// --- Bookmarks ---------------------------------------------------------------

export function isBookmarked(postId: string, userId: string): boolean {
  return !!getPost(postId)?.bookmarkedBy?.includes(userId)
}

/** Bookmarks on real server posts live in this browser only, like the demo's own. */
const SERVER_BOOKMARKS_KEY = 'server-bookmarks'

export function serverBookmarks(userId: string): string[] {
  return read<Record<string, string[]>>(SERVER_BOOKMARKS_KEY, {})[userId] ?? []
}

export async function toggleServerBookmark(postId: string, userId: string): Promise<boolean> {
  ensureDB()
  const all = read<Record<string, string[]>>(SERVER_BOOKMARKS_KEY, {})
  const mine = all[userId] ?? []
  const next = mine.includes(postId) ? mine.filter((id) => id !== postId) : [...mine, postId]
  all[userId] = next
  write(SERVER_BOOKMARKS_KEY, all)
  return next.includes(postId)
}

export async function toggleLocalBookmark(postId: string, userId: string): Promise<boolean> {
  const all = readStorePosts()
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
  const local = storePosts().filter((post) => post.bookmarkedBy?.includes(userId))
  const live = liveFeed.filter((post) => saved.has(post.id))
  return byNewest([...local, ...live])
}

// --- Polls, reports & discovery ----------------------------------------------

export async function votePoll(postId: string, optionId: string, userId: string): Promise<Post> {
  ensureDB()
  await delay(160)
  const all = readStorePosts()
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
  return searchablePosts()
    .filter((post) => canSeePost(post, viewerId))
    .filter((post) => post.content.toLowerCase().includes(q) ||
      post.feeling?.toLowerCase().includes(q) ||
      extractTags(post.content).some((tag) => tag.includes(q.replace(/^#/, ''))))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function getPostsByHashtag(tag: string, viewerId?: string): Post[] {
  const clean = tag.replace(/^#/, '').toLowerCase()
  return searchablePosts().filter((post) => canSeePost(post, viewerId)).filter((post) => extractTags(post.content).includes(clean))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/**
 * Trending hashtags, ranked by how much recent activity they carry: a post from
 * today counts double, engagement (reactions, comments, shares) adds weight, and
 * older posts fade. The number shown is the real post count.
 */
export function getTrendingTags(limit = 8, now = Date.now()): Array<{ tag: string; count: number }> {
  const scored = new Map<string, { count: number; score: number }>()

  searchablePosts().forEach((post) => {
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
