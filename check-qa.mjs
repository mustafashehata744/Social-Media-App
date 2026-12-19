import { chromium } from '@playwright/test'
const BASE = 'https://mustafashehata744.github.io/Social-Media-App/'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
const page = await ctx.newPage()
const R = {}
await page.goto(`${BASE}?v=qa1`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await page.locator('button[aria-label*="مساعد"]').first().click()
await page.waitForSelector('[role=dialog]')
await page.waitForTimeout(400)

async function ask(q, shot) {
  await page.locator('[role=dialog] input').fill(q)
  const t0 = Date.now()
  await page.locator('[role=dialog] button[type=submit]').click()
  let first = null
  for (let i = 0; i < 150; i++) {
    const b = await page.locator('[role=dialog] p').allInnerTexts()
    if ((b[b.length - 1] ?? '').length > 0) { first = Date.now() - t0; break }
    await page.waitForTimeout(70)
  }
  let text = ''
  for (let i = 0; i < 200; i++) {
    const b = await page.locator('[role=dialog] p').allInnerTexts()
    text = b[b.length - 1] ?? ''
    if (!(await page.locator('[role=dialog] .animate-pulse').count()) && text.length) break
    await page.waitForTimeout(120)
  }
  if (shot) await page.screenshot({ path: `/downloads/${shot}` })
  return { first, text }
}

R.date = await ask('تاريخ النهاردة إيه؟', 'vynk-assistant-date.png')
await page.waitForTimeout(500)
R.general = await ask('مين كتب رواية الحرافيش؟', 'vynk-assistant-general.png')
await page.waitForTimeout(500)
R.live = await ask('سعر الدولار النهاردة كام؟', 'vynk-assistant-liveinfo.png')
console.log(JSON.stringify(R, null, 2))
await browser.close()
