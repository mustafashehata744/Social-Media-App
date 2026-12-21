import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { pick } from '@/lib/lang'
import { BASE_PATH } from '@/lib/env'

/**
 * The crash screen sits above the language provider, so it reads the language the
 * app already applied to <html> instead of using a hook.
 */
function text(arabic: string, english: string): string {
  return pick(arabic, english)
}

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Vynk UI error', error, info.componentStack)
    // A new deploy replaces the hashed page files, so a tab left open from the
    // old build asks for a file that no longer exists. Reload once, by itself.
    if (/Failed to fetch dynamically imported module|Importing a module script failed/i.test(error.message)) {
      const key = 'vynk:chunk-reload'
      if (!sessionStorage.getItem(key)) {
        sessionStorage.setItem(key, '1')
        window.location.reload()
      }
    }
  }

  private reset = () => this.setState({ error: null })

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="grid min-h-screen place-items-center bg-canvas p-5">
        <div className="card w-full max-w-md p-7 text-center">
          <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-rose-500/10 text-rose-500">
            <AlertTriangle size={28} />
          </span>
          <h1 className="text-xl font-extrabold text-ink">{text('تعذّر عرض الصفحة', 'This page could not be shown')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {text('حدث خطأ غير متوقع في الواجهة. بياناتك المحلية لم تُحذف؛ جرّب إعادة التحميل أولًا.', 'Something broke while rendering. Your local data was not deleted; try reloading first.')}
          </p>
          <details className="mt-4 rounded-xl bg-surface-2 p-3 text-start text-xs text-muted">
            <summary className="cursor-pointer font-bold">{text('تفاصيل الخطأ', 'Error details')}</summary>
            {process.env.NODE_ENV !== 'production' && (
              <p dir="ltr" className="mt-2 break-words">{this.state.error.message}</p>
            )}
          </details>
          <div className="mt-5 flex gap-2">
            <button className="btn-outline flex-1" onClick={() => window.location.assign(`${BASE_PATH}feed/`)}>{text('الرئيسية', 'Home')}</button>
            <button className="btn-primary flex-1" onClick={this.reset}><RefreshCw size={16} /> {text('إعادة المحاولة', 'Try again')}</button>
          </div>
        </div>
      </div>
    )
  }
}
