import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const BASE = 'http://localhost:4174/Social-Media-App/'
mkdirSync('/tmp/tawasol/videos', { recursive: true })
const browser = await chromium.launch()
const out = {}
const KINDS = ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry']
const scales = page => page.evaluate(() => [...document.querySelectorAll('[role="menu"] [data-reaction]')].map(el => {
  const m = new DOMMatrixReadOnly(getComputedStyle(el).transform)
  return { k: el.dataset.reaction, s: Number(m.a.toFixed(2)) }
}))
async function login(page) {
  await page.goto(BASE + 'login/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /دخول تجريبي|Demo/ }).first().click()
  await page.waitForTimeout(2200)
}
async function run(viewport, mobile) {
  const ctx = await browser.newContext({ viewport, isMobile: !!mobile, hasTouch: !!mobile, recordVideo: { dir: '/tmp/tawasol/videos', size: viewport } })
  const page = await ctx.newPage()
  await login(page)
  const like = page.getByRole('button', { name: /^(إعجاب|أعجبني)$/ }).first()
  await like.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(600)
  const lb = await like.boundingBox()
  const client = mobile ? await ctx.newCDPSession(page) : null
  const cx = Math.round(lb.x + lb.width / 2), cy = Math.round(lb.y + lb.height / 2)
  const res = {}
  if (mobile) await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] })
  else { await page.mouse.move(cx, cy); await page.mouse.down() }
  await page.waitForTimeout(320)
  const bar = await page.locator('[role="menu"]').boundingBox()
  res.bar = { x: Math.round(bar.x), w: Math.round(bar.width), right: Math.round(bar.x + bar.width), viewportW: viewport.width }
  res.fits = bar.x >= 0 && bar.x + bar.width <= viewport.width
  res.count = await page.locator('[role="menu"] [data-reaction]').count()
  res.order = await page.evaluate(() => [...document.querySelectorAll('[role="menu"] [data-reaction]')].map(el => el.dataset.reaction))
  const samples = []
  let from = { x: cx, y: cy }
  for (const kind of KINDS) {
    const b = await page.locator(`[data-reaction="${kind}"]`).first().boundingBox()
    const tx = Math.round(b.x + b.width / 2), ty = Math.round(b.y + b.height / 2)
    if (mobile) {
      for (let i = 1; i <= 8; i++) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(from.x + (tx - from.x) * i / 8), y: Math.round(from.y + (ty - from.y) * i / 8) }] })
        await page.waitForTimeout(35)
      }
    } else await page.mouse.move(tx, ty, { steps: 14 })
    await page.waitForTimeout(260)
    const list = await scales(page)
    samples.push({ at: kind, enlarged: list.filter(s => s.s > 1.02).map(s => s.k) })
    from = { x: tx, y: ty }
    await page.waitForTimeout(380)
  }
  res.samples = samples
  res.maxEnlarged = Math.max(...samples.map(s => s.enlarged.length))
  await page.screenshot({ path: `/downloads/vynk-reactions-7-${mobile ? 'mobile' : 'desktop'}.png` })
  if (mobile) await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  else await page.mouse.up()
  await page.waitForTimeout(900)
  res.applied = await page.getByRole('button', { name: 'أغضبني' }).count()
  await page.waitForTimeout(700)
  await ctx.close()
  return res
}
out.desktop = await run({ width: 1440, height: 900 }, false)
out.mobile = await run({ width: 390, height: 844 }, true)
console.log(JSON.stringify(out, null, 2))
await browser.close()
