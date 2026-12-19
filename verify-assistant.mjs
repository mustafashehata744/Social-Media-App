import { chromium } from '@playwright/test'
const BASE = 'https://mustafashehata744.github.io/Social-Media-App/'
const OUT = '/downloads'
const browser = await chromium.launch()
const R = {}

async function waitStream(page, minLen = 30) {
  let text = ''
  for (let i = 0; i < 200; i++) {
    const bubbles = await page.locator('[role=dialog] p').allInnerTexts()
    text = bubbles[bubbles.length - 1] ?? ''
    const streaming = await page.locator('[role=dialog] .animate-pulse').count()
    if (text.length > minLen && !streaming) break
    await page.waitForTimeout(120)
  }
  return text
}

// ---------- A: guest on a phone ----------
const mctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  recordVideo: { dir: '/tmp/scratch/video', size: { width: 390, height: 844 } },
})
const g = await mctx.newPage()
const gerr = []
g.on('pageerror', (e) => gerr.push(e.message))
await g.goto(`${BASE}?v=asst-a`, { waitUntil: 'networkidle' })
await g.waitForTimeout(1200)
const fab = g.locator('button[aria-label*="مساعد"]')
R.guestFabVisible = await fab.first().isVisible()
await g.screenshot({ path: `${OUT}/vynk-assistant-guest-mobile.png` })
await fab.first().click()
await g.waitForSelector('[role=dialog]', { timeout: 10000 })
await g.waitForTimeout(400)
await g.screenshot({ path: `${OUT}/vynk-assistant-open-mobile.png` })
await g.locator('[role=dialog] input').fill('إيه الجديد في الموقع؟ في سطرين')
const t0 = Date.now()
await g.locator('[role=dialog] button[type=submit]').click()
let first = null
for (let i = 0; i < 120; i++) {
  const bubbles = await g.locator('[role=dialog] p').allInnerTexts()
  if ((bubbles[bubbles.length - 1] ?? '').length > 0) { first = Date.now() - t0; break }
  await g.waitForTimeout(80)
}
R.guestFirstTokenMs = first
await g.waitForTimeout(600)
await g.screenshot({ path: `${OUT}/vynk-assistant-streaming-mobile.png` })
R.guestAnswer = (await waitStream(g)).slice(0, 300)
await g.screenshot({ path: `${OUT}/vynk-assistant-answer-mobile.png` })
R.guestErrors = gerr.slice(0, 2)
await mctx.close()

// ---------- B: signed in, a real post ----------
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
  recordVideo: { dir: '/tmp/scratch/video', size: { width: 390, height: 844 } },
})
const p = await ctx.newPage()
await p.goto(`${BASE}login/?v=asst-b`, { waitUntil: 'networkidle' })
await p.locator('input[type=email]').first().fill('ahmed@tawasol.com')
await p.locator('input[type=password]').first().fill('123456')
await p.locator('button[type=submit]').first().click()
await p.waitForTimeout(3500)
R.afterLogin = p.url()
await p.goto(`${BASE}feed/?post=p1&v=asst-c`, { waitUntil: 'networkidle' })
await p.waitForTimeout(2000)
R.feedUrl = p.url()
await p.locator('button[aria-label*="مساعد"]').first().click()
await p.waitForTimeout(700)
R.chips = (await p.locator('[role=dialog] button').allInnerTexts()).filter(Boolean)
await p.screenshot({ path: `${OUT}/vynk-assistant-post-chips.png` })
await p.getByRole('button', { name: /اشرح البوست ده/ }).first().click()
R.explain = (await waitStream(p, 25)).slice(0, 300)
await p.screenshot({ path: `${OUT}/vynk-assistant-explain-mobile.png` })
await p.getByRole('button', { name: /بوستات مشابهة/ }).first().click()
await p.waitForTimeout(1000)
R.similarCards = await p.locator('[role=dialog] a[href*="post="]').count()
await p.screenshot({ path: `${OUT}/vynk-assistant-similar-mobile.png` })
await ctx.close()

console.log(JSON.stringify(R, null, 2))
await browser.close()
