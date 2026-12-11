import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequestWithMeta, isApiError } from './api'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('apiRequestWithMeta', () => {
  it('gives up on a request that hangs instead of spinning forever', async () => {
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
    }))

    const error = await apiRequestWithMeta('/posts', {}, 20).catch((caught: unknown) => caught)

    expect(isApiError(error) && error.kind).toBe('timeout')
  })

  it('reports an unreachable server as a network error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))

    const error = await apiRequestWithMeta('/posts').catch((caught: unknown) => caught)

    expect(isApiError(error) && error.kind).toBe('network')
    expect(error instanceof Error && error.message).toContain('الإنترنت')
  })

  it('classifies a 500 as a server error', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(500, { message: 'boom' })))

    const error = await apiRequestWithMeta('/posts').catch((caught: unknown) => caught)

    expect(isApiError(error) && error.kind).toBe('server')
    expect(isApiError(error) && error.status).toBe(500)
  })

  it('never shows the user raw HTML from a broken gateway', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>502 Bad Gateway</html>', { status: 502 })))

    const error = await apiRequestWithMeta('/posts').catch((caught: unknown) => caught)

    expect(isApiError(error) && error.kind).toBe('server')
    expect(error instanceof Error && error.message).not.toContain('<html>')
  })

  it('keeps the message the server wrote, and flags an expired session', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(401, { message: 'invalid credentials' })))

    const error = await apiRequestWithMeta('/users/signin', { method: 'POST' }).catch((caught: unknown) => caught)

    expect(isApiError(error) && error.kind).toBe('auth')
    expect(error instanceof Error && error.message).toBe('invalid credentials')
  })

  it('treats a 2xx that is not JSON as a failed response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>oops</html>', { status: 200 })))

    const error = await apiRequestWithMeta('/posts').catch((caught: unknown) => caught)

    expect(isApiError(error) && error.kind).toBe('response')
  })

  it('returns the envelope data untouched for the caller to validate', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, { data: { posts: [] }, meta: { page: 1 } })))

    const result = await apiRequestWithMeta('/posts')

    expect(result.data).toEqual({ posts: [] })
    expect(result.meta).toEqual({ page: 1 })
  })
})
