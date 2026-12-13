import { chromium } from '@playwright/test'
const base = 'http://localhost:8788/Social-Media-App'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
const problems = []
page.on('pageerror', (e) => problems.push(String(e).slice(0, 160)))
await page.goto(`${base}/login/`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /دخول تجريبي/ }).first().click()
await page.waitForTimeout(1200)
for (const [route, file] of [['/feed/', '/tmp/n-feed.png'], ['/groups/g1/', '/tmp/n-group.png'], ['/messages/', '/tmp/n-messages.png'], ['/tag/تصميم/', '/tmp/n-tag.png']]) {
  await page.goto(base + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  console.log(route, '|', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 80))
  await page.screenshot({ path: file })
}
// dark mode feed
await page.goto(`${base}/settings/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.getByRole('button', { name: /داكن/ }).first().click().catch(() => {})
await page.waitForTimeout(600)
await page.goto(`${base}/feed/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)
await page.screenshot({ path: '/tmp/n-feed-dark.png' })
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const m = await mobile.newPage()
await m.goto(`${base}/login/`, { waitUntil: 'networkidle' })
await m.getByRole('button', { name: /دخول تجريبي/ }).first().click()
await m.waitForTimeout(1500)
await m.screenshot({ path: '/tmp/n-mobile-feed.png' })
console.log('problems:', problems.length ? problems.slice(0, 5) : 'none')
await browser.close()
