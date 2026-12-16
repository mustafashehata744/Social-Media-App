import { chromium } from '@playwright/test'
const BASE = 'http://localhost:4174/Social-Media-App/'
const out = {}
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true })
const page = await ctx.newPage()
page.on('pageerror', e => { (out.errors ||= []).push(String(e).slice(0, 160)) })
try {
  await page.goto(BASE + 'login/', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: /دخول تجريبي|Demo/ }).first().click()
  await page.waitForTimeout(2200)
  // ---- multi-image post
  await page.getByRole('button', { name: /اكتب حاجة/ }).first().click()
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: /^صور/ }).first().click()
  await page.waitForTimeout(300)
  await page.locator('input[type=file][accept*="image"]').first().setInputFiles(['public/img/demo-avatar-1.jpg', 'public/img/demo-avatar-2.jpg'])
  await page.waitForTimeout(1000)
  out.photoThumbs = await page.locator('img[alt*="صورة 1"]').count()
  await page.getByRole('button', { name: 'انشر' }).first().click()
  await page.waitForTimeout(1800)
  out.postHasTwoTiles = await page.getByRole('button', { name: /عرض الصورة 2/ }).count()
  // ---- gallery
  await page.getByRole('button', { name: /عرض الصورة 1/ }).first().click()
  await page.waitForTimeout(600)
  const lb = page.locator('[aria-label="عرض الصور"]')
  const counter = lb.locator('span').filter({ hasText: '/' })
  out.lightbox = await lb.count()
  out.counterStart = (await counter.first().textContent())?.trim()
  out.arrows = await lb.locator('button[aria-label="الصورة السابقة"], button[aria-label="الصورة التالية"]').count()
  await lb.getByRole('button', { name: 'الصورة التالية' }).click()
  await page.waitForTimeout(400)
  out.counterNext = (await counter.first().textContent())?.trim()
  await page.screenshot({ path: '/downloads/vynk-gallery-desktop.png' })
  const box = await lb.boundingBox()
  const cy = box.y + box.height / 2
  const x0 = box.x + box.width * 0.7
  await page.evaluate(({ x0, cy }) => {
    const el = document.querySelector('[aria-label="عرض الصور"]')
    const mk = (type, x, ended) => new TouchEvent(type, { bubbles: true, cancelable: true,
      touches: ended ? [] : [new Touch({ identifier: 1, target: el, clientX: x, clientY: cy })],
      changedTouches: [new Touch({ identifier: 1, target: el, clientX: x, clientY: cy })] })
    el.dispatchEvent(mk('touchstart', x0, false))
    el.dispatchEvent(mk('touchmove', x0 - 90, false))
    el.dispatchEvent(mk('touchend', x0 - 140, true))
  }, { x0, cy })
  await page.waitForTimeout(500)
  out.counterAfterSwipe = (await counter.first().textContent())?.trim()
  // ---- mobile view of the same gallery
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(700)
  await page.screenshot({ path: '/downloads/vynk-gallery-mobile.png' })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await page.screenshot({ path: '/downloads/vynk-feed-mobile.png' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(500)
  // ---- story edit
  const tile = page.locator('section[aria-label="قصص الأصدقاء"] button[aria-label*="قصة جديدة"]').first()
  out.storyTiles = await page.locator('section[aria-label="قصص الأصدقاء"] button[aria-label*="قصة جديدة"]').count()
  if (out.storyTiles) {
    await tile.click()
    await page.waitForTimeout(800)
    const sv = page.locator('[aria-label="عرض القصة"]')
    out.storyViewer = await sv.count()
    const editBtn = sv.getByRole('button', { name: 'تعديل القصة' })
    out.editButton = await editBtn.count()
    if (out.editButton) {
      await editBtn.first().click()
      await page.waitForTimeout(400)
      const ta = sv.locator('textarea')
      out.storyTextarea = await ta.count()
      if (out.storyTextarea) {
        await ta.first().fill('قصة اتعدلت من الاختبار الآلي')
        await sv.getByRole('button', { name: 'حفظ' }).first().click()
        await page.waitForTimeout(1200)
        out.storyBadge = (await sv.textContent())?.includes('تم التعديل')
        await page.screenshot({ path: '/downloads/vynk-story-edit.png' })
      }
    }
  }
} catch (e) {
  out.fatal = String(e).slice(0, 300)
}
console.log(JSON.stringify(out, null, 2))
await browser.close()
