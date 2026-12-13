import { chromium } from '@playwright/test'

const base = 'http://localhost:8788/Social-Media-App'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 160)) })

await page.goto(`${base}/login/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
console.log('login title:', await page.title())
await page.getByRole('button', { name: /دخول تجريبي/ }).first().click()
await page.waitForURL(/feed/, { timeout: 15000 })
await page.waitForTimeout(1200)
console.log('after login url:', page.url())
console.log('logo:', await page.locator('header span.text-2xl').first().textContent().catch(() => 'n/a'))
await page.screenshot({ path: '/tmp/next-feed.png' })

// deep link into a dynamic route the export did not pre-render
await page.goto(`${base}/profile/u7/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
console.log('deep profile url:', page.url())
console.log('deep profile has name:', await page.locator('h1, .text-2xl').first().textContent().catch(() => 'n/a'))
await page.screenshot({ path: '/tmp/next-profile-deeplink.png' })

// unknown deep link falls back to the 404 screen
await page.goto(`${base}/profile/u99/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
console.log('unknown id heading:', await page.locator('h1').first().textContent().catch(() => 'n/a'))

// mobile
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const m = await mobile.newPage()
await m.goto(`${base}/feed/`, { waitUntil: 'networkidle' })
await m.waitForTimeout(1500)
await m.screenshot({ path: '/tmp/next-feed-mobile.png' })

console.log('errors:', errors.slice(0, 6))
await browser.close()
