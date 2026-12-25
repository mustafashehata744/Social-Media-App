import { useEffect, useState } from 'react'

/** True once the page has scrolled past `threshold`: drives the header shadow and the back-to-top button. */
export function useScrolled(threshold: number) {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const read = () => setScrolled(window.scrollY > threshold)
    read()
    window.addEventListener('scroll', read, { passive: true })
    window.addEventListener('resize', read)
    return () => {
      window.removeEventListener('scroll', read)
      window.removeEventListener('resize', read)
    }
  }, [threshold])

  return scrolled
}
