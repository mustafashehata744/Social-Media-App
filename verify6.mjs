import { chromium } from '@playwright/test'
const BASE = 'http://localhost:4174/Social-Media-App/'
const out = {}
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const page = await ctx.newPage()
try {
  await page.goto(BASE + 'login/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /دخول تجريبي|Demo/ }).first().click()
  await page.waitForTimeout(2200)
  await page.getByRole('button', { name: /عرض الصورة 1/ }).first().click()
  await page.waitForTimeout(800)
  out.diag = await page.evaluate(() => {
    const el = document.querySelector('[aria-label="عرض الصور"]')
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    const top = document.elementFromPoint(20, 400)
    const counter = el.querySelector('span')
    return {
      bg: cs.backgroundColor, pos: cs.position, z: cs.zIndex, rect: [r.x, r.y, r.width, r.height],
      parent: el.parentElement?.tagName + '.' + (el.parentElement?.className || '').slice(0, 60),
      atPoint: top?.tagName + '.' + (top?.className || '').slice(0, 80),
      counterDir: counter ? getComputedStyle(counter).direction : null,
      counterText: counter?.textContent,
      htmlDir: document.documentElement.dir,
    }
  })
} catch (e) { out.fatal = String(e).slice(0, 200) }
console.log(JSON.stringify(out, null, 2))
await browser.close()
