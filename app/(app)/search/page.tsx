'use client'

import dynamic from 'next/dynamic'
import PageLoader from '@/components/system/PageLoader'

const Page = dynamic(() => import('@/screens/SearchPage'), { ssr: false, loading: () => <PageLoader /> })

export default function SearchPageRoute() {
  return <Page />
}
