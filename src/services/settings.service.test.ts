import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetDB } from './db'
import { applyTheme, getSettingsSync, resolveTheme, updateSettings } from './settings.service'

beforeEach(() => {
  localStorage.clear()
  resetDB()
  vi.unstubAllGlobals()
})

function stubSystemTheme(prefersDark: boolean) {
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: query.includes('dark') ? prefersDark : false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })))
}

describe('theme', () => {
  it('defaults to following the system setting', () => {
    expect(getSettingsSync('u1').theme).toBe('system')
    expect(resolveTheme(getSettingsSync('u1'))).toBe('system')
  })

  it('keeps the theme the user picked, and saves it across reads', async () => {
    await updateSettings('u1', { theme: 'dark' })
    expect(getSettingsSync('u1').theme).toBe('dark')
    expect(resolveTheme(getSettingsSync('u1'))).toBe('dark')

    await updateSettings('u1', { theme: 'light' })
    expect(getSettingsSync('u1').theme).toBe('light')
  })

  it('turns the system setting into the class the app renders with', () => {
    stubSystemTheme(true)
    applyTheme('system')
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    stubSystemTheme(false)
    applyTheme('system')
    expect(document.documentElement.classList.contains('dark')).toBe(false)

    applyTheme('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('lets a scheduled dark window override the stored preference', async () => {
    const now = new Date()
    const start = `${String((now.getHours() + 23) % 24).padStart(2, '0')}:00`
    const end = `${String((now.getHours() + 2) % 24).padStart(2, '0')}:59`
    await updateSettings('u1', { theme: 'light', themeSchedule: true, scheduleStart: start, scheduleEnd: end })

    expect(resolveTheme(getSettingsSync('u1'))).toBe('dark')
  })
})
