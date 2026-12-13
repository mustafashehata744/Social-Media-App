import { BASE_PATH } from '@/lib/env'
/**
 * Absolute URL of a post inside the app.
 *
 * The app is served from a base path (`/Social-Media-App/`) and routes through
 * a hash router, so `origin + '/feed?post=…'` lands on a 404. Every shared link
 * is built here, and only here.
 */
export function postUrl(id: string): string {
  const base = BASE_PATH || '/'
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const normalisedBase = base.endsWith('/') ? base : `${base}/`
  return `${origin}${normalisedBase}#/feed?post=${encodeURIComponent(id)}`
}

/** Absolute URL of a profile inside the app, using the same base and hash. */
export function profileUrl(id: string): string {
  const base = BASE_PATH || '/'
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const normalisedBase = base.endsWith('/') ? base : `${base}/`
  return `${origin}${normalisedBase}#/profile/${encodeURIComponent(id)}`
}
