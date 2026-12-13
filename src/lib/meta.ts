import { useEffect } from 'react'
import { BASE_PATH } from '@/lib/env'

const DEFAULTS = {
  title: 'Vynk — تواصل مع من تحب',
  description: 'Vynk — منصة اجتماعية عربية تجمعك بأحبائك وأصدقائك: شارك المنشورات، وتحدث مع أصدقائك، واكتشف ما يهمك.',
  image: `${BASE_PATH}icons/icon-512.png`,
}

function setMeta(attribute: 'name' | 'property', key: string, value: string): void {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attribute, key)
    document.head.appendChild(tag)
  }
  tag.content = value
}

/**
 * Updates the title and Open Graph tags for the page being viewed.
 *
 * There is no server to render per-page tags, so this runs in the browser: it
 * fixes the tab title and the preview that link unfurlers which execute scripts
 * (and most in-app shares) will read. Crawlers that never run JS still see the
 * app's own card, which is the honest limit of a static host.
 */
export function usePageMeta({ title, description, image }: { title?: string; description?: string; image?: string }) {
  useEffect(() => {
    document.title = title || DEFAULTS.title
    setMeta('property', 'og:title', title || DEFAULTS.title)
    setMeta('name', 'description', description || DEFAULTS.description)
    setMeta('property', 'og:description', description || DEFAULTS.description)
    setMeta('property', 'og:image', image || DEFAULTS.image)
    setMeta('name', 'twitter:card', 'summary_large_image')

    return () => {
      document.title = DEFAULTS.title
      setMeta('property', 'og:title', DEFAULTS.title)
      setMeta('name', 'description', DEFAULTS.description)
      setMeta('property', 'og:description', DEFAULTS.description)
      setMeta('property', 'og:image', DEFAULTS.image)
    }
  }, [title, description, image])
}
