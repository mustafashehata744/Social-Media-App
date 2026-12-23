import { BASE_PATH } from '@/lib/env'

/** The base path the export is served from, always with a trailing slash. */
function appBase(): string {
  const base = BASE_PATH || '/'
  return base.endsWith('/') ? base : `${base}/`
}

/**
 * In-app path of a profile.
 *
 * The static export can only ship the pages that exist at build time, and a
 * profile id is only known at runtime (a real account's id is a UUID), so an id
 * in the path would make every profile except the seeded ones land on GitHub
 * Pages' 404 page: a full page load with a spinner. One exported page serves
 * every id with the id in the query, which the client router changes in place.
 */
export function profileHref(id: string): string {
  return `/profile/?id=${encodeURIComponent(id)}`
}

/**
 * Absolute URL of a post inside the app.
 *
 * The app is served from a base path (`/Social-Media-App/`) and every route is a
 * real page, so a shared link must carry that base path. Every shared link is
 * built here, and only here.
 */
export function postUrl(id: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}${appBase()}feed/?post=${encodeURIComponent(id)}`
}

/** Absolute URL of a profile inside the app, using the same base and the same shape as `profileHref`. */
export function profileUrl(id: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}${appBase()}profile/?id=${encodeURIComponent(id)}`
}
