'use client'

import { Suspense } from 'react'
import dynamic from 'next/dynamic'
import PublicRoute from '@/routes/PublicRoute'
import PageLoader from '@/components/system/PageLoader'

const LandingPage = dynamic(() => import('@/screens/LandingPage'), { ssr: false, loading: () => <PageLoader /> })

export default function LandingRoute() {
  return (
    <Suspense fallback={<PageLoader />}>
      <PublicRoute>
        <LandingPage />
      </PublicRoute>
    </Suspense>
  )
}
