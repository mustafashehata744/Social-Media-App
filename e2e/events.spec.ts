import { expect, test } from '@playwright/test'
import { openAs, unique } from './helpers'

test.describe('events', () => {
  test('creates an event, sees it upcoming and RSVPs', async ({ page }) => {
    await openAs(page, 'u1')
    await page.goto('#/events', { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    expect(await page.locator('[data-event-id]').count()).toBeGreaterThan(0)

    const title = unique('إيفنت فحص')
    await page.getByRole('button', { name: 'إيفنت جديد' }).first().click()
    await page.locator('#event-title').fill(title)
    await page.locator('#event-location').fill('ميدان التحرير')
    await page.getByRole('button', { name: 'اعمل الإيفنت' }).click()
    await page.waitForTimeout(1200)

    const card = page.locator('[data-event-id]').filter({ hasText: title }).first()
    await expect(card).toBeVisible()
    await expect(card.getByRole('button', { name: 'هحضر' })).toHaveAttribute('aria-pressed', 'true')

    const stored = await page.evaluate((text) => {
      const events = JSON.parse(localStorage.getItem('tawasol:social-events') || '[]')
      return events.find((event: { title: string }) => event.title === text)
    }, title)
    expect(stored.hostId).toBe('u1')
    expect(stored.going).toContain('u1')
  })

  test('RSVP buttons update the counts for another account', async ({ page }) => {
    await openAs(page, 'u5')
    await page.goto('#/events', { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)

    const first = page.locator('[data-event-id]').first()
    const id = await first.getAttribute('data-event-id')
    const interested = first.getByRole('button', { name: 'مهتم' })
    await interested.click()
    await page.waitForTimeout(900)
    await expect(interested).toHaveAttribute('aria-pressed', 'true')

    const stored = await page.evaluate((eventId) => {
      const events = JSON.parse(localStorage.getItem('tawasol:social-events') || '[]')
      return events.find((event: { id: string }) => event.id === eventId)
    }, id)
    expect(stored.interested).toContain('u5')
  })
})
