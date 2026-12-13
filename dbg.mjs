import { chromium } from '@playwright/test'
const base = 'http://localhost:8788/Social-Media-App'
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const bad = []
page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`) })
await page.goto(`${base}/login/`, { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /دخول تجريبي/ }).first().click()
await page.waitForTimeout(1500)
await page.goto(`${base}/profile/u99/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
console.log('u99 url:', page.url())
console.log('u99 heading:', (await page.locator('body').innerText()).slice(0, 120).replace(/\n/g, ' | '))
await page.goto(`${base}/groups/g1/`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
console.log('group heading:', (await page.locator('body').innerText()).slice(0, 120).replace(/\n/g, ' | '))
console.log('bad responses:', [...new Set(bad)].slice(0, 6))
await browser.close()
