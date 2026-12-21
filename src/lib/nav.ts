'use client'

import { useContext } from 'react'
import { usePathname, useParams as useNextParams, useRouter, useSearchParams as useNextSearchParams } from 'next/navigation'
import { NavStateContext, type NavState } from './navState'

declare global {
  interface Window { __vynkParams?: Record<string, string> }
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
    if (options?.replace) router.replace(to)
    else router.push(to)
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
  // route params come from the path instead of the Next router.
  if (typeof window !== 'undefined' && window.__vynkParams) return window.__vynkParams as T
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
