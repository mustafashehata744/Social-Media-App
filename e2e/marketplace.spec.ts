import { expect, test } from '@playwright/test'
import { openAs, unique } from './helpers'

test.describe('marketplace', () => {
  test('lists an item, sees it in the market and marks it sold', async ({ page }) => {
    await openAs(page, 'u1')
    await page.goto('#/marketplace', { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)

    expect(await page.locator('[data-market-item]').count()).toBeGreaterThan(1)

    const title = unique('دراجة للبيع')
    await page.getByRole('button', { name: 'أضف إعلان' }).click()
    await page.locator('#listing-title').fill(title)
    await page.locator('#listing-price').fill('1250')
    await page.locator('#listing-description').fill('استعمال خفيف ومحفوظة في البيت')
    await page.getByRole('button', { name: 'انشر الإعلان' }).click()
    await page.waitForTimeout(1200)

    const card = page.locator('[data-market-item]').filter({ hasText: title }).first()
    await expect(card).toBeVisible()
    await expect(card.getByText('متاح')).toBeVisible()
    await expect(card).toContainText('ج.م')

    await card.getByRole('button', { name: 'تم البيع' }).click()
    await page.waitForTimeout(1000)
    await expect(page.locator('[data-market-item]').filter({ hasText: title }).first().getByText('مباع')).toBeVisible()

    const stored = await page.evaluate((text) => {
      const items = JSON.parse(localStorage.getItem('tawasol:marketplace-items') || '[]')
      return items.find((item: { title: string }) => item.title === text)
    }, title)
    expect(stored.status).toBe('sold')
    expect(stored.price).toBe(1250)
  })

  test('search and category filters narrow the board', async ({ page }) => {
    await openAs(page, 'u1')
    await page.goto('#/marketplace', { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)

    await page.getByLabel('ابحث في السوق').fill('لابتوب')
    await page.waitForTimeout(600)
    const titles = await page.locator('[data-market-item]').allInnerTexts()
    expect(titles.length).toBeGreaterThan(0)
    expect(titles.every((text) => text.includes('لابتوب'))).toBe(true)

    await page.getByLabel('ابحث في السوق').fill('')
    await page.getByRole('button', { name: 'أثاث', exact: true }).click()
    await page.waitForTimeout(600)
    const furniture = await page.locator('[data-market-item]').allInnerTexts()
    expect(furniture.every((text) => text.includes('أثاث'))).toBe(true)
  })
})
