import { describe, expect, it } from 'vitest'
import { postUrl, profileHref, profileUrl } from './urls'

describe('postUrl', () => {
  it('builds a link the deployed app can actually open', () => {
    const url = postUrl('p_123')

    expect(url.startsWith(window.location.origin)).toBe(true)
    expect(url).toContain('/Social-Media-App/feed/?post=p_123')
  })

  it('escapes ids instead of letting them break the query string', () => {
    expect(postUrl('a b&c')).toContain('feed/?post=a%20b%26c')
  })

  it('never points at the site root, which 404s on GitHub Pages', () => {
    expect(postUrl('p_1')).not.toMatch(/^https?:\/\/[^/]+\/feed/)
  })
})

describe('profileHref', () => {
  it('keeps the id in the query, so the exported profile page can serve every account', () => {
    expect(profileHref('u7')).toBe('/profile/?id=u7')
  })

  it('escapes an id instead of letting it break the query string', () => {
    expect(profileHref('a b&c')).toBe('/profile/?id=a%20b%26c')
  })
})

describe('profileUrl', () => {
  it('opens the exported profile page, not a path the export cannot ship', () => {
    const url = profileUrl('6b1546ecfbc846000b6b9dae')

    expect(url.startsWith(window.location.origin)).toBe(true)
    expect(url).toContain('/Social-Media-App/profile/?id=6b1546ecfbc846000b6b9dae')
  })
})
