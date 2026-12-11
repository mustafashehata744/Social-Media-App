import { pick } from '@/lib/lang'
import { read, write } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { getVerification } from './moderation.service'
import type { Post, Story, User } from '@/types'

/**
 * Export and account deletion.
 *
 * The export is a real JSON file built from what this account owns. Deletion
 * removes that account's data only: its own posts, stories and collections, the
 * comments it left on other people's posts, its requests, follows, settings and
 * credentials. Nobody else's posts are touched.
 */

export interface UserExport {
  exportedAt: string
  account: User | null
  posts: Post[]
  stories: Story[]
  collections: Array<{ name: string; postIds: string[] }>
  drafts: unknown[]
  scheduled: unknown[]
  settings: unknown
  notifications: unknown[]
  friends: string[]
  following: string[]
  followers: string[]
  verification: unknown
}

export function buildExport(userId: string): UserExport {
  ensureDB()
  const users = read<User[]>(KEYS.users, [])
  const account = users.find((user) => user.id === userId) ?? null
  const posts = read<Post[]>(KEYS.posts, []).filter((post) => post.authorId === userId)
  const stories = read<Story[]>(KEYS.stories, []).filter((story) => story.authorId === userId)
  const collections = read<Array<{ userId: string; name: string; postIds: string[] }>>(KEYS.collections, [])
    .filter((collection) => collection.userId === userId)
    .map((collection) => ({ name: collection.name, postIds: collection.postIds }))
  const requests = read<Array<{ fromId: string; toId: string; status: string }>>(KEYS.requests, [])
  const follows = read<Record<string, string[]>>(KEYS.follows, {})

  return {
    exportedAt: new Date().toISOString(),
    account,
    posts,
    stories,
    collections,
    drafts: read<Array<{ authorId: string }>>(KEYS.postDrafts, []).filter((draft) => draft.authorId === userId),
    scheduled: read<Array<{ authorId: string }>>(KEYS.scheduledPosts, []).filter((item) => item.authorId === userId),
    settings: read<Record<string, unknown>>(KEYS.settings, {})[userId] ?? null,
    notifications: read<Array<{ userId: string }>>(KEYS.notifications, []).filter((item) => item.userId === userId),
    friends: requests
      .filter((request) => request.status === 'accepted')
      .flatMap((request) => (request.fromId === userId ? [request.toId] : request.toId === userId ? [request.fromId] : [])),
    following: follows[userId] ?? [],
    followers: Object.entries(follows).filter(([, ids]) => ids.includes(userId)).map(([id]) => id),
    verification: getVerification(userId) ?? null,
  }
}

export function exportFileName(userId: string): string {
  const stamp = new Date().toISOString().slice(0, 10)
  return `tawasol-export-${userId}-${stamp}.json`
}

export function exportUserData(userId: string): { fileName: string; json: string } {
  return { fileName: exportFileName(userId), json: JSON.stringify(buildExport(userId), null, 2) }
}

/** Deletes the account's own data. Returns how many posts were removed. */
export function deleteAccount(userId: string): { removedPosts: number } {
  ensureDB()

  const posts = read<Post[]>(KEYS.posts, [])
  const ownPosts = posts.filter((post) => post.authorId === userId)
  write(KEYS.posts, posts
    .filter((post) => post.authorId !== userId)
    .map((post) => ({
      ...post,
      comments: post.comments.filter((comment) => comment.authorId !== userId),
      commentsCount: post.comments.filter((comment) => comment.authorId !== userId).length,
    })))

  write(KEYS.stories, read<Story[]>(KEYS.stories, []).filter((story) => story.authorId !== userId))
  write(KEYS.collections, read<Array<{ userId: string }>>(KEYS.collections, []).filter((item) => item.userId !== userId))
  write(KEYS.postDrafts, read<Array<{ authorId: string }>>(KEYS.postDrafts, []).filter((item) => item.authorId !== userId))
  write(KEYS.scheduledPosts, read<Array<{ authorId: string }>>(KEYS.scheduledPosts, []).filter((item) => item.authorId !== userId))
  write(KEYS.requests, read<Array<{ fromId: string; toId: string }>>(KEYS.requests, [])
    .filter((request) => request.fromId !== userId && request.toId !== userId))
  write(KEYS.notifications, read<Array<{ userId: string; actorId?: string }>>(KEYS.notifications, [])
    .filter((item) => item.userId !== userId && item.actorId !== userId))

  const follows = read<Record<string, string[]>>(KEYS.follows, {})
  delete follows[userId]
  Object.keys(follows).forEach((key) => { follows[key] = follows[key].filter((id) => id !== userId) })
  write(KEYS.follows, follows)

  for (const key of [KEYS.mutes, KEYS.blocks, KEYS.hiddenPosts, KEYS.hiddenComments, KEYS.reactionOverrides] as const) {
    const map = read<Record<string, unknown>>(key, {})
    delete map[userId]
    write(key, map)
  }

  const settings = read<Record<string, unknown>>(KEYS.settings, {})
  delete settings[userId]
  write(KEYS.settings, settings)

  write(KEYS.credentials, read<Array<{ userId: string }>>(KEYS.credentials, []).filter((item) => item.userId !== userId))
  write(KEYS.users, read<User[]>(KEYS.users, []).filter((user) => user.id !== userId))
  write(KEYS.reports, read<Array<{ reporterId: string; targetId: string }>>(KEYS.reports, [])
    .filter((report) => report.reporterId !== userId && report.targetId !== userId))
  write(KEYS.verificationRequests, read<Array<{ userId: string }>>(KEYS.verificationRequests, [])
    .filter((item) => item.userId !== userId))
  write(KEYS.searchHistory, [])
  write(KEYS.drafts, {})

  return { removedPosts: ownPosts.length }
}

export function deletionSummary(): string {
  return pick(
    'هيتحذف حسابك ومنشوراتك وقصصك ومجموعاتك ومسوداتك وتعليقاتك على منشورات الآخرين. منشورات الآخرين مش هتتمسح.',
    'Your account, posts, stories, collections, drafts and your comments on other posts are removed. Other people’s posts stay.',
  )
}
