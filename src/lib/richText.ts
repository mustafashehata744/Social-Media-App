/**
 * A small, safe formatter for post text.
 *
 * It supports a Markdown subset — **bold**, *italic*, [label](https://link),
 * `- ` list lines — plus #hashtags and @mentions. It returns plain data that
 * React renders as elements, so nothing is ever injected as HTML.
 */

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'strong'; value: string }
  | { type: 'em'; value: string }
  | { type: 'link'; value: string; href: string }
  | { type: 'hashtag'; value: string; tag: string }
  | { type: 'mention'; value: string; handle: string }

export type Block =
  | { type: 'paragraph'; tokens: InlineToken[] }
  | { type: 'list'; items: InlineToken[][] }

const INLINE_MARKUP = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\))/
const LINK = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/
const TAG_OR_MENTION = /(#[\p{L}\p{N}_]{2,40}|@[\p{L}\p{N}_]{2,40})/gu
const LIST_LINE = /^\s*[-•]\s+(.*)$/

/** Only real, safe link targets become links; anything else stays text. */
export function safeHref(raw: string): string | undefined {
  const value = raw.trim()
  if (/^(https?:\/\/|mailto:)/i.test(value)) {
    try {
      const url = new URL(value)
      if (['http:', 'https:', 'mailto:'].includes(url.protocol)) return value
    } catch {
      return undefined
    }
  }
  return undefined
}

function tokenizeText(value: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let lastIndex = 0
  for (const match of value.matchAll(TAG_OR_MENTION)) {
    const index = match.index ?? 0
    if (index > lastIndex) tokens.push({ type: 'text', value: value.slice(lastIndex, index) })
    const raw = match[0]
    if (raw.startsWith('#')) tokens.push({ type: 'hashtag', value: raw, tag: raw.slice(1).toLowerCase() })
    else tokens.push({ type: 'mention', value: raw, handle: raw.slice(1).toLowerCase() })
    lastIndex = index + raw.length
  }
  if (lastIndex < value.length) tokens.push({ type: 'text', value: value.slice(lastIndex) })
  return tokens
}

export function parseInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  text.split(INLINE_MARKUP).forEach((part) => {
    if (!part) return
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      tokens.push({ type: 'strong', value: part.slice(2, -2) })
      return
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      tokens.push({ type: 'em', value: part.slice(1, -1) })
      return
    }
    const link = LINK.exec(part)
    if (link) {
      const href = safeHref(link[2])
      if (href) {
        tokens.push({ type: 'link', value: link[1], href })
        return
      }
    }
    tokens.push(...tokenizeText(part))
  })
  return tokens
}

export function parseRichText(text: string): Block[] {
  const blocks: Block[] = []
  let list: InlineToken[][] | null = null

  text.split(/\r?\n/).forEach((line) => {
    const listItem = LIST_LINE.exec(line)
    if (listItem) {
      list = list ?? []
      list.push(parseInline(listItem[1]))
      return
    }
    if (list) {
      blocks.push({ type: 'list', items: list })
      list = null
    }
    if (line.trim()) blocks.push({ type: 'paragraph', tokens: parseInline(line) })
  })

  if (list) blocks.push({ type: 'list', items: list })
  return blocks
}
