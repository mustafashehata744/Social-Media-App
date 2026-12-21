import { expect, test } from '@playwright/test'
import { ACCOUNTS, createPost, openAs, signIn, unique } from './helpers'

test.describe('critical journeys', () => {
  test('signs in with email and password', async ({ page }) => {
    await signIn(page, ACCOUNTS.u1)
    await expect(page.locator('[data-post-id]').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'قائمة الحساب' })).toBeVisible()
  })

  // Account creation is server-backed (POST /users/signup), so the suite covers the
  // form and its validation here; a full sign-up needs a running API and is checked
  // manually against the deployed backend.
  test('validates the sign-up form and refuses an empty submit', async ({ page }) => {
    await page.goto('register/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'إنشاء الحساب' }).click()
    await page.waitForTimeout(1200)
    await expect(page).toHaveURL(/register\//)
    const session = await page.evaluate(() => localStorage.getItem('vynk:session'))
    expect(session).toBeNull()
  })

  test('keeps the sign-in page reachable while the browser demo is open', async ({ page }) => {
    // A visitor who tried the demo keeps that session in this browser. It is not
    // an account, so the sign-in page must still open instead of bouncing to the feed.
    await page.addInitScript(() => {
      localStorage.setItem('vynk:session', JSON.stringify({ userId: 'u1', loginAt: new Date().toISOString() }))
    })
    await page.goto('login/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)
    await expect(page).toHaveURL(/login\//)
    await expect(page.locator('input[type="email"]')).toBeVisible()
    await expect(page.getByRole('button', { name: 'تسجيل الدخول' })).toBeVisible()
  })

  test('publishes a post that shows up in the feed', async ({ page }) => {
    await openAs(page, 'u1')
    const text = unique('منشور فحص')
    await createPost(page, text)
    await expect(page.getByText(text).first()).toBeVisible()
  })

  test('reacts to a post and keeps the reaction after a reload', async ({ page }) => {
    await openAs(page, 'u1')
    const text = unique('منشور تفاعل')
    await createPost(page, text)
    const firstPost = page.locator('[data-post-id]', { hasText: text }).first()
    const postId = await firstPost.getAttribute('data-post-id')
    await firstPost.getByRole('button', { name: 'إعجاب' }).click()
    await page.waitForTimeout(900)
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(900)
    const likes = await page.evaluate((id) => {
      const posts = JSON.parse(localStorage.getItem('vynk:posts') || '[]')
      const post = posts.find((item) => item.id === id)
      return post?.likes ?? []
    }, postId)
    expect(likes).toContain('u1')
  })

  test('writes a comment on a post', async ({ page }) => {
    await openAs(page, 'u1')
    const text = unique('منشور تعليق')
    await createPost(page, text)
    const post = page.locator('[data-post-id]', { hasText: text }).first()
    await post.getByRole('button', { name: 'تعليق' }).click()
    const comment = unique('تعليق فحص')
    await post.getByLabel('اكتب تعليقًا').fill(comment)
    await post.getByRole('button', { name: 'إرسال التعليق' }).click()
    await page.waitForTimeout(1000)
    await expect(post.getByText(comment)).toBeVisible()
  })

  test('shares a post link that opens the same post', async ({ page }) => {
    await openAs(page, 'u1')
    const text = unique('منشور مشاركة')
    await createPost(page, text)
    const post = page.locator('[data-post-id]', { hasText: text }).first()
    const postId = await post.getAttribute('data-post-id')
    await post.getByRole('button', { name: 'مشاركة' }).click()
    await page.waitForTimeout(800)
    await page.goto(`feed/?post=${postId}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(1200)
    await expect(page.getByText(text).first()).toBeVisible()
  })

  test('searches for a word and finds the post', async ({ page }) => {
    await openAs(page, 'u1')
    const token = `بحث${Date.now().toString(36).slice(-5)}`
    await createPost(page, `${token} منشور للبحث`)
    await page.goto('search/', { waitUntil: 'networkidle' })
    await page.getByLabel('كلمة البحث').fill(token)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(1500)
    await expect(page.getByText(token).first()).toBeVisible()
  })

  test('sends a friend request and the other side accepts it', async ({ page }) => {
    await openAs(page, 'u5')
    await page.goto('profile/u1/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(900)
    const add = page.getByRole('button', { name: 'إضافة صديق' })
    if (await add.count()) {
      await add.first().click()
      await page.waitForTimeout(900)
    }
    await openAs(page, 'u1')
    await page.goto('friends/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(900)
    const accept = page.getByRole('button', { name: 'قبول' })
    const before = await accept.count()
    expect(before).toBeGreaterThan(0)
    await accept.first().click()
    await page.waitForTimeout(1200)
    expect(await accept.count()).toBeLessThan(before)
  })

  test('saves a post and finds it in saved', async ({ page }) => {
    await openAs(page, 'u1')
    const firstPost = page.locator('[data-post-id]').first()
    await firstPost.getByRole('button', { name: 'خيارات المنشور' }).click()
    await page.getByRole('button', { name: 'حفظ المنشور' }).click()
    await page.waitForTimeout(900)
    await page.goto('saved/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(1000)
    expect(await page.locator('[data-post-id]').count()).toBeGreaterThan(0)
  })

  test('publishes a story from the rail', async ({ page }) => {
    await openAs(page, 'u1')
    await page.getByRole('button', { name: /قصتك/ }).first().click()
    const text = unique('قصة فحص')
    await page.locator('textarea[placeholder="اكتب شيئًا مع قصتك..."]').fill(text)
    await page.getByRole('button', { name: 'نشر القصة' }).click()
    await page.waitForTimeout(1200)
    await expect(page.getByText('تم نشر قصتك').first()).toBeVisible()
  })

  test('switches to dark mode and remembers it', async ({ page }) => {
    await openAs(page, 'u1')
    await page.getByRole('button', { name: 'تفعيل الوضع الداكن' }).click()
    await page.waitForTimeout(800)
    await page.reload({ waitUntil: 'networkidle' })
    await page.waitForTimeout(900)
    const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'))
    expect(isDark).toBe(true)
  })

  test('deletes the account and returns to login', async ({ page }) => {
    await openAs(page, 'u6')
    await page.goto('settings/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(900)
    await page.getByRole('button', { name: 'حذف حسابي' }).click()
    await page.getByLabel('تأكيد الحذف').fill('حذف')
    await page.getByRole('button', { name: /احذف حسابي نهائيًا/ }).click()
    await page.waitForTimeout(1500)
    await expect(page).toHaveURL(/\/login\//)
    const gone = await page.evaluate(() => !JSON.parse(localStorage.getItem('vynk:users') || '[]').some((user) => user.id === 'u6'))
    expect(gone).toBe(true)
  })
})
