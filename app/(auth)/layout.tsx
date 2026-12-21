'use client'

import { Suspense, type ReactNode } from 'react'
import PublicRoute from '@/routes/PublicRoute'
import AuthLayout from '@/components/layout/AuthLayout'
import PageLoader from '@/components/system/PageLoader'

export default function AuthShellLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoader />}>
      {/* allowDemo: a demo session in this browser must not lock a visitor out of
          signing in with a real account. */}
      <PublicRoute allowDemo>
        <AuthLayout>{children}</AuthLayout>
      </PublicRoute>
    </Suspense>
  )
}
