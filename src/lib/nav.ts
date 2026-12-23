'use client'

import { useContext } from 'react'
import { usePathname, useParams as useNextParams, useRouter, useSearchParams as useNextSearchParams } from 'next/navigation'
import { NavStateContext, type NavState } from './navState'
import { BASE_PATH } from './env'
import { resolveHref } from './appHref'

declare global {
  interface Window { __vynkParams?: { path: string; params: Record<string, string> } }
}

/** The current address without the base path, in the same shape the routes use. */
function currentPath(): string {
  const base = (BASE_PATH || '/').replace(/\/$/, '')
  return normalizePath(window.location.pathname.replace(base, ''))
}

/** Next's trailingSlash setting reports "/feed/"; the app compares plain paths. */
function normalizePath(path: string): string {
  if (!path || path === '/') return '/'
  return path.replace(/\/+$/, '')
}

export function useNavigate() {
  const router = useRouter()
  const pathname = normalizePath(usePathname())
  const navState = useContext(NavStateContext)
  return (to: string | number, options?: { replace?: boolean; state?: NavState }) => {
    if (typeof to === 'number') {
      if (to < 0) router.back()
      else router.forward()
      return
    }
    if (options?.state) navState.setState(options.state)
    else navState.setState({ from: pathname })
    const href = resolveHref(to)
    if (options?.replace) router.replace(href)
    else router.push(href)
  }
}

export function useLocation() {
  const pathname = normalizePath(usePathname())
  const search = useNextSearchParams()
  const navState = useContext(NavStateContext)
  const query = search.toString()
  return { pathname, search: query ? `?${query}` : '', hash: '', state: navState.state }
}

export function useParams<T extends Record<string, string | undefined> = Record<string, string | undefined>>() {
  const params = useNextParams() as unknown as T
  if (params && Object.keys(params).length > 0) return params
  // Deep links outside the exported pages are rendered from 404.html, where the
  // route params come from the path instead of the Next router. They only count
  // while the address still is that page: after an in-app navigation the stale
  // params would otherwise answer for a route that has none.
  if (typeof window !== 'undefined') {
    const fallback = window.__vynkParams
    if (fallback && normalizePath(fallback.path) === currentPath()) return fallback.params as T
  }
  return params
}

export function useSearchParams(): [
  URLSearchParams,
  (next: URLSearchParams | Record<string, string>, options?: { replace?: boolean }) => void,
] {
  const params = useNextSearchParams()
  const router = useRouter()
  const pathname = normalizePath(usePathname())
  const setParams = (next: URLSearchParams | Record<string, string>, options?: { replace?: boolean }) => {
    const query = next instanceof URLSearchParams ? next.toString() : new URLSearchParams(next).toString()
    const target = query ? `${pathname}?${query}` : pathname
    if (options?.replace === false) router.push(target, { scroll: false })
    else router.replace(target, { scroll: false })
  }
  return [new URLSearchParams(params.toString()), setParams]
}
