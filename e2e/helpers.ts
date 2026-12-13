import type { Page } from '@playwright/test'

/** Demo accounts seeded in the app; every one of them uses this password. */
export const DEMO_PASSWORD = '123456'

export const ACCOUNTS = {
  u1: 'ahmed@tawasol.com',
  u2: 'sara@tawasol.com',
  u5: 'yousef@tawasol.com',
  u6: 'layla@tawasol.com',
}

/** Opens the app already signed in as a seeded account (fast path for most journeys). */
export async function openAs(page: Page, userId: string, path = 'feed/'): Promise<void> {
  await page.addInitScript((id) => {
    localStorage.setItem('tawasol:session', JSON.stringify({ userId: id, loginAt: new Date().toISOString() }))
  }, userId)
  await page.goto(path, { waitUntil: 'networkidle' })
  // The session init script only runs on a real load, so force one when a test
  // switches accounts mid-flight: the newest init script then wins.
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
}

/** Signs in through the real login form. */
export async function signIn(page: Page, email: string, password = DEMO_PASSWORD): Promise<void> {
  await page.goto('login/', { waitUntil: 'networkidle' })
  await page.locator('input[type="email"]').fill(email)
  await page.locator('input[type="password"]').fill(password)
  await page.getByRole('button', { name: 'تسجيل الدخول' }).click()
  await page.waitForURL(/\/(feed|profile|onboarding)\//, { timeout: 20_000 })
}

/** Posts from the feed composer and returns the text that was published. */
export async function createPost(page: Page, text: string): Promise<string> {
  await page.goto('feed/', { waitUntil: 'networkidle' })
  await page.waitForSelector('[data-post-id]', { timeout: 25_000 })
  // The composer now opens from a single row on the feed.
  await page.getByRole('button', { name: /اكتب حاجة/ }).first().click()
  await page.waitForSelector('textarea[aria-label="نص المنشور"]', { timeout: 10_000 })
  await page.locator('textarea[aria-label="نص المنشور"]').fill(text)
  await page.getByRole('button', { name: 'انشر' }).click()
  await page.waitForTimeout(1200)
  return text
}

export function unique(prefix: string): string {
  return `${prefix} ${Date.now().toString(36)}`
}
