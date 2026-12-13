'use client'

import dynamic from 'next/dynamic'
import PageLoader from '@/components/system/PageLoader'

const Page = dynamic(() => import('@/screens/FriendsPage'), { ssr: false, loading: () => <PageLoader /> })

export default function FriendsPageRoute() {
  return <Page />
}
