const COLORS = ['#4f46e5', '#f59e0b', '#10b981', '#ef4444', '#0ea5e9', '#f472b6']

/**
 * A short confetti fall from the top of the screen, for the moment a post goes live.
 * Skipped entirely when the device asks for reduced motion.
 */
export function celebrate(count = 24) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

  const layer = document.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  layer.style.cssText = 'position:fixed;inset:0;z-index:200;pointer-events:none;overflow:hidden'

  for (let index = 0; index < count; index += 1) {
    const piece = document.createElement('span')
    const width = 6 + Math.random() * 5
    piece.style.cssText = [
      'position:absolute',
      `top:${-12 - Math.random() * 40}px`,
      `left:${Math.random() * 100}%`,
      `width:${width}px`,
      `height:${width * (0.7 + Math.random() * 0.6)}px`,
      `background:${COLORS[index % COLORS.length]}`,
      `border-radius:${Math.random() > 0.5 ? '2px' : '999px'}`,
      `--cx:${(Math.random() - 0.5) * 260}px`,
      `--cy:${240 + Math.random() * 260}px`,
      `--cr:${(Math.random() - 0.5) * 720}deg`,
      `animation:confetti-piece ${Math.round(900 + Math.random() * 700)}ms cubic-bezier(.2,.6,.4,1) forwards`,
      `animation-delay:${Math.round(Math.random() * 120)}ms`,
    ].join(';')
    layer.appendChild(piece)
  }

  document.body.appendChild(layer)
  window.setTimeout(() => layer.remove(), 1900)
}
