import { chromium } from '@playwright/test'
const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage()
await page.goto('https://mustafashehata744.github.io/Social-Media-App/?v=dbg1', { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
const info = await page.evaluate(() => {
  const keys = Object.keys(localStorage)
  const postKey = keys.find(k => /posts$/.test(k))
  let ids = []
  try { ids = JSON.parse(localStorage.getItem(postKey) || '[]').map(p => p.id).slice(0, 5) } catch {}
  return { keys: keys.slice(0, 20), postKey, ids }
})
console.log(JSON.stringify(info))
const id = info.ids[0]
await page.goto(`https://mustafashehata744.github.io/Social-Media-App/feed/?post=${id}&v=dbg2`, { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
console.log('url now:', page.url())
console.log('search:', await page.evaluate(() => window.location.search))
await page.locator('button[aria-label*="مساعد"]').first().click()
await page.waitForTimeout(800)
console.log('chips:', await page.locator('[role=dialog] button').allInnerTexts())
await browser.close()
