import { pick } from '@/lib/lang'
import { delay, read, uid, write } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { createPost } from './posts.service'
import type { Post, PostDraft, ScheduledPost } from '@/types'

/**
 * Drafts and scheduled posts.
 *
 * There is no server, so a scheduled post is published by the app itself: the
 * scheduler in `useScheduler` checks while the app is open. The UI says this
 * plainly instead of promising background delivery.
 */

function drafts(): PostDraft[] {
  ensureDB()
  return read<PostDraft[]>(KEYS.postDrafts, [])
}

function scheduled(): ScheduledPost[] {
  ensureDB()
  return read<ScheduledPost[]>(KEYS.scheduledPosts, [])
}

export interface ComposerInput {
  content: string
  images: string[]
  feeling?: string
}

export function listPostDrafts(userId: string): PostDraft[] {
  return drafts()
    .filter((draft) => draft.authorId === userId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function savePostDraft(userId: string, input: ComposerInput & { id?: string }): Promise<PostDraft> {
  if (!input.content.trim() && input.images.length === 0) {
    throw new Error(pick('اكتب شيئًا أو أضف صورة قبل الحفظ', 'Write something or add a photo first'))
  }
  await delay(120)
  const all = drafts()
  const existing = input.id ? all.find((draft) => draft.id === input.id && draft.authorId === userId) : undefined
  const draft: PostDraft = {
    id: existing?.id ?? uid('draft'),
    authorId: userId,
    content: input.content.trim(),
    images: input.images,
    feeling: input.feeling,
    updatedAt: new Date().toISOString(),
  }
  write(KEYS.postDrafts, existing
    ? all.map((item) => (item.id === draft.id ? draft : item))
    : [draft, ...all])
  return draft
}

export async function deletePostDraft(userId: string, draftId: string): Promise<void> {
  await delay(80)
  write(KEYS.postDrafts, drafts().filter((draft) => !(draft.id === draftId && draft.authorId === userId)))
}

export function listScheduled(userId: string): ScheduledPost[] {
  return scheduled()
    .filter((item) => item.authorId === userId)
    .sort((a, b) => b.publishAt.localeCompare(a.publishAt))
}

export async function schedulePost(
  userId: string,
  input: ComposerInput & { publishAt: string },
): Promise<ScheduledPost> {
  if (!input.content.trim() && input.images.length === 0) {
    throw new Error(pick('اكتب شيئًا أو أضف صورة قبل الجدولة', 'Write something or add a photo first'))
  }
  const when = new Date(input.publishAt)
  if (Number.isNaN(when.getTime())) throw new Error(pick('اختار وقتًا صحيحًا', 'Pick a valid time'))
  if (when.getTime() <= Date.now()) throw new Error(pick('الوقت لازم يكون في المستقبل', 'The time must be in the future'))

  await delay(120)
  const post: ScheduledPost = {
    id: uid('sched'),
    authorId: userId,
    content: input.content.trim(),
    images: input.images,
    feeling: input.feeling,
    publishAt: when.toISOString(),
    status: 'scheduled',
    createdAt: new Date().toISOString(),
  }
  write(KEYS.scheduledPosts, [post, ...scheduled()])
  return post
}

export async function cancelScheduled(userId: string, id: string): Promise<void> {
  await delay(80)
  write(KEYS.scheduledPosts, scheduled().map((item) =>
    item.id === id && item.authorId === userId ? { ...item, status: 'canceled' as const } : item))
}

export async function deleteScheduled(userId: string, id: string): Promise<void> {
  await delay(80)
  write(KEYS.scheduledPosts, scheduled().filter((item) => !(item.id === id && item.authorId === userId)))
}

async function publish(item: ScheduledPost): Promise<Post> {
  const post = await createPost(item.authorId, item.content, item.images, item.feeling)
  write(KEYS.scheduledPosts, scheduled().map((entry) =>
    entry.id === item.id
      ? { ...entry, status: 'published' as const, publishedPostId: post.id }
      : entry))
  return post
}

export async function publishScheduledNow(userId: string, id: string): Promise<Post> {
  const item = scheduled().find((entry) => entry.id === id && entry.authorId === userId && entry.status === 'scheduled')
  if (!item) throw new Error(pick('المنشور المجدول غير موجود', 'Scheduled post not found'))
  return publish(item)
}

/** Publishes everything that is due. Called by the app while it is open. */
export async function publishDueScheduled(userId: string, now = Date.now()): Promise<Post[]> {
  const due = scheduled().filter((item) =>
    item.authorId === userId &&
    item.status === 'scheduled' &&
    new Date(item.publishAt).getTime() <= now)

  const published: Post[] = []
  for (const item of due) {
    try {
      published.push(await publish(item))
    } catch {
      // Leave it scheduled and try again on the next tick.
      break
    }
  }
  return published
}
