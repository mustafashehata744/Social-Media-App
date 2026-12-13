'use client'

import dynamic from 'next/dynamic'
import PageLoader from '@/components/system/PageLoader'

const Page = dynamic(() => import('@/screens/SettingsPage'), { ssr: false, loading: () => <PageLoader /> })

export default function SettingsPageRoute() {
  return <Page />
}
