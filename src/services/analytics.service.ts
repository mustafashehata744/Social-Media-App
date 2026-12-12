import { read, write } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { getPostsByAuthor } from './posts.service'
import type { Post, PostView } from '@/types'

function views(): PostView[] {
  ensureDB()
  return read<PostView[]>(KEYS.postViews, [])
}

/** Records one view per account per post; repeat renders do not inflate the number. */
export function recordView(postId: string, userId: string): void {
  const all = views()
  if (all.some((view) => view.postId === postId && view.userId === userId)) return
  write(KEYS.postViews, [...all, { postId, userId, at: new Date().toISOString() }])
}

export interface PostStats {
  views: number
  reactions: number
  comments: number
  shares: number
  /** Interactions divided by unique views; null while nobody has seen the post. */
  interactionsPerView: number | null
}

export function getPostStats(post: Post): PostStats {
  const viewCount = views().filter((view) => view.postId === post.id).length
  const reactions = Object.keys(post.reactions ?? {}).length || post.likes.length
  const comments = post.comments.length
  const shares = post.shares
  const interactions = reactions + comments + shares
  return {
    views: viewCount,
    reactions,
    comments,
    shares,
    interactionsPerView: viewCount === 0 ? null : Math.round((interactions / viewCount) * 10) / 10,
  }
}

export interface AnalyticsSummary {
  posts: number
  views: number
  reactions: number
  comments: number
  shares: number
  interactionsPerView: number | null
  top: Array<{ post: Post; stats: PostStats }>
}

/** Aggregates the owner's own posts only; nobody else can read these numbers. */
export function getUserAnalytics(userId: string): AnalyticsSummary {
  const posts = getPostsByAuthor(userId, userId)
  const rows = posts.map((post) => ({ post, stats: getPostStats(post) }))
  const total = (pick: (stats: PostStats) => number) => rows.reduce((sum, row) => sum + pick(row.stats), 0)
  const viewsTotal = total((stats) => stats.views)
  const interactions = total((stats) => stats.reactions) + total((stats) => stats.comments) + total((stats) => stats.shares)
  return {
    posts: posts.length,
    views: viewsTotal,
    reactions: total((stats) => stats.reactions),
    comments: total((stats) => stats.comments),
    shares: total((stats) => stats.shares),
    interactionsPerView: viewsTotal === 0 ? null : Math.round((interactions / viewsTotal) * 10) / 10,
    top: rows.sort((a, b) => b.stats.views - a.stats.views).slice(0, 5),
  }
}
