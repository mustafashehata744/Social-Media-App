'use client'

import dynamic from 'next/dynamic'
import PageLoader from '@/components/system/PageLoader'

const Page = dynamic(() => import('@/screens/RegisterPage'), { ssr: false, loading: () => <PageLoader /> })

export default function RegisterPageRoute() {
  return <Page />
}
