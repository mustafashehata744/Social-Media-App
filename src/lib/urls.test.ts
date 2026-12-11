import { describe, expect, it } from 'vitest'
import { postUrl } from './urls'

describe('postUrl', () => {
  it('builds a link the deployed app can actually open', () => {
    const url = postUrl('p_123')

    expect(url.startsWith(window.location.origin)).toBe(true)
    expect(url).toContain(import.meta.env.BASE_URL)
    expect(url).toContain('#/feed?post=p_123')
  })

  it('escapes ids instead of letting them break the query string', () => {
    expect(postUrl('a b&c')).toContain('#/feed?post=a%20b%26c')
  })

  it('never points at the site root, which 404s on GitHub Pages', () => {
    expect(postUrl('p_1')).not.toMatch(/^https?:\/\/[^/]+\/feed/)
  })
})
