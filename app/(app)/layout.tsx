'use client'

import { Suspense, type ReactNode } from 'react'
import ProtectedRoute from '@/routes/ProtectedRoute'
import AppLayout from '@/components/layout/AppLayout'
import PageLoader from '@/components/system/PageLoader'

export default function AppShellLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoader />}>
      <ProtectedRoute>
        <AppLayout>{children}</AppLayout>
      </ProtectedRoute>
    </Suspense>
  )
}
