/**
 * Every browser key used to be saved under `tawasol:` before the project was
 * renamed to Vynk. Renaming the prefix would have looked like a wiped browser
 * (posts, chats, drafts, settings all gone), so the first load moves each old key
 * to the new name and keeps its value.
 */
export const STORAGE_PREFIX = 'vynk:'

const LEGACY_PREFIX = 'tawasol:'
let migrated = false

export function migrateLegacyStorageKeys(): void {
  if (migrated || typeof window === 'undefined') return
  migrated = true
  try {
    const legacy: string[] = []
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index)
      if (key?.startsWith(LEGACY_PREFIX)) legacy.push(key)
    }
    for (const key of legacy) {
      const next = STORAGE_PREFIX + key.slice(LEGACY_PREFIX.length)
      const value = localStorage.getItem(key)
      // Never overwrite a value the new version already wrote.
      if (value !== null && localStorage.getItem(next) === null) localStorage.setItem(next, value)
      localStorage.removeItem(key)
    }
  } catch {
    // Storage disabled or full: there is nothing to migrate, and the app works
    // from its defaults instead of failing to start.
  }
}
