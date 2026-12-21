'use client'

import { useEffect } from 'react'
import { ensureDB } from '@/services/db'
import { BASE_PATH } from '@/lib/env'

/**
 * A password-reset link lands on whichever page the Supabase project points at,
 * so the recovery tokens are forwarded to the page that can use them.
 */
function forwardRecoveryLink(): void {
  if (typeof window === 'undefined') return
  const { pathname, search, hash } = window.location
  if (pathname.includes('/reset-password')) return
  const hashParams = new URLSearchParams(hash.replace(/^#/, ''))
  const query = new URLSearchParams(search)
  const isRecovery = hashParams.get('type') === 'recovery' || query.get('type') === 'recovery'
  if (!isRecovery) return
  window.location.replace(`${BASE_PATH}reset-password/${search}${hash}`)
}

/** Seeds the local database once per browser and registers the service worker. */
export default function Bootstrap() {
  useEffect(() => {
    forwardRecoveryLink()
    ensureDB()
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register(`${BASE_PATH}sw.js`).catch(() => {
        // The service worker is optional; a failed registration is not fatal.
      })
    }
  }, [])
  return null
}
