import { pick } from './lang'
import { STORAGE_PREFIX, migrateLegacyStorageKeys } from './legacy-storage'

// Move anything saved under the old `tawasol:` prefix before the first read.
migrateLegacyStorageKeys()
const PREFIX = STORAGE_PREFIX

export const STORAGE_LIMIT = 4.5 * 1024 * 1024

/**
 * Parsed values are kept in memory. Services are called straight from render
 * paths (PostCard, TopBar, the feed), so re-reading and JSON.parse-ing the whole
 * store on every call was the hottest thing in the app. Every write goes through
 * this module, which keeps the cache and the version counter in step.
 */
const cache = new Map<string, unknown>()
let version = 0

/** Bumped on every change, so derived data can be memoized against it. */
export function getStorageVersion(): number {
  return version
}

/** Drops cached values. Needed by tests (and anything) that touches localStorage directly. */
export function invalidateCache(): void {
  cache.clear()
  version += 1
}

function emitChange(key: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('vynk:changed', { detail: { key, version } }))
  }
}

function quotaError(): Error {
  return new Error(pick(
    'مساحة التخزين في المتصفح ممتلئة. احذف بعض الصور أو امسح بيانات تجريبية ثم حاول مرة أخرى.',
    'Browser storage is full. Remove some photos or reset the demo data, then try again.',
  ))
}

function writeError(error: unknown): Error {
  const isQuotaError = error instanceof DOMException && (
    error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
  )
  return isQuotaError
    ? quotaError()
    : new Error(pick(
      'تعذّر حفظ البيانات في المتصفح. تأكد من السماح بالتخزين المحلي ثم حاول مرة أخرى.',
      'Could not save data in the browser. Make sure local storage is allowed and try again.',
    ), { cause: error })
}

export function storageBytes(): number {
  let total = 0
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index)
    if (key?.startsWith(PREFIX)) total += (key.length + (localStorage.getItem(key)?.length ?? 0)) * 2
  }
  return total
}

/**
 * Persists a value and returns the copy that belongs to the cache.
 *
 * The copy matters: callers mutate what they read and write it back, and the
 * seeded data is a shared module constant. Caching the caller's own object
 * would let one mutation leak into the seed for the rest of the session.
 */
function remember<T>(key: string, value: T): T {
  const serialized = JSON.stringify(value)
  localStorage.setItem(PREFIX + key, serialized)
  return JSON.parse(serialized) as T
}

export function read<T>(key: string, fallback: T): T {
  if (cache.has(key)) return cache.get(key) as T
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw === null) {
      cache.set(key, fallback)
      return fallback
    }
    const parsed = JSON.parse(raw) as T
    cache.set(key, parsed)
    return parsed
  } catch {
    return fallback
  }
}

export function write<T>(key: string, value: T): void {
  try {
    cache.set(key, remember(key, value))
    version += 1
    emitChange(key)
  } catch (error) {
    throw writeError(error)
  }
}

export function writeSilently<T>(key: string, value: T): void {
  try {
    cache.set(key, remember(key, value))
    // No event: callers use this for derived mirrors that must not re-render the app.
    version += 1
  } catch (error) {
    throw writeError(error)
  }
}

/**
 * Announces a change to data that does not live in this browser (the server's
 * friends, notifications and groups), so screens listening for `vynk:changed`
 * refresh the same way they do after a local write.
 */
export function announceChange(key: string): void {
  version += 1
  emitChange(key)
}

export function remove(key: string): void {
  localStorage.removeItem(PREFIX + key)
  cache.delete(key)
  version += 1
}

export function clearAll(): void {
  Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .forEach((key) => localStorage.removeItem(key))
  invalidateCache()
}

// Another tab wrote to the same store: drop the cached copy and let listeners reload.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (!event.key || !event.key.startsWith(PREFIX)) return
    const key = event.key.slice(PREFIX.length)
    cache.delete(key)
    version += 1
    emitChange(key)
  })
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export function delay(ms = 320): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function relativeTime(iso: string, language: 'ar' | 'en' = 'ar'): string {
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return language === 'ar' ? 'الآن' : 'Just now'
  if (minutes < 60) return language === 'ar' ? `منذ ${minutes} دقيقة` : `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return language === 'ar' ? `منذ ${hours} ساعة` : `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return language === 'ar' ? `منذ ${days} يوم` : `${days}d ago`
  if (days < 30) return language === 'ar' ? `منذ ${Math.floor(days / 7)} أسبوع` : `${Math.floor(days / 7)}w ago`
  return new Date(iso).toLocaleDateString(language === 'ar' ? 'ar-EG' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' })
}
