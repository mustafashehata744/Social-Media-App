import { describe, expect, it } from 'vitest'
import { findMentionQuery, insertLink, insertMention, toggleList, wrapSelection } from './richTextFormat'
import { parseRichText, safeHref } from './richText'

describe('rich text parsing', () => {
  it('reads bold, italic and links', () => {
    const blocks = parseRichText('**مهم** و*مائل* و[موقع](https://example.com)')
    expect(blocks).toHaveLength(1)
    const tokens = blocks[0].type === 'paragraph' ? blocks[0].tokens : []
    expect(tokens.map((token) => token.type)).toEqual(['strong', 'text', 'em', 'text', 'link'])
    expect(tokens[4]).toMatchObject({ type: 'link', href: 'https://example.com' })
  })

  it('keeps hashtags and mentions as their own tokens', () => {
    const blocks = parseRichText('أهلًا @Ahmed_Mohamed في #تواصل')
    const tokens = blocks[0].type === 'paragraph' ? blocks[0].tokens : []
    expect(tokens.find((token) => token.type === 'mention')).toMatchObject({ handle: 'ahmed_mohamed' })
    expect(tokens.find((token) => token.type === 'hashtag')).toMatchObject({ tag: 'تواصل' })
  })

  it('groups consecutive dash lines into a list', () => {
    const blocks = parseRichText('- أول\n- تاني\nنص عادي')
    expect(blocks[0].type).toBe('list')
    expect(blocks[1].type).toBe('paragraph')
    if (blocks[0].type === 'list') expect(blocks[0].items).toHaveLength(2)
  })

  it('never turns an unsafe link into a link', () => {
    expect(safeHref('javascript:alert(1)')).toBeUndefined()
    expect(safeHref('data:text/html,hi')).toBeUndefined()
    expect(safeHref('https://example.com')).toBe('https://example.com')
    expect(safeHref('mailto:me@example.com')).toBe('mailto:me@example.com')

    const blocks = parseRichText('[اضغط](javascript:alert(1))')
    const tokens = blocks[0].type === 'paragraph' ? blocks[0].tokens : []
    expect(tokens.some((token) => token.type === 'link')).toBe(false)
  })

  it('drops empty lines instead of rendering blank paragraphs', () => {
    expect(parseRichText('سطر\n\n\nسطر تاني')).toHaveLength(2)
  })
})

describe('composer helpers', () => {
  it('wraps and unwraps a selection with the same marker', () => {
    const bold = wrapSelection('نص عادي', 0, 2, '**')
    expect(bold.value).toBe('**نص** عادي')
    expect(bold.selectionStart).toBe(2)

    const again = wrapSelection(bold.value, bold.selectionStart, bold.selectionEnd, '**')
    expect(again.value).toBe('نص عادي')
  })

  it('adds and removes list markers on the touched lines', () => {
    const listed = toggleList('أول\nتاني', 0, 8)
    expect(listed.value).toBe('- أول\n- تاني')

    const cleared = toggleList(listed.value, 0, listed.value.length)
    expect(cleared.value).toBe('أول\nتاني')
  })

  it('builds a link from the selected words', () => {
    const result = insertLink('شوف الموقع ده', 4, 13, 'https://example.com')
    expect(result.value).toBe('شوف [الموقع ده](https://example.com)')
  })

  it('finds the mention being typed and replaces only that token', () => {
    const text = 'أهلًا @ah'
    const found = findMentionQuery(text, text.length)
    expect(found).toEqual({ query: 'ah', start: 6 })

    const replaced = insertMention(text, found!.start, text.length, 'ahmed_mohamed')
    expect(replaced.value).toBe('أهلًا @ahmed_mohamed ')
  })

  it('does not treat an email address as a mention', () => {
    expect(findMentionQuery('mail me at a@b', 14)).toBeNull()
  })
})
