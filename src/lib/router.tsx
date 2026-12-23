'use client'

import { useEffect, type AnchorHTMLAttributes, type ReactNode } from 'react'
import NextLink from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { NavStateContext, type NavStateValue } from './navState'
import { resolveHref } from './appHref'

/**
 * The components of the react-router adapter: `Link`, `NavLink`, `Navigate`,
 * `Outlet` and the navigation-state provider. The hooks live in `nav.ts`, and
 * `react-router.ts` joins the two so `import ... from 'react-router-dom'` keeps
 * resolving to this adapter.
 */

export function NavStateProvider({ value, children }: { value: NavStateValue; children: ReactNode }) {
  return <NavStateContext.Provider value={value}>{children}</NavStateContext.Provider>
}

interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string
  replace?: boolean
  children?: ReactNode
}

export function Link({ to, replace, children, ...rest }: LinkProps) {
  return (
    <NextLink href={resolveHref(to)} replace={replace} {...rest}>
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
    <NextLink href={resolveHref(to)} className={resolved} {...rest}>
      {children}
    </NextLink>
  )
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
