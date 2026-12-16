import { chromium } from '@playwright/test'
const BASE = 'http://localhost:4174/Social-Media-App/'
const out = {}
const browser = await chromium.launch()

async function login(page) {
  await page.goto(BASE + 'login/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /دخول تجريبي|Demo/ }).first().click()
  await page.waitForTimeout(2200)
}

// ---- desktop: long-press, slide, release
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  page.on('pageerror', e => { (out.errors ||= []).push(String(e).slice(0, 160)) })
  await login(page)
  const like = page.getByRole('button', { name: /^(إعجاب|أعجبني)$/ }).first()
  const lb = await like.boundingBox()
  out.desktop = { likeBox: lb && { w: Math.round(lb.width), h: Math.round(lb.height) } }
  await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(500)
  out.desktop.menuAfterHold = await page.locator('[role="menu"]').count()
  const love = page.locator('[data-reaction="love"]').first()
  const vb = await love.boundingBox()
  await page.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2, { steps: 12 })
  await page.waitForTimeout(350)
  out.desktop.hoveredLabel = await page.locator('[role="menu"] span.pointer-events-none').first().textContent().catch(() => null)
  const scale = await love.evaluate(el => getComputedStyle(el).transform)
  out.desktop.loveTransform = scale
  await page.screenshot({ path: '/downloads/vynk-reactions-desktop.png' })
  await page.mouse.up()
  await page.waitForTimeout(900)
  out.desktop.menuAfterRelease = await page.locator('[role="menu"]').count()
  out.desktop.likeLabelAfter = await like.getAttribute('aria-label').catch(() => null)
  const anyLove = await page.getByRole('button', { name: 'أحببته' }).count()
  out.desktop.loveButton = anyLove
  await page.screenshot({ path: '/downloads/vynk-reactions-desktop-after.png' })
  await ctx.close()
}

// ---- mobile: touch long-press, slide, release
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  page.on('pageerror', e => { (out.errors ||= []).push(String(e).slice(0, 160)) })
  await login(page)
  const like = page.getByRole('button', { name: /^(إعجاب|أعجبني)$/ }).first()
  await like.evaluate(el => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(400)
  const lb = await like.boundingBox()
  console.log('mobile box', JSON.stringify(lb))
  const client = await ctx.newCDPSession(page)
  const cx = Math.round(lb.x + lb.width / 2), cy = Math.round(lb.y + lb.height / 2)
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] })
  await page.waitForTimeout(520)
  out.mobile = { menuAfterHold: await page.locator('[role="menu"]').count() }
  console.log('desktop', JSON.stringify(out.desktop))
  console.log('mobile so far', JSON.stringify(out.mobile))
  if (!out.mobile.menuAfterHold) { console.log(JSON.stringify(out, null, 2)); await browser.close(); process.exit(0) }
  const haha = page.locator('[data-reaction="haha"]').first()
  const hb = await haha.boundingBox()
  const tx = Math.round(hb.x + hb.width / 2), ty = Math.round(hb.y + hb.height / 2)
  for (let i = 1; i <= 6; i++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(cx + (tx - cx) * i / 6), y: Math.round(cy + (ty - cy) * i / 6) }] })
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(250)
  out.mobile.hoveredLabel = await page.locator('[role="menu"] span.pointer-events-none').first().textContent().catch(() => null)
  await page.screenshot({ path: '/downloads/vynk-reactions-mobile.png' })
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(900)
  out.mobile.menuAfterRelease = await page.locator('[role="menu"]').count()
  out.mobile.hahaButton = await page.getByRole('button', { name: 'هاها' }).count()
  out.mobile.scrollY = await page.evaluate(() => window.scrollY)
  await page.screenshot({ path: '/downloads/vynk-reactions-mobile-after.png' })
  await ctx.close()
}

console.log(JSON.stringify(out, null, 2))
await browser.close()
