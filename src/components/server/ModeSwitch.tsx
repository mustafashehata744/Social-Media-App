import type { ReactNode } from 'react'
import { useAppMode } from '@/hooks/useAppMode'

/** Renders the real-account page or the demo page for the same route. */
export default function ModeSwitch({ server, demo }: { server: ReactNode; demo: ReactNode }) {
  const mode = useAppMode()
  return <>{mode === 'server' ? server : demo}</>
}
