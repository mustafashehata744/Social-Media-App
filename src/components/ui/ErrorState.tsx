import { AlertTriangle, RotateCcw } from 'lucide-react'

interface Props {
  title: string
  description?: string
  retryLabel: string
  onRetry: () => void
}

/** What the user sees when data could not be loaded: why, and a way to try again. */
export default function ErrorState({ title, description, retryLabel, onRetry }: Props) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-10 text-center" role="alert">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-500/10 text-rose-500">
        <AlertTriangle size={22} />
      </span>
      <div className="space-y-1">
        <p className="text-sm font-extrabold text-ink">{title}</p>
        {description && <p className="max-w-sm text-xs leading-relaxed text-muted">{description}</p>}
      </div>
      <button type="button" onClick={onRetry} className="btn-secondary mt-1 inline-flex items-center gap-2">
        <RotateCcw size={15} /> {retryLabel}
      </button>
    </div>
  )
}
