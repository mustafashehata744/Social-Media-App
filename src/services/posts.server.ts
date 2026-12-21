import { pick } from '@/lib/lang'
import { cacheApiUsers } from './users.service'
import {
  ensureHostedImage, serverAddComment, serverByAuthor, serverComments, serverCreatePost, serverDeleteComment,
  serverDeletePost, serverFeed, serverGroupFeed, serverOnePost, serverReact, serverUpdatePost,
  type ServerCommentRow, type ServerPostRow,
} from './serverData'
import { byNewest, getLiveFeed, mergeById, setLiveFeed, type PostsPage } from './posts.local'
import { SERVER_COMMENT_PREFIX, SERVER_POST_PREFIX } from '@/lib/serverIds'
import type { Comment, Post, PostPrivacy, ReactionKind, User } from '@/types'

/**
 * Posts that live on Vynk's own server (Supabase), read and written as the
 * signed-in account. Row-level security decides what each account may touch; this
 * module only maps the rows to the app's shapes and keeps the live feed in step.
 */
export { SERVER_COMMENT_PREFIX, SERVER_POST_PREFIX }

export function isServerPostId(id: string): boolean {
  return id.startsWith(SERVER_POST_PREFIX)
}

export function serverUuid(id: string): string {
  return id.startsWith(SERVER_POST_PREFIX) ? id.slice(SERVER_POST_PREFIX.length) : id
}

export function commentUuid(id: string): string {
  return id.startsWith(SERVER_COMMENT_PREFIX) ? id.slice(SERVER_COMMENT_PREFIX.length) : id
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

let serverCursor: string | null = null

/** Loads one page of the real server feed, with its comments. */
export async function serverFeedPage(viewerId: string | undefined, page: number, limit: number): Promise<PostsPage> {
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
  setLiveFeed(mergeById(getLiveFeed(), posts))
  return { posts, hasMore: rows.length === limit, nextPage: rows.length === limit ? page + 1 : null }
}

/** Resolves one server post by id, with its comments. */
export async function findServerPost(id: string, viewerId?: string): Promise<Post | undefined> {
  try {
    const row = await serverOnePost(serverUuid(id))
    if (!row) return undefined
    const post = mapServerPost(row, viewerId)
    const rows = await serverComments(serverUuid(id))
    cacheCommentAuthors(rows)
    post.comments = rows.map(mapServerComment)
    post.commentsCount = post.comments.length
    setLiveFeed(mergeById(getLiveFeed(), [post]))
    return post
  } catch {
    return undefined
  }
}

/** One account's server posts for their profile page. */
export async function listServerPostsByAuthor(authorId: string, viewerId?: string): Promise<Post[]> {
  const rows = await serverByAuthor(authorId)
  const posts = rows.map((row) => mapServerPost(row, viewerId))
  cacheApiUsers(rows.map(serverAuthor))
  setLiveFeed(mergeById(getLiveFeed(), posts))
  return byNewest(posts)
}

export async function createServerPost(
  authorId: string,
  content: string,
  images: string[],
  privacy: PostPrivacy,
  groupId?: string,
): Promise<Post> {
  const imageUrls: string[] = []
  for (const image of images) imageUrls.push(await ensureHostedImage(image, 'posts'))
  const audience: 'public' | 'friends' | 'self' = privacy === 'only-me' ? 'self' : privacy === 'friends' ? 'friends' : 'public'
  const id = await serverCreatePost({ body: content, imageUrls, audience, groupId })
  const row = await serverOnePost(id)
  if (!row) throw new Error(pick('المنشور اتنشر بس مش قادر أقراه. حدّث الصفحة.', 'Your post was saved but could not be read back. Refresh the page.'))
  const post = mapServerPost(row, authorId)
  cacheApiUsers([serverAuthor(row)])
  setLiveFeed(mergeById([post], getLiveFeed()))
  return post
}

export async function updateServerPost(
  postId: string,
  authorId: string,
  patch: { content: string; images: string[] },
): Promise<Post> {
  if (!patch.content.trim() && patch.images.length === 0) throw new Error(pick('أضف نصًا أو صورة قبل حفظ التعديلات', 'Add text or a photo before saving'))
  const imageUrls: string[] = []
  for (const image of patch.images) imageUrls.push(await ensureHostedImage(image, 'posts'))
  await serverUpdatePost(serverUuid(postId), { body: patch.content, imageUrls })
  const row = await serverOnePost(serverUuid(postId))
  if (!row) throw new Error(pick('مش قادر أقرا المنشور بعد التعديل.', 'Could not read the post after editing.'))
  const updated = mapServerPost(row, authorId)
  setLiveFeed(mergeById(getLiveFeed(), [updated]))
  return updated
}

/** One group's posts, with their comments, for the group page. */
export async function listServerGroupPosts(groupId: string, viewerId?: string): Promise<Post[]> {
  const rows = await serverGroupFeed(groupId)
  const posts = rows.map((row) => mapServerPost(row, viewerId))
  cacheApiUsers(rows.map(serverAuthor))
  await Promise.all(posts.map(async (post) => {
    try {
      const rowsForPost = await serverComments(serverUuid(post.id))
      cacheCommentAuthors(rowsForPost)
      post.comments = rowsForPost.map(mapServerComment)
      post.commentsCount = post.comments.length
    } catch {
      // A post whose comments failed still shows.
    }
  }))
  setLiveFeed(mergeById(getLiveFeed(), posts))
  return byNewest(posts)
}

export async function setServerReaction(postId: string, userId: string, reaction: ReactionKind | null): Promise<Post> {
  await serverReact(serverUuid(postId), reaction)
  const row = await serverOnePost(serverUuid(postId))
  if (!row) throw new Error(pick('المنشور غير موجود', 'Post not found'))
  const post = mapServerPost(row, userId)
  const known = getLiveFeed().find((item) => item.id === postId)
  if (known) post.comments = known.comments
  setLiveFeed(mergeById(getLiveFeed(), [post]))
  return post
}

export async function addServerComment(
  postId: string,
  authorId: string,
  content: string,
  parentId?: string,
): Promise<Comment> {
  await serverAddComment(serverUuid(postId), content, parentId ? commentUuid(parentId) : undefined)
  const rows = await serverComments(serverUuid(postId))
  cacheCommentAuthors(rows)
  const mapped = rows.map(mapServerComment)
  const post = getLiveFeed().find((item) => item.id === postId)
  if (post) {
    post.comments = mapped
    post.commentsCount = mapped.length
    setLiveFeed(mergeById(getLiveFeed(), [post]))
  }
  const mine = [...mapped].reverse().find((comment) => comment.authorId === authorId && comment.content === content.trim())
  return mine ?? {
    id: SERVER_COMMENT_PREFIX + Date.now().toString(36), postId, parentId, authorId,
    content: content.trim(), createdAt: new Date().toISOString(), likes: [],
  }
}

export async function deleteServerComment(postId: string, commentId: string): Promise<void> {
  await serverDeleteComment(commentUuid(commentId))
  const rows = await serverComments(serverUuid(postId))
  const post = getLiveFeed().find((item) => item.id === postId)
  if (post) {
    post.comments = rows.map(mapServerComment)
    post.commentsCount = post.comments.length
    setLiveFeed(mergeById(getLiveFeed(), [post]))
  }
}

export async function deleteServerPost(postId: string): Promise<void> {
  await serverDeletePost(serverUuid(postId))
  setLiveFeed(getLiveFeed().filter((post) => post.id !== postId))
}
