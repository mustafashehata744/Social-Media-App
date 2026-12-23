import { profileHref } from './urls'

/**
 * The address a logical app route is actually served from.
 *
 * A profile id is only known at runtime, so its page cannot be exported; the one
 * exported profile page takes the id in the query instead. Translating here keeps
 * every `to="/profile/<id>"` in the app (links, notification hrefs, navigate
 * calls) on the client-side route, with no full page load and no 404.
 */
export function resolveHref(to: string): string {
  const match = /^\/profile\/([^/?#]+)(.*)$/.exec(to)
  if (!match) return to
  const [, rawId, tail] = match
  const id = decodeURIComponent(rawId)
  if (id === 'edit') return to
  const rest = tail.replace(/^\/+/, '')
  const suffix = rest.startsWith('?') || rest.startsWith('#') ? rest : ''
  return `${profileHref(id)}${suffix}`
}
