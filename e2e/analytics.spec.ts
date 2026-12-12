import { expect, test } from '@playwright/test'
import { createPost, openAs, unique } from './helpers'

test.describe('post analytics', () => {
  test('the owner sees views and interactions for their own post', async ({ page }) => {
    await openAs(page, 'u1')
    const text = unique('منشور تحليلات')
    await createPost(page, text)
    await page.waitForTimeout(1200)

    const post = page.locator('[data-post-id]', { hasText: text }).first()
    await post.getByRole('button', { name: 'خيارات المنشور' }).click()
    await page.getByRole('button', { name: 'تحليلات المنشور' }).click()
    await page.waitForTimeout(700)

    const dialog = page.locator('[role="dialog"]').last()
    await expect(dialog.getByText('مشاهدات', { exact: true })).toBeVisible()
    await expect(dialog.getByText('تفاعلات لكل مشاهدة', { exact: true })).toBeVisible()
    const views = await dialog.locator('[data-stat="مشاهدات"]').innerText()
    expect(Number(views.replace(/[^\d]/g, ''))).toBeGreaterThanOrEqual(1)
    await page.screenshot({ path: '/tmp/pw/analytics-dialog.png' })
  })

  test('the profile shows the owner summary card only for the owner', async ({ page }) => {
    await openAs(page, 'u1')
    await page.goto('#/profile/u1', { waitUntil: 'networkidle' })
    await page.waitForTimeout(1000)
    await expect(page.locator('[data-analytics-card]')).toBeVisible()

    await openAs(page, 'u5')
    await page.goto('#/profile/u1', { waitUntil: 'networkidle' })
    await page.waitForTimeout(1000)
    expect(await page.locator('[data-analytics-card]').count()).toBe(0)
  })
})
