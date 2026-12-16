import { chromium } from '@playwright/test'
const BASE = 'http://localhost:4174/Social-Media-App/'
const out = {}
const browser = await chromium.launch()
async function run(vp, name, mobile) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: !!mobile, hasTouch: true })
  const page = await ctx.newPage()
  await page.goto(BASE + 'login/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /دخول تجريبي|Demo/ }).first().click()
  await page.waitForTimeout(2200)
  await page.getByRole('button', { name: /اكتب حاجة/ }).first().click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: /^صور/ }).first().click()
  await page.waitForTimeout(300)
  await page.locator('input[type=file][accept*="image"]').first().setInputFiles(['public/img/demo-avatar-1.jpg', 'public/img/demo-avatar-4.jpg'])
  await page.waitForTimeout(900)
  await page.getByRole('button', { name: 'انشر' }).first().click()
  await page.waitForTimeout(2000)
  await page.getByRole('button', { name: /عرض الصورة 1/ }).first().click()
  await page.waitForTimeout(900)
  const lb = page.locator('[aria-label="عرض الصور"]')
  const c = lb.locator('span[dir="ltr"]')
  out[name] = { counterText: (await c.first().textContent())?.trim(), dir: await c.first().getAttribute('dir') }
  await page.screenshot({ path: `/downloads/vynk-gallery-${name}.png` })
  await ctx.close()
}
try {
  await run({ width: 1440, height: 900 }, 'desktop', false)
  await run({ width: 390, height: 844 }, 'mobile', true)
} catch (e) { out.fatal = String(e).slice(0, 250) }
console.log(JSON.stringify(out, null, 2))
await browser.close()
