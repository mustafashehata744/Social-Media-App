import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const BASE = 'http://localhost:4174/Social-Media-App/'
mkdirSync('/tmp/tawasol/videos', { recursive: true })
const browser = await chromium.launch()
const out = {}

async function scales(page) {
  return page.evaluate(() => {
    const items = [...document.querySelectorAll('[role="menu"] [data-reaction]')]
    return items.map(el => {
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform)
      return { k: el.dataset.reaction, s: Number(m.a.toFixed(3)), y: Number(m.f.toFixed(1)) }
    })
  })
}
const enlarged = list => list.filter(i => i.s > 1.02).length

async function login(page) {
  await page.goto(BASE + 'login/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /دخول تجريبي|Demo/ }).first().click()
  await page.waitForTimeout(2200)
}

{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: '/tmp/tawasol/videos', size: { width: 1440, height: 900 } } })
  const page = await ctx.newPage()
  await login(page)
  const like = page.getByRole('button', { name: /^(إعجاب|أعجبني)$/ }).first()
  await like.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(600)
  const lb = await like.boundingBox()
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2)
  await page.waitForTimeout(700)
  const t0 = Date.now()
  await page.mouse.down()
  await page.waitForTimeout(220)
  out.desktop = { openMs: Date.now() - t0, menu: await page.locator('[role="menu"]').count() }
  const samples = []
  for (const kind of ['like', 'love', 'haha', 'wow', 'sad', 'angry']) {
    const b = await page.locator(`[data-reaction="${kind}"]`).first().boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 })
    await page.waitForTimeout(260)
    const list = await scales(page)
    samples.push({ at: kind, enlarged: enlarged(list), top: list.filter(i => i.s > 1.02).map(i => i.k) })
    await page.waitForTimeout(420)
  }
  out.desktop.samples = samples
  out.desktop.maxEnlarged = Math.max(...samples.map(s => s.enlarged))
  out.desktop.finalScales = await scales(page)
  await page.screenshot({ path: '/downloads/vynk-reactions-desktop.png' })
  await page.waitForTimeout(400)
  await page.mouse.up()
  await page.waitForTimeout(900)
  out.desktop.applied = await page.getByRole('button', { name: 'أغضبني' }).count()
  await page.waitForTimeout(600)
  await ctx.close()
}

{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, recordVideo: { dir: '/tmp/tawasol/videos', size: { width: 390, height: 844 } } })
  const page = await ctx.newPage()
  await login(page)
  const like = page.getByRole('button', { name: /^(إعجاب|أعجبني)$/ }).first()
  await like.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(600)
  const lb = await like.boundingBox()
  const client = await ctx.newCDPSession(page)
  const cx = Math.round(lb.x + lb.width / 2), cy = Math.round(lb.y + lb.height / 2)
  await page.waitForTimeout(600)
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] })
  await page.waitForTimeout(300)
  out.mobile = { menu: await page.locator('[role="menu"]').count() }
  const samples = []
  let from = { x: cx, y: cy }
  for (const kind of ['like', 'love', 'haha', 'wow', 'sad', 'angry']) {
    const b = await page.locator(`[data-reaction="${kind}"]`).first().boundingBox()
    const tx = Math.round(b.x + b.width / 2), ty = Math.round(b.y + b.height / 2)
    for (let i = 1; i <= 10; i++) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(from.x + (tx - from.x) * i / 10), y: Math.round(from.y + (ty - from.y) * i / 10) }] })
      await page.waitForTimeout(35)
    }
    await page.waitForTimeout(250)
    const list = await scales(page)
    samples.push({ at: kind, enlarged: enlarged(list), top: list.filter(i => i.s > 1.02).map(i => i.k) })
    from = { x: tx, y: ty }
    await page.waitForTimeout(380)
  }
  out.mobile.samples = samples
  out.mobile.maxEnlarged = Math.max(...samples.map(s => s.enlarged))
  await page.screenshot({ path: '/downloads/vynk-reactions-mobile.png' })
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(900)
  out.mobile.applied = await page.getByRole('button', { name: 'أغضبني' }).count()
  out.mobile.scrollY = await page.evaluate(() => window.scrollY)
  await page.waitForTimeout(600)
  await ctx.close()
}

console.log(JSON.stringify(out, null, 2))
await browser.close()
