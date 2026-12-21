'use client'

import dynamic from 'next/dynamic'
import AuthLayout from '@/components/layout/AuthLayout'
import PageLoader from '@/components/system/PageLoader'

const Page = dynamic(() => import('@/screens/ResetPasswordPage'), { ssr: false, loading: () => <PageLoader /> })

/**
 * Deliberately outside the signed-in redirect: the recovery link opens a session,
 * and the visitor must stay here to set the new password.
 */
export default function ResetPasswordRoute() {
  return (
    <AuthLayout>
      <Page />
    </AuthLayout>
  )
}
