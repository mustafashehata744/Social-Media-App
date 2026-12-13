import AppLayout from '@/components/layout/AppLayout'
import ServerLayout from '@/components/layout/ServerLayout'
import { useAppMode } from '@/hooks/useAppMode'

/** One route table, two shells: real account or browser demo. */
export default function ModeLayout() {
  return useAppMode() === 'server' ? <ServerLayout /> : <AppLayout />
}
