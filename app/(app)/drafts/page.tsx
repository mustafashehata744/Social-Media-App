'use client'

import dynamic from 'next/dynamic'
import PageLoader from '@/components/system/PageLoader'

const Page = dynamic(() => import('@/screens/DraftsPage'), { ssr: false, loading: () => <PageLoader /> })

export default function DraftsPageRoute() {
  return <Page />
}
