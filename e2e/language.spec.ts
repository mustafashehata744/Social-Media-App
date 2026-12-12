import { expect, test } from '@playwright/test'

for (const width of [360, 1280]) {
  test(`signed-out language is visible, stable and persistent at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 840 })
    const root = page.locator('html')
    const header = page.locator('header').first()
    const toEnglish = header.getByRole('button', { name: 'Switch to English' })
    const toArabic = header.getByRole('button', { name: 'التبديل للعربية' })
    async function check(locale: 'ar' | 'en') {
      const trigger = locale === 'ar' ? toEnglish : toArabic
      await expect(trigger).toBeVisible()
      await expect(root).toHaveAttribute('lang', locale)
      await expect(root).toHaveAttribute('dir', locale === 'ar' ? 'rtl' : 'ltr')
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      const box = await trigger.boundingBox()
      expect(box).not.toBeNull()
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
      return (await header.boundingBox())!.height
    }
    for (const path of ['#/', '#/login', '#/register']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      const initial = await check('ar')
      await toEnglish.click()
      expect(await check('en')).toEqual(initial)
      await page.reload({ waitUntil: 'domcontentloaded' })
      expect(await check('en')).toEqual(initial)
      await toArabic.click()
      expect(await check('ar')).toEqual(initial)
    }
    await toEnglish.click()
    for (const path of ['#/', '#/login', '#/register']) {
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      await check('en')
    }
  })
}
