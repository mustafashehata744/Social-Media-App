'use client'

import { useEffect } from 'react'
import { ensureDB } from '@/services/db'
import { BASE_PATH } from '@/lib/env'

/** Seeds the local database once per browser and registers the service worker. */
export default function Bootstrap() {
  useEffect(() => {
    ensureDB()
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register(`${BASE_PATH}sw.js`).catch(() => {
        // The service worker is optional; a failed registration is not fatal.
      })
    }
  }, [])
  return null
}
