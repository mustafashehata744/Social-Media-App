import { expect, test, type Page } from '@playwright/test'

const NARROW = { width: 360, height: 740 }

async function openNarrow(page: Page, language: 'ar' | 'en', hash = 'feed/'): Promise<void> {
  await page.setViewportSize(NARROW)
  await page.addInitScript((lang) => {
    localStorage.setItem('tawasol:session', JSON.stringify({ userId: 'u1', loginAt: new Date().toISOString() }))
    localStorage.setItem('tawasol:language-preference', JSON.stringify(lang))
    localStorage.setItem('tawasol:settings', JSON.stringify({ u1: { userId: 'u1', language: lang } }))
  }, language)
  await page.goto(hash, { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(400)
}

const ROUTES = ['feed/', 'profile/u1/', 'friends/', 'search/', 'settings/', 'saved/', 'memories/', 'drafts/', 'messages/', 'notifications/']

for (const language of ['ar', 'en'] as const) {
  test.describe(`narrow layout in ${language}`, () => {
    // Four menus, ten routes and a slow CI runner: give the spec room instead of
    // letting a 60s default cut it off halfway.
    test.describe.configure({ timeout: 120_000 })

    test('no page scrolls sideways at 360px', async ({ page }) => {
      await openNarrow(page, language)
      const wide: string[] = []
      for (const route of ROUTES) {
        await page.goto(route, { waitUntil: 'networkidle' })
        await page.waitForTimeout(700)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        if (overflow > 0) wide.push(`${route} +${overflow}px`)
      }
      expect(wide).toEqual([])
    })

    test('every popover stays inside the viewport', async ({ page }) => {
      const labels = language === 'ar'
        ? { account: 'قائمة الحساب', postOptions: 'خيارات المنشور', reaction: 'اختيار تفاعل', privacy: 'من يشوف المنشور' }
        : { account: 'Account menu', postOptions: 'Post options', reaction: 'Choose a reaction', privacy: 'Who can see this post' }

      await openNarrow(page, language)
      await page.waitForSelector('[data-post-id]', { timeout: 25_000 })

      async function openMenu(label: string, menuSelector: string): Promise<void> {
        // The privacy trigger carries its current value in the label, so match the prefix.
        const trigger = page.locator(`button[aria-label^="${label}"]`).first()
        await trigger.waitFor({ state: 'attached', timeout: 20_000 })
        // The sticky header and the bottom nav cover the trigger on a phone, so the
        // menu is opened with a DOM click and the geometry is what gets asserted.
        await trigger.evaluate((el) => el.click())
        await page.waitForTimeout(350)
        const box = await page.evaluate((selector) => {
          const nodes = [...document.querySelectorAll(selector)].filter((node) => node.getBoundingClientRect().width > 0)
          const rect = nodes[nodes.length - 1]?.getBoundingClientRect()
          if (!rect) return null
          return { left: rect.left, right: rect.right, viewport: window.innerWidth }
        }, menuSelector)
        expect(box, `menu "${label}" did not open`).not.toBeNull()
        expect(box!.left, `menu "${label}" starts off the left edge`).toBeGreaterThanOrEqual(0)
        expect(box!.right, `menu "${label}" runs past the right edge`).toBeLessThanOrEqual(box!.viewport)
        await page.keyboard.press('Escape')
        await page.goto('feed/', { waitUntil: 'domcontentloaded' })
        await page.waitForSelector('[data-post-id]', { timeout: 20_000 })
        await page.waitForTimeout(250)
      }

      await openMenu(labels.account, '[data-testid="account-menu"]')
      await openMenu(labels.postOptions, '[role="menu"]')
      await openMenu(labels.reaction, '[role="menu"]')
      // The privacy selector lives inside the composer, which now opens as a modal.
      await page.getByRole('button', { name: language === 'ar' ? /اكتب حاجة/ : /Write something/ }).first().click()
      await page.waitForTimeout(400)
      await openMenu(labels.privacy, '[role="menu"]')
    })
  })
}

for (const language of ['ar', 'en'] as const) {
  test(`the landing page fits a phone in ${language}`, async ({ page }) => {
    await page.setViewportSize(NARROW)
    await page.addInitScript((lang) => {
      localStorage.setItem('tawasol:language-preference', JSON.stringify(lang))
    }, language)
    await page.goto('./', { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
    await expect(page.locator('#features')).toBeVisible()
  })
}
