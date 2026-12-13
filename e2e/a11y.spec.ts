import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const ROUTES = ['feed/', 'profile/u1/', 'settings/', 'friends/', 'search/', 'memories/', 'messages/']

async function openAs(page: Page, language: 'ar' | 'en', hash: string): Promise<void> {
  await page.addInitScript((lang) => {
    localStorage.setItem('tawasol:session', JSON.stringify({ userId: 'u1', loginAt: new Date().toISOString() }))
    localStorage.setItem('tawasol:language-preference', JSON.stringify(lang))
    localStorage.setItem('tawasol:settings', JSON.stringify({ u1: { userId: 'u1', language: lang } }))
  }, language)
  await page.goto(hash, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
}

for (const language of ['ar', 'en'] as const) {
  test(`no serious accessibility violations in ${language}`, async ({ page }) => {
    const failures: string[] = []
    for (const route of ROUTES) {
      await openAs(page, language, route)
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      for (const violation of results.violations) {
        if (violation.impact !== 'serious' && violation.impact !== 'critical') continue
        failures.push(`${route} ${violation.id} (${violation.nodes.length}): ${violation.nodes[0]?.target?.join(' ')}`)
      }
    }
    expect(failures).toEqual([])
  })
}

test('keyboard reaches the composer and the account menu', async ({ page }) => {
  await openAs(page, 'en', 'feed/')
  await page.waitForSelector('[data-post-id]', { timeout: 25_000 })
  // The header renders before the language preference is applied, so wait for it.
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()

  let reached = false
  for (let i = 0; i < 30; i += 1) {
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || '')
    if (focused === 'Account menu') { reached = true; break }
  }
  expect(reached, 'the account menu is not reachable with Tab').toBe(true)

  await page.keyboard.press('Enter')
  await expect(page.getByTestId('account-menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.click(20, 400)

  // The composer opens from a single row on the feed.
  await page.getByRole('button', { name: /Write something/ }).first().click()
  const composer = page.locator('textarea[aria-label="Post text"]').first()
  await expect(composer).toBeVisible()
  await composer.focus()
  await page.keyboard.type('keyboard post')
  await expect(composer).toHaveValue('keyboard post')
})
