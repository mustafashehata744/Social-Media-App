'use client'

import { createContext, useContext, useEffect, type AnchorHTMLAttributes, type ReactNode } from 'react'
import NextLink from 'next/link'
import { usePathname, useParams as useNextParams, useRouter, useSearchParams as useNextSearchParams } from 'next/navigation'

/** Shared navigation state, so a redirect can carry where the user came from. */
interface NavState { from?: string }
const NavStateContext = createContext<{ state: NavState | null; setState: (state: NavState | null) => void }>({
  state: null,
  setState: () => undefined,
})
export const NavStateProvider = NavStateContext.Provider

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string
  replace?: boolean
  children?: ReactNode
}

export function Link({ to, replace, children, ...rest }: LinkProps) {
  return (
    <NextLink href={to} replace={replace} {...rest}>
      {children}
    </NextLink>
  )
}

/** Next's trailingSlash setting reports "/feed/"; the app compares plain paths. */
function normalizePath(path: string): string {
  if (!path || path === '/') return '/'
  return path.replace(/\/+$/, '')
}

export function NavLink({
  to,
  className,
  children,
  ...rest
}: Omit<LinkProps, 'className'> & { className?: string | ((args: { isActive: boolean }) => string) }) {
  const pathname = normalizePath(usePathname())
  const isActive = pathname === to || pathname.startsWith(`${to}/`)
  const resolved = typeof className === 'function' ? className({ isActive }) : className
  return (
    <NextLink href={to} className={resolved} {...rest}>
      {children}
    </NextLink>
  )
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

declare global {
  interface Window { __vynkParams?: Record<string, string> }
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

/** Retired server screens still import this; nothing renders it in the Next routes. */
export function Outlet() {
  return null
}

export function Navigate({ to, replace = true }: { to: string; replace?: boolean; state?: unknown }) {
  const router = useRouter()
  useEffect(() => {
    if (replace) router.replace(to)
    else router.push(to)
  }, [router, to, replace])
  return null
}
