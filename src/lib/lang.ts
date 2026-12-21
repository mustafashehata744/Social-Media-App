import { STORAGE_PREFIX, migrateLegacyStorageKeys } from './legacy-storage'

export type Language = 'ar' | 'en'

migrateLegacyStorageKeys()

export function currentLanguage(): Language {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}language-preference`)
    return raw && JSON.parse(raw) === 'en' ? 'en' : 'ar'
  } catch {
    return 'ar'
  }
}

export function pick(arabic: string, english: string): string {
  return currentLanguage() === 'ar' ? arabic : english
}
