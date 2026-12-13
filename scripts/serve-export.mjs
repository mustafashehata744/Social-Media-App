#!/usr/bin/env node
/**
 * Serves the static export the way GitHub Pages does: everything under
 * /Social-Media-App/, and unknown paths answered with 404.html so deep links
 * still open the app.
 */
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const port = Number(process.env.PORT || process.argv[2] || 4174)
const root = process.cwd()
const out = join(root, 'out')
const base = '/Social-Media-App'

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
}

async function tryFile(path) {
  try {
    const info = await stat(path)
    if (info.isDirectory()) return tryFile(join(path, 'index.html'))
    return path
  } catch {
    return null
  }
}

createServer(async (request, response) => {
  const url = new URL(request.url || '/', `http://localhost:${port}`)
  let pathname = decodeURIComponent(url.pathname)
  if (!pathname.startsWith(base)) {
    response.writeHead(404, { 'content-type': 'text/plain' })
    response.end('not found')
    return
  }
  const relative = pathname.slice(base.length) || '/'
  const safe = normalize(relative).replace(/^(\.\.[/\\])+/, '')
  const candidate = await tryFile(join(out, safe))
  const file = candidate || (await tryFile(join(out, safe, 'index.html')))
  if (file) {
    const body = await readFile(file)
    response.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' })
    response.end(body)
    return
  }
  const notFound = await readFile(join(out, '404.html'))
  response.writeHead(404, { 'content-type': 'text/html; charset=utf-8' })
  response.end(notFound)
}).listen(port, () => {
  console.log(`export served at http://localhost:${port}${base}/`)
})
