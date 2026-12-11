/*
 * Tawasol service worker.
 *
 * It does two things: it keeps an offline copy of the app shell so the app
 * opens without a network, and it shows notifications that the app asks for.
 * It never caches API responses, so no one's feed is served from a stale cache
 * and nothing private is stored by the worker.
 */
const CACHE = 'tawasol-shell-v1'
const SCOPE = self.registration.scope
const SHELL = `${SCOPE}index.html`
const PRECACHE = [
  `${SCOPE}`,
  SHELL,
  `${SCOPE}manifest.webmanifest`,
  `${SCOPE}icons/icon.svg`,
  `${SCOPE}icons/icon-192.png`,
  `${SCOPE}icons/icon-512.png`,
]

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    // One missing file must not fail the whole install.
    await Promise.all(PRECACHE.map((url) => cache.add(url).catch(() => undefined)))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  // Pages: network first, then the cached shell, so an offline open still works.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request)
        if (fresh.ok) {
          const cache = await caches.open(CACHE)
          await cache.put(SHELL, fresh.clone())
        }
        return fresh
      } catch {
        const cache = await caches.open(CACHE)
        const cached = await cache.match(SHELL)
        return cached || Response.error()
      }
    })())
    return
  }

  // Build assets are content-hashed, so cache first and refresh in the background.
  const cacheable = ['script', 'style', 'font', 'image', 'manifest']
  if (!cacheable.includes(request.destination)) return

  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    const cached = await cache.match(request)
    const network = fetch(request)
      .then(async (response) => {
        if (response.ok) await cache.put(request, response.clone())
        return response
      })
      .catch(() => cached)
    return cached || network
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = (event.notification.data && event.notification.data.href) || `${SCOPE}#/feed`
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = all.find((client) => client.url.startsWith(SCOPE))
    if (open) {
      await open.focus()
      if ('navigate' in open) await open.navigate(target)
      return
    }
    await self.clients.openWindow(target)
  })())
})
