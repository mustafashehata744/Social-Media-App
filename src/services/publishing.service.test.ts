import { beforeEach, describe, expect, it } from 'vitest'
import { resetDB } from './db'
import {
  cancelScheduled, deletePostDraft, listPostDrafts, listScheduled, publishDueScheduled,
  publishScheduledNow, savePostDraft, schedulePost,
} from './publishing.service'
import { getPost } from './posts.service'

beforeEach(() => {
  localStorage.clear()
  resetDB()
})

describe('drafts', () => {
  it('saves, updates and deletes a draft', async () => {
    const draft = await savePostDraft('u1', { content: 'مسودة أولى', images: [] })
    expect(listPostDrafts('u1')).toHaveLength(1)

    await savePostDraft('u1', { id: draft.id, content: 'مسودة معدّلة', images: [] })
    expect(listPostDrafts('u1')[0].content).toBe('مسودة معدّلة')

    await deletePostDraft('u1', draft.id)
    expect(listPostDrafts('u1')).toHaveLength(0)
  })

  it('rejects an empty draft and keeps users apart', async () => {
    await expect(savePostDraft('u1', { content: '   ', images: [] })).rejects.toThrow()
    await savePostDraft('u1', { content: 'ليا أنا', images: [] })
    expect(listPostDrafts('u2')).toHaveLength(0)
  })
})

describe('scheduled posts', () => {
  it('schedules a future post and rejects a past time', async () => {
    const when = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    const scheduled = await schedulePost('u1', { content: 'هينشر بعد ساعة', images: [], publishAt: when })

    expect(scheduled.status).toBe('scheduled')
    expect(listScheduled('u1')).toHaveLength(1)

    await expect(schedulePost('u1', {
      content: 'وقت قديم',
      images: [],
      publishAt: new Date(Date.now() - 60_000).toISOString(),
    })).rejects.toThrow()
  })

  it('publishes what is due and leaves the future alone', async () => {
    const soon = await schedulePost('u1', {
      content: 'جاهز للنشر',
      images: [],
      publishAt: new Date(Date.now() + 1000).toISOString(),
    })
    await schedulePost('u1', {
      content: 'لسه بدري',
      images: [],
      publishAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
    })

    const published = await publishDueScheduled('u1', Date.now() + 5000)

    expect(published).toHaveLength(1)
    expect(published[0].content).toBe('جاهز للنشر')
    expect(getPost(published[0].id)).toBeTruthy()
    expect(listScheduled('u1').find((item) => item.id === soon.id)?.status).toBe('published')

    const stillWaiting = listScheduled('u1').filter((item) => item.status === 'scheduled')
    expect(stillWaiting).toHaveLength(1)
  })

  it('publishes nothing twice', async () => {
    await schedulePost('u1', { content: 'مرة واحدة', images: [], publishAt: new Date(Date.now() + 1000).toISOString() })
    await publishDueScheduled('u1', Date.now() + 5000)
    const again = await publishDueScheduled('u1', Date.now() + 9000)
    expect(again).toHaveLength(0)
  })

  it('cancels a scheduled post so it can no longer be published', async () => {
    const item = await schedulePost('u1', { content: 'ملغي', images: [], publishAt: new Date(Date.now() + 60_000).toISOString() })
    await cancelScheduled('u1', item.id)

    expect(listScheduled('u1')[0].status).toBe('canceled')
    await expect(publishScheduledNow('u1', item.id)).rejects.toThrow()
  })

  it('publishes a scheduled post on demand', async () => {
    const item = await schedulePost('u1', { content: 'انشرني دلوقتي', images: [], publishAt: new Date(Date.now() + 60_000).toISOString() })
    const post = await publishScheduledNow('u1', item.id)
    expect(post.content).toBe('انشرني دلوقتي')
    expect(listScheduled('u1')[0].publishedPostId).toBe(post.id)
  })
})
