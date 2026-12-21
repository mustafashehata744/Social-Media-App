import { pick } from '@/lib/lang'
import { delay, read } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { getApiToken } from '@/lib/api'
import { isServerMode } from './auth.service'
import * as local from './posts.local'
import * as server from './posts.server'
import * as api from './posts.api'
import type { Comment, Poll, Post, PostPrivacy, ReactionKind } from '@/types'
import type { PostsPage } from './posts.local'

/**
 * Where a post lives decides who handles it: Vynk's own server for a real
 * account, the course API for an account signed in with its token, and the
 * browser demo otherwise. Each of those lives in its own module
 * (`posts.server.ts`, `posts.api.ts`, `posts.local.ts`); this file only picks one.
 */
export type { PostsPage }

export const SERVER_POST_PREFIX = server.SERVER_POST_PREFIX
export const canSeePost = local.canSeePost
export const isCoursePost = api.isCoursePost
export const restoreCachedCoursePostData = api.restoreCachedCoursePostData

export const getLiveFeed = local.getLiveFeed
export const getVisiblePosts = local.getVisiblePosts
export const getPost = local.getPost
export const getHiddenPostIds = local.getHiddenPostIds
export const getHiddenCommentIds = local.getHiddenCommentIds
export const getPostsByGroup = local.getPostsByGroup
export const getPostsByAuthor = local.getPostsByAuthor
export const getBookmarkedPosts = local.getBookmarkedPosts
export const isBookmarked = local.isBookmarked
export const searchPosts = local.searchPosts
export const getPostsByHashtag = local.getPostsByHashtag
export const getTrendingTags = local.getTrendingTags

/** True when the active account signs in with the course API's own token. */
function routeApiMode(): boolean {
  const localSession = read<{ userId: string } | null>(KEYS.session, null)
  return !localSession && !!getApiToken()
}

export async function listPostsPage(viewerId: string | undefined, page = 1, limit = 10): Promise<PostsPage> {
  ensureDB()
  if (isServerMode()) {
    const pageOfServerPosts = await server.serverFeedPage(viewerId, page, limit)
    if (page !== 1) return pageOfServerPosts
    // The course feed rides along, exactly as it does in demo mode.
    const course = await api.fetchCoursePosts()
    const merged = local.mergeById(pageOfServerPosts.posts, course)
    local.setLiveFeed(merged)
    return { ...pageOfServerPosts, posts: merged }
  }
  if (routeApiMode()) return api.routeApiFeedPage(viewerId, page, limit)
  // The course feed rides along so the site is never empty, even for a demo account.
  const course = page === 1 ? await api.fetchCoursePosts() : []
  return local.localFeedPage(viewerId, page, limit, course)
}

export async function listPosts(viewerId?: string): Promise<Post[]> {
  const firstPage = await listPostsPage(viewerId, 1, 100)
  return firstPage.posts
}

/** Resolves a shared post by id, walking API pages when necessary. */
export async function findPostById(id: string): Promise<Post | undefined> {
  const known = local.getPost(id)
  if (known) return known
  if (server.isServerPostId(id)) return server.findServerPost(id)
  if (!getApiToken()) return undefined
  for (let page = 1; page <= 10; page += 1) {
    const result = await listPostsPage(undefined, page, 20)
    const found = result.posts.find((post) => post.id === id)
    if (found) return found
    if (!result.hasMore) break
  }
  return undefined
}

/** One account's posts for their profile page. On a real account this asks the server. */
export async function listPostsByAuthor(authorId: string, viewerId?: string): Promise<Post[]> {
  if (!isServerMode()) return local.getPostsByAuthor(authorId, viewerId)
  try {
    return await server.listServerPostsByAuthor(authorId, viewerId)
  } catch {
    return local.getPostsByAuthor(authorId, viewerId)
  }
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
  const list = images ?? []
  if (!content.trim() && list.length === 0 && !poll && !video) {
    throw new Error(pick('اكتب شيئًا أو أضف صورة قبل النشر', 'Write something or add a photo before posting'))
  }

  if (isServerMode()) {
    if (poll) throw new Error(pick('الاستطلاعات لسه مش على السيرفر. انشر بدون استطلاع.', 'Polls are not on the server yet. Post without one.'))
    if (video) throw new Error(pick('الفيديو لسه مش على السيرفر. انشر صورة أو نص دلوقتي.', 'Video is not on the server yet. Post a photo or text for now.'))
    if (groupId) throw new Error(pick('الجروبات لسه على النسخة التجريبية. انشر من الفيد الأساسي.', 'Groups are still on the demo version. Post from the main feed.'))
    const post = await server.createServerPost(authorId, content, list, privacy)
    local.notifyMentions(post.content, authorId, 'أشار إليك في منشور', '/feed')
    return post
  }

  if (routeApiMode()) {
    // The posts API contract has no poll field; polls are a local demo feature.
    // Refuse loudly instead of silently dropping the poll the user just wrote.
    if (poll) {
      throw new Error(pick(
        'الاستطلاعات غير متاحة أثناء الربط بالخادم حاليًا. انشر بدون استطلاع، أو جرّبها من حساب تجريبي محلي.',
        'Polls are not available while connected to the server yet. Publish without the poll, or try it from a local demo account.',
      ))
    }
    const post = await api.createRoutePost(authorId, content, list, feeling)
    local.notifyMentions(post.content, authorId, 'أشار إليك في منشور', '/feed')
    return post
  }

  return local.createLocalPost(authorId, content, list, feeling, poll, privacy, video, groupId)
}

export async function updatePost(postId: string, authorId: string, patch: { content: string; images: string[] }): Promise<Post> {
  ensureDB()
  if (server.isServerPostId(postId)) return server.updateServerPost(postId, authorId, patch)
  return local.updateLocalPost(postId, authorId, patch)
}

export async function hidePost(postId: string, userId: string): Promise<void> {
  return local.hidePost(postId, userId)
}

export async function unhidePost(postId: string, userId: string): Promise<void> {
  return local.unhidePost(postId, userId)
}

export async function hideComment(commentId: string, userId: string): Promise<void> {
  return local.hideComment(commentId, userId)
}

export async function updateComment(postId: string, commentId: string, authorId: string, content: string): Promise<Comment> {
  return local.updateLocalComment(postId, commentId, authorId, content)
}

export async function deleteComment(postId: string, commentId: string, authorId: string): Promise<void> {
  ensureDB()
  if (server.isServerPostId(postId)) return server.deleteServerComment(postId, commentId)
  return local.deleteLocalComment(postId, commentId, authorId)
}

export async function setReaction(postId: string, userId: string, reaction: ReactionKind | null): Promise<Post> {
  ensureDB()
  if (server.isServerPostId(postId)) return server.setServerReaction(postId, userId, reaction)
  return local.setLocalReaction(postId, userId, reaction)
}

export async function toggleLike(postId: string, userId: string): Promise<Post> {
  const post = local.getPost(postId)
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
  if (server.isServerPostId(postId)) {
    if (audio) throw new Error(pick('التعليقات الصوتية لسه على النسخة التجريبية.', 'Voice comments are still on the demo version.'))
    return server.addServerComment(postId, authorId, content, parentId)
  }
  return local.addLocalComment(postId, authorId, content, audio, parentId)
}

export async function toggleCommentLike(postId: string, commentId: string, userId: string): Promise<void> {
  ensureDB()
  // Server comments have no like button yet; the demo's own do.
  if (server.isServerPostId(postId)) return
  return local.toggleLocalCommentLike(postId, commentId, userId)
}

export async function sharePost(postId: string, userId: string): Promise<Post> {
  ensureDB()
  if (server.isServerPostId(postId)) {
    const known = local.getLiveFeed().find((post) => post.id === postId)
    if (!known) throw new Error(pick('المنشور غير موجود', 'Post not found'))
    return known
  }
  return local.shareLocalPost(postId, userId)
}

export async function deletePost(postId: string, authorId: string): Promise<void> {
  ensureDB()
  if (server.isServerPostId(postId)) return server.deleteServerPost(postId)

  await delay(300)
  const post = local.findStorePost(postId)
  if (post) {
    if (post.authorId !== authorId) throw new Error(pick('لا تملك صلاحية حذف هذا المنشور', 'You are not allowed to delete this post'))
    if (post.source === 'api' && getApiToken()) await api.deleteRoutePost(postId)
    local.removeStorePost(postId)
    return
  }

  if (getApiToken()) {
    await api.deleteRoutePost(postId)
    local.markDeletedPost(postId)
    return
  }
  throw new Error(pick('لا تملك صلاحية حذف هذا المنشور', 'You are not allowed to delete this post'))
}

export async function toggleBookmark(postId: string, userId: string): Promise<boolean> {
  ensureDB()
  if (server.isServerPostId(postId)) return local.toggleServerBookmark(postId, userId)
  return local.toggleLocalBookmark(postId, userId)
}

export async function votePoll(postId: string, optionId: string, userId: string): Promise<Post> {
  return local.votePoll(postId, optionId, userId)
}

export async function reportPost(postId: string, reporterId: string, reason: string): Promise<void> {
  return local.reportPost(postId, reporterId, reason)
}
