'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import ProtectedRoute from '@/routes/ProtectedRoute'
import AppLayout from '@/components/layout/AppLayout'
import AuthLayout from '@/components/layout/AuthLayout'
import PublicRoute from '@/routes/PublicRoute'
import PageLoader from '@/components/system/PageLoader'
import { BASE_PATH } from '@/lib/env'
import { resolvePath } from '@/lib/spa-fallback'

declare global {
  interface Window { __vynkParams?: { path: string; params: Record<string, string> } }
}

export default function NotFound() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center"><PageLoader /></div>}>
      <NotFoundBody />
    </Suspense>
  )
}

function NotFoundBody() {
  const router = useRouter()
  const [target, setTarget] = useState<ReturnType<typeof resolvePath> | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const path = window.location.pathname.replace(BASE_PATH.replace(/\/$/, ''), '') || '/'
    if (path.startsWith('/account') || path === '/server-chat') {
      router.replace('/login')
      return
    }
    const resolved = resolvePath(path)
    if (resolved) window.__vynkParams = { path, params: resolved.params }
    setTarget(resolved)
    setReady(true)
  }, [router])

  if (!ready) return <div className="grid min-h-screen place-items-center"><PageLoader /></div>

  if (target) {
    const { Component, protected: isProtected } = target
    if (isProtected) {
      return (
        <ProtectedRoute>
          <AppLayout><Component /></AppLayout>
        </ProtectedRoute>
      )
    }
    return (
      <PublicRoute>
        <AuthLayout><Component /></AuthLayout>
      </PublicRoute>
    )
  }

  return (
    <div className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <p className="text-5xl font-black text-primary">404</p>
        <h1 className="mt-3 text-xl font-extrabold text-ink">الصفحة مش موجودة</h1>
        <p className="mt-2 text-sm text-muted">يمكن اللينك قديم أو الصفحة اتشالت.</p>
        <Link href="/feed" className="btn-primary mt-5 inline-flex">الرجوع للفيد</Link>
      </div>
    </div>
  )
}
