import { useEffect } from 'react'
import { publishDueScheduled } from '@/services/publishing.service'

/**
 * Publishes scheduled posts that came due. There is no server, so the app is the
 * scheduler: it checks on mount and then every half minute while it stays open.
 */
export function useScheduler(userId: string | undefined, onPublished: (count: number) => void) {
  useEffect(() => {
    if (!userId) return
    let cancelled = false

    const tick = async () => {
      try {
        const published = await publishDueScheduled(userId)
        if (!cancelled && published.length > 0) onPublished(published.length)
      } catch {
        // Try again on the next tick; a failed publish stays scheduled.
      }
    }

    void tick()
    const timer = window.setInterval(() => void tick(), 30_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [userId, onPublished])
}
