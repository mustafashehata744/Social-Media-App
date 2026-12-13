import { chromium } from '@playwright/test'
const base = 'http://localhost:8788/Social-Media-App'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
const problems = []
page.on('pageerror', (e) => problems.push('PAGEERROR ' + String(e).slice(0, 150)))
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) problems.push('CONSOLE ' + m.text().slice(0, 120)) })
await page.goto(`${base}/login/`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /دخول تجريبي/ }).first().click()
await page.waitForTimeout(1200)
// post share link should now be a real page
const share = await page.evaluate(() => {
  const origin = window.location.origin
  return `${origin}/Social-Media-App/feed/?post=p1`
})
await page.goto(share, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
console.log('share link url:', page.url(), '| content:', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 60))
await page.screenshot({ path: '/tmp/f-share.png' })
// reload a protected page directly (session must survive)
await page.goto(`${base}/messages/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(800)
console.log('messages after reload:', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 50))
await page.screenshot({ path: '/tmp/f-messages.png' })
console.log('problems:', problems.length ? problems.slice(0, 5) : 'none')
await browser.close()
