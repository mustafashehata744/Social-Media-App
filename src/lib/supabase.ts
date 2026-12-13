import { createClient } from '@supabase/supabase-js'

const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim()
const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim()
export const serverConfigured = /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) && key.startsWith('sb_publishable_')
export const supabase = serverConfigured ? createClient(url, key, {
  auth: { persistSession: true, storage: window.sessionStorage, storageKey: 'tawasol-server-session', autoRefreshToken: true, detectSessionInUrl: false },
}) : null
