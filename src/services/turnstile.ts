interface TurnstileAPI {
  render(container: HTMLElement, options: Record<string, unknown>): string
  remove(widget: string): void
  execute(widget: string): void
}
declare global { interface Window { turnstile?: TurnstileAPI } }

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY as string | undefined
let loading: Promise<void> | undefined

function loadWidget(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (!loading) loading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => { loading = undefined; script.remove(); reject(new Error('turnstile unavailable')) }
    document.head.append(script)
  })
  return loading
}

/**
 * A short-lived security token for one inference. It never blocks the answer: when the
 * challenge is slow, blocked or unsupported the assistant still sends the request and the
 * worker applies its per-visitor limit instead.
 */
export async function getAIToken(timeoutMs = 6000): Promise<string | null> {
  if (!SITE_KEY) return null
  try {
    await Promise.race([
      loadWidget(),
      new Promise((_, reject) => window.setTimeout(() => reject(new Error('turnstile timeout')), 3500)),
    ])
  } catch {
    return null
  }
  return new Promise((resolve) => {
    const container = document.createElement('div')
    container.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden'
    document.body.append(container)
    let settled = false
    let widget: string | undefined
    const finish = (token: string | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      if (widget) {
        try { window.turnstile?.remove(widget) } catch { /* widget already gone */ }
      }
      container.remove()
      resolve(token)
    }
    const timer = window.setTimeout(() => finish(null), timeoutMs)
    try {
      widget = window.turnstile!.render(container, {
        sitekey: SITE_KEY,
        action: 'tawasol-ai',
        size: 'invisible',
        execution: 'execute',
        callback: (token: string) => finish(token),
        'error-callback': () => finish(null),
        'expired-callback': () => finish(null),
        'timeout-callback': () => finish(null),
      })
      window.turnstile!.execute(widget)
    } catch {
      finish(null)
    }
  })
}
