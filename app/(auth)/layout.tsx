'use client'

import { Suspense, type ReactNode } from 'react'
import PublicRoute from '@/routes/PublicRoute'
import AuthLayout from '@/components/layout/AuthLayout'
import PageLoader from '@/components/system/PageLoader'

export default function AuthShellLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoader />}>
      <PublicRoute>
        <AuthLayout>{children}</AuthLayout>
      </PublicRoute>
    </Suspense>
  )
}
