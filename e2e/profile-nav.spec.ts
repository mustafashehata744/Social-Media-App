import { expect, test } from '@playwright/test'
import { createPost, openAs } from './helpers'

/**
 * A tap on an author must open that profile in place. The exported site can only
 * ship the profile pages it knows at build time, so the id travels in the query
 * and the client router swaps the screen: no reload, no loading page.
 */
test('an author avatar and name open the profile without reloading the page', async ({ page }) => {
  await openAs(page, 'u1', 'feed/')
  const text = await createPost(page, `بروفايل من الكارت ${Date.now().toString(36)}`)

  const card = page.locator('[data-post-id]', { hasText: text }).first()
  await expect(card).toBeVisible()

  // Survives a client-side route change and dies with the document, so it tells
  // a real in-place navigation from a reload. The observer counts any loading
  // spinner that appears during the tap, which is the "loading screen" to avoid.
  await page.evaluate(() => {
    const state = window as unknown as { __vynkAlive?: string; __spinners?: number }
    state.__vynkAlive = 'yes'
    state.__spinners = 0
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of Array.from(record.addedNodes)) {
          if (node instanceof Element && (node.matches('.animate-spin') || node.querySelector('.animate-spin'))) {
            state.__spinners = (state.__spinners ?? 0) + 1
          }
        }
      }
    }).observe(document.body, { childList: true, subtree: true })
  })

  await card.locator('a').first().click()
  await expect(page).toHaveURL(/\/profile\/\?id=u1$/)
  await expect(page.getByRole('heading', { name: 'أحمد محمد' }).first()).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __vynkAlive?: string }).__vynkAlive)).toBe('yes')
  expect(await page.evaluate(() => (window as unknown as { __spinners?: number }).__spinners)).toBe(0)

  await page.goBack()
  await expect(card).toBeVisible()
  await page.evaluate(() => { (window as unknown as { __vynkAlive?: string }).__vynkAlive = 'yes' })

  await card.getByRole('link', { name: 'أحمد محمد' }).last().click()
  await expect(page).toHaveURL(/\/profile\/\?id=u1$/)
  await expect(page.getByRole('heading', { name: 'أحمد محمد' }).first()).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __vynkAlive?: string }).__vynkAlive)).toBe('yes')
})

/** A deep link to the old path form still opens the same profile. */
test('a profile link on the old path still opens that profile', async ({ page }) => {
  await openAs(page, 'u1', 'profile/u5/')

  await expect(page.getByRole('heading', { name: 'يوسف القحطاني' }).first()).toBeVisible()
})

/** A 404-page deep link must not leave its route params behind for the next profile. */
test('opening a profile after a deep link shows the profile that was tapped', async ({ page }) => {
  await openAs(page, 'u1', 'profile/u5/')
  await expect(page.getByRole('heading', { name: 'يوسف القحطاني' }).first()).toBeVisible()

  await page.getByRole('link', { name: 'الرئيسية' }).first().click()
  const text = await createPost(page, `بعد الديب لينك ${Date.now().toString(36)}`)
  const card = page.locator('[data-post-id]', { hasText: text }).first()
  await card.locator('a').first().click()

  await expect(page).toHaveURL(/\/profile\/\?id=u1$/)
  await expect(page.getByRole('heading', { name: 'أحمد محمد' }).first()).toBeVisible()
})

/** Moving from one profile to another keeps the same exported page, with a new id. */
test('a profile opened from another profile shows the person that was tapped', async ({ page }) => {
  await openAs(page, 'u1', 'profile/?id=u1')
  await expect(page.getByRole('heading', { name: 'أحمد محمد' }).first()).toBeVisible()

  await page.getByRole('button', { name: 'الأصدقاء' }).first().click()
  const firstFriend = page.locator('main a[href*="/profile/?id="]').first()
  const name = (await firstFriend.innerText()).split('\n')[0].trim()
  await firstFriend.click()

  await expect(page).toHaveURL(/\/profile\/\?id=(?!u1)[^/]+$/)
  await expect(page.getByRole('heading', { name }).first()).toBeVisible()
})
