import { expect, test } from '@playwright/test'
import { createPost, openAs, unique } from './helpers'

test.describe('voice comments', () => {
  test('records a voice note and plays it back under the comment', async ({ page }) => {
    await openAs(page, 'u1')
    const text = unique('منشور تعليق صوتي')
    await createPost(page, text)

    const post = page.locator('[data-post-id]', { hasText: text }).first()
    await post.getByRole('button', { name: 'تعليق' }).click()
    await page.waitForTimeout(500)

    await post.getByRole('button', { name: 'تسجيل تعليق صوتي' }).click()
    await page.waitForTimeout(1500)
    await post.getByRole('button', { name: 'إيقاف التسجيل' }).click()
    await expect(post.getByRole('button', { name: 'حذف التسجيل' })).toBeVisible({ timeout: 10_000 })

    await post.getByLabel('اكتب تعليقًا').fill('ده تعليق صوتي')
    await post.getByRole('button', { name: 'إرسال التعليق' }).click()
    await page.waitForTimeout(1200)

    await expect(post.locator('[data-comment-audio]').first()).toBeVisible()
    const stored = await page.evaluate((postText) => {
      const posts = JSON.parse(localStorage.getItem('tawasol:posts') || '[]')
      const found = posts.find((item: { content: string }) => item.content === postText)
      const withAudio = found?.comments?.find((comment: { audio?: string }) => !!comment.audio)
      return withAudio ? { hasAudio: withAudio.audio.startsWith('data:audio'), seconds: withAudio.audioSeconds } : null
    }, text)
    expect(stored?.hasAudio).toBe(true)
    expect(stored?.seconds).toBeGreaterThan(0)
  })
})
