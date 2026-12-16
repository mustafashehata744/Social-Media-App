import { chromium } from '@playwright/test'
const BASE = 'http://localhost:4174/Social-Media-App/'
const out = {}
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
try {
  await page.goto(BASE + 'login/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /دخول تجريبي|Demo/ }).first().click()
  await page.waitForTimeout(2000)
  await page.evaluate(() => localStorage.setItem('tawasol:stories', '[]'))
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(2000)
  const rail = page.locator('section[aria-label="قصص الأصدقاء"]')
  out.railBox = await rail.boundingBox()
  out.ownTile = await rail.locator('button').first().boundingBox()
  await page.screenshot({ path: '/downloads/vynk-stories-empty-desktop.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(600)
  await page.screenshot({ path: '/downloads/vynk-stories-empty-mobile.png' })
} catch (e) { out.fatal = String(e).slice(0, 200) }
console.log(JSON.stringify(out, null, 2))
await browser.close()
