'use client'

import Spinner from '@/components/ui/Spinner'

export default function PageLoader() {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <Spinner size="lg" />
    </div>
  )
}
