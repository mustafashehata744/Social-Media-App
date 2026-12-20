import { createClient } from '@supabase/supabase-js'

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim()
const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim()

/** True when this build points at a Supabase project with a public (publishable) key. */
export const serverConfigured = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) && key.startsWith('sb_publishable_')

/**
 * The static export is prerendered in Node, where there is no session storage.
 * Auth only ever runs in the browser, so a throwaway store keeps the build safe.
 */
const noStore = { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }
const sessionStore = typeof window === 'undefined' ? noStore : window.sessionStorage

export const supabase = serverConfigured ? createClient(url, key, {
  auth: {
    persistSession: true,
    storage: sessionStore,
    storageKey: 'vynk-account-session',
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
}) : null
