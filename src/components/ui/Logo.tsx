import { cn } from '@/lib/utils'

export default function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-primary text-xl font-extrabold text-white shadow-lg shadow-primary/25 transition-transform duration-300 group-hover:-rotate-6">
        V
      </span>
      {!compact && <span className="text-2xl font-extrabold tracking-tight text-primary">Vynk</span>}
    </span>
  )
}
