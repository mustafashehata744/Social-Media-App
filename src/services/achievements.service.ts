import { read } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { getFriends, getUser } from './users.service'
import type { Post, Story } from '@/types'

export interface Achievement {
  id: string
  titleAr: string
  titleEn: string
  detailAr: string
  detailEn: string
  earned: boolean
  progress: number
  target: number
}

/**
 * Achievements are computed from what the account actually did, every time.
 * Nothing is stored, so nothing can be awarded that the data does not support.
 */
export function getAchievements(userId: string): Achievement[] {
  ensureDB()
  const user = getUser(userId)
  const posts = read<Post[]>(KEYS.posts, []).filter((post) => post.authorId === userId)
  const stories = read<Story[]>(KEYS.stories, []).filter((story) => story.authorId === userId)
  const comments = read<Post[]>(KEYS.posts, [])
    .flatMap((post) => post.comments)
    .filter((comment) => comment.authorId === userId)
  const reactionsReceived = posts.reduce((sum, post) => sum + post.likes.length, 0)
  const friends = getFriends(userId).length

  const make = (
    id: string, titleAr: string, titleEn: string, detailAr: string, detailEn: string,
    progress: number, target: number,
  ): Achievement => ({
    id, titleAr, titleEn, detailAr, detailEn,
    earned: progress >= target,
    progress: Math.min(progress, target),
    target,
  })

  return [
    make('first-post', 'أول منشور', 'First post', 'شارك أول منشور على تواصل', 'Share your first post on Tawasol', posts.length, 1),
    make('ten-posts', 'كاتب منتظم', 'Regular writer', '١٠ منشورات', '10 posts', posts.length, 10),
    make('reactions-25', 'محبوب', 'Well liked', '٢٥ تفاعل على منشوراتك', '25 reactions on your posts', reactionsReceived, 25),
    make('friends-5', 'اجتماعي', 'Social', '٥ أصدقاء', '5 friends', friends, 5),
    make('storyteller', 'حكّاء', 'Storyteller', '٣ قصص', '3 stories', stories.length, 3),
    make('commenter', 'متفاعل', 'Conversationalist', '١٠ تعليقات', '10 comments', comments.length, 10),
    make('complete-profile', 'بروفايل مكتمل', 'Complete profile', 'صورة ونبذة ومدينة وعمل',
      'Photo, bio, city and work',
      [user?.avatar, user?.bio, user?.location, user?.work].filter(Boolean).length, 4),
    make('verified', 'موثّق', 'Verified', 'حساب موثّق من الإدارة', 'Verified by the team', user?.verified ? 1 : 0, 1),
  ]
}

export interface Memory {
  post: Post
  /** How long ago, in whole years (0 when it is months back). */
  yearsAgo: number
  labelAr: string
  labelEn: string
}

/**
 * "On this day": the account's own posts from the same day in an earlier month
 * or year. Nothing is invented — if there is nothing, the list is empty.
 */
export function getMemories(userId: string, now = new Date()): Memory[] {
  ensureDB()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()

  return read<Post[]>(KEYS.posts, [])
    .filter((post) => post.authorId === userId)
    .filter((post) => new Date(post.createdAt).getTime() < startOfToday)
    .filter((post) => new Date(post.createdAt).getDate() === now.getDate())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((post) => {
      const created = new Date(post.createdAt)
      const months = (now.getFullYear() - created.getFullYear()) * 12 + (now.getMonth() - created.getMonth())
      const yearsAgo = Math.floor(months / 12)
      return {
        post,
        yearsAgo,
        labelAr: yearsAgo >= 2 ? `من ${yearsAgo} سنين` : yearsAgo === 1 ? 'من سنة' : `من ${months} شهر`,
        labelEn: yearsAgo >= 2 ? `${yearsAgo} years ago` : yearsAgo === 1 ? 'A year ago' : `${months} months ago`,
      }
    })
}
