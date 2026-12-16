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
async function run(theme, viewport, mobile, video) {
  const ctx = await browser.newContext({ viewport, isMobile: !!mobile, hasTouch: !!mobile, colorScheme: theme, recordVideo: video ? { dir: '/tmp/tawasol/videos', size: viewport } : undefined })
  const page = await ctx.newPage()
  await login(page)
  await page.evaluate(t => { document.documentElement.classList.toggle('dark', t === 'dark'); localStorage.setItem('tawasol:theme', t) }, theme)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(1800)
  const like = page.getByRole('button', { name: /^(إعجاب|أعجبني)$/ }).first()
  await like.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(600)
  const lb = await like.boundingBox()
  const client = mobile ? await ctx.newCDPSession(page) : null
  const cx = Math.round(lb.x + lb.width / 2), cy = Math.round(lb.y + lb.height / 2)
  if (mobile) await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] })
  else { await page.mouse.move(cx, cy); await page.mouse.down() }
  await page.waitForTimeout(320)
  const bar = await page.locator('[role="menu"]').boundingBox()
  const res = { bar: { x: Math.round(bar.x), w: Math.round(bar.width), right: Math.round(bar.x + bar.width), vw: viewport.width }, fits: bar.x >= 0 && bar.x + bar.width <= viewport.width }
  res.count = await page.locator('[role="menu"] [data-reaction]').count()
  res.careSrc = await page.evaluate(() => { const i = document.querySelector('[role="menu"] [data-reaction="care"] img'); return i ? i.getAttribute('src') : null })
  res.images = await page.evaluate(() => { const imgs = [...document.querySelectorAll('[role="menu"] img')]; return { n: imgs.length, allLoaded: imgs.every(i => i.complete && i.naturalWidth > 0) } })
  res.itemBox = await page.locator('[data-reaction="like"]').first().boundingBox()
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
  await page.screenshot({ path: `/downloads/vynk-fb-reactions-${theme}${mobile ? '-mobile' : ''}.png` })
  if (mobile) await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  else await page.mouse.up()
  await page.waitForTimeout(900)
  res.applied = await page.getByRole('button', { name: 'أغضبني' }).count()
  await page.waitForTimeout(700)
  await ctx.close()
  return res
}
out.darkDesktop = await run('dark', { width: 1440, height: 900 }, false, true)
out.lightDesktop = await run('light', { width: 1440, height: 900 }, false, false)
out.darkMobile = await run('dark', { width: 390, height: 844 }, true, true)
console.log(JSON.stringify(out, null, 2))
await browser.close()
