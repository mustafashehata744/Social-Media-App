import { chromium } from '@playwright/test'
const BASE = 'http://localhost:4174/Social-Media-App/'
const out = {}
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
page.on('pageerror', e => { (out.errors ||= []).push(String(e).slice(0, 200)) })
try {
  await page.goto(BASE + 'login/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /دخول تجريبي|Demo/ }).first().click()
  await page.waitForTimeout(2500)
  out.urlAfterLogin = page.url()
  await page.getByRole('button', { name: /اكتب حاجة/ }).first().click()
  await page.waitForTimeout(600)
  await page.getByRole('button', { name: /^صور/ }).first().click()
  await page.waitForTimeout(400)
  const fileInput = page.locator('input[type=file][accept*="image"]').first()
  out.fileInputs = await page.locator('input[type=file][accept*="image"]').count()
  out.multiple = await fileInput.getAttribute('multiple')
  await fileInput.setInputFiles(['public/img/demo-avatar-1.jpg', 'public/img/demo-avatar-2.jpg'])
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: 'انشر' }).first().click()
  await page.waitForTimeout(2000)
  out.composerClosed = (await page.getByRole('button', { name: 'انشر' }).count()) === 0
  // find first post image and open lightbox
  await page.getByRole('button', { name: /عرض الصورة 1/ }).first().click()
  await page.waitForTimeout(800)
  const lb = page.locator('[aria-label="عرض الصور"]')
  out.lightboxOpen = await lb.count()
  const counter = lb.locator('span').filter({ hasText: '/' })
  out.counterStart = (await counter.first().textContent())?.trim()
  await lb.getByRole('button', { name: 'الصورة التالية' }).click()
  await page.waitForTimeout(500)
  out.counterAfterNext = (await counter.first().textContent())?.trim()
  await page.screenshot({ path: '/downloads/verify-gallery-desktop.png' })
  // swipe back to previous via touch events
  const box = await lb.boundingBox()
  await page.evaluate(({ x, y }) => {
    const el = document.querySelector('[aria-label="عرض الصور"]')
    const mk = (type, cx) => new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: cx, clientY: y })] })
    el.dispatchEvent(mk('touchstart', x - 120)); el.dispatchEvent(mk('touchmove', x + 60)); el.dispatchEvent(mk('touchend', x + 120))
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 })
  await page.waitForTimeout(600)
  out.counterAfterSwipe = (await counter.first().textContent())?.trim()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  // mobile screenshot of gallery
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const m = await mctx.newPage()
  await m.goto(BASE + 'login/', { waitUntil: 'domcontentloaded' })
  await m.getByRole('button', { name: /دخول تجريبي|Demo/ }).first().click()
  await m.waitForTimeout(2500)
  await m.getByRole('button', { name: /عرض الصورة 1/ }).first().click()
  await m.waitForTimeout(800)
  const mlb = m.locator('[aria-label="عرض الصور"]')
  out.mobileLightbox = await mlb.count()
  if (out.mobileLightbox) {
    const mc = mlb.locator('span').filter({ hasText: '/' })
    out.mobileCounter = (await mc.first().textContent())?.trim()
    await m.screenshot({ path: '/downloads/verify-gallery-mobile.png' })
  }
  // story edit
  await page.locator('section[aria-label="قصص الأصدقاء"] button[aria-label*="قصة جديدة"]').first().click()
  await page.waitForTimeout(900)
  const sv = page.locator('[aria-label="عرض القصة"]')
  out.storyViewer = await sv.count()
  if (out.storyViewer) {
    await sv.getByRole('button', { name: 'تعديل القصة' }).first().click()
    await page.waitForTimeout(500)
    const ta = sv.locator('textarea')
    out.storyTextarea = await ta.count()
    if (out.storyTextarea) {
      await ta.first().fill('قصة معدّلة من الاختبار الآلي')
      await sv.getByRole('button', { name: 'حفظ' }).first().click()
      await page.waitForTimeout(1500)
      out.storyEditedBadge = (await sv.textContent())?.includes('تم التعديل')
      await page.screenshot({ path: '/downloads/verify-story-edit.png' })
    }
  }
} catch (e) {
  out.fatal = String(e).slice(0, 400)
}
console.log(JSON.stringify(out, null, 2))
await browser.close()
