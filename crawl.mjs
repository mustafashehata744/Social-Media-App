import { chromium } from '@playwright/test'
const base = 'http://localhost:8788/Social-Media-App'
const routes = ['/feed/', '/friends/', '/messages/', '/notifications/', '/saved/', '/drafts/', '/memories/',
  '/marketplace/', '/events/', '/moderation/', '/search/', '/settings/', '/profile/', '/profile/edit/',
  '/groups/', '/groups/g1/', '/pages/', '/pages/pg1/', '/profile/u7/', '/tag/تصميم/', '/login/', '/register/', '/forgot-password/']
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
const problems = []
page.on('pageerror', (e) => problems.push(`PAGEERROR ${page.url()} :: ${String(e).slice(0, 200)}`))
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) problems.push(`CONSOLE ${page.url()} :: ${m.text().slice(0, 160)}`) })
await page.goto(`${base}/login/`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /دخول تجريبي/ }).first().click()
await page.waitForTimeout(1200)
for (const route of routes) {
  await page.goto(base + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 70)
  console.log(route.padEnd(22), '|', text)
}
console.log('problems:', problems.length ? problems.slice(0, 8) : 'none')
await browser.close()
