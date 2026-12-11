/**
 * Pure text helpers behind the composer toolbar.
 *
 * They take the current text and selection and return the next text plus where
 * the caret should land, so the React component only has to apply the result.
 */

export interface EditResult {
  value: string
  selectionStart: number
  selectionEnd: number
}

/** Wraps the selection in a marker, e.g. `**` for bold. With no selection, inserts the pair. */
export function wrapSelection(value: string, start: number, end: number, marker: string): EditResult {
  const selected = value.slice(start, end)
  const before = value.slice(0, start)
  const after = value.slice(end)

  // Already wrapped: unwrap, so the same button toggles the style off.
  if (before.endsWith(marker) && after.startsWith(marker)) {
    return {
      value: before.slice(0, -marker.length) + selected + after.slice(marker.length),
      selectionStart: start - marker.length,
      selectionEnd: end - marker.length,
    }
  }

  return {
    value: `${before}${marker}${selected}${marker}${after}`,
    selectionStart: start + marker.length,
    selectionEnd: end + marker.length,
  }
}

/** Adds or removes a `- ` prefix on the lines the selection touches. */
export function toggleList(value: string, start: number, end: number): EditResult {
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1
  const lineEndIndex = value.indexOf('\n', end)
  const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex
  const block = value.slice(lineStart, lineEnd)
  const lines = block.split('\n')
  const allListed = lines.every((line) => /^\s*-\s/.test(line))
  const next = lines
    .map((line) => (allListed ? line.replace(/^\s*-\s/, '') : `- ${line.replace(/^\s*-\s/, '')}`))
    .join('\n')
  const delta = next.length - block.length

  return {
    value: value.slice(0, lineStart) + next + value.slice(lineEnd),
    selectionStart: start,
    selectionEnd: Math.max(start, end + delta),
  }
}

/** Turns the selection into a Markdown link, keeping the selected words as its label. */
export function insertLink(value: string, start: number, end: number, url: string): EditResult {
  const label = value.slice(start, end) || 'نص الرابط'
  const link = `[${label}](${url})`
  return {
    value: value.slice(0, start) + link + value.slice(end),
    selectionStart: start + link.length,
    selectionEnd: start + link.length,
  }
}

/**
 * The @mention being typed at the caret, if any. Returns the query and where the
 * `@` sits so the caller can replace the whole token.
 */
export function findMentionQuery(value: string, caret: number): { query: string; start: number } | null {
  const before = value.slice(0, caret)
  const match = /(^|[\s(])@([\p{L}\p{N}_]*)$/u.exec(before)
  if (!match) return null
  const start = caret - match[2].length - 1
  return { query: match[2], start }
}

/** Replaces the mention being typed with the chosen handle. */
export function insertMention(value: string, start: number, caret: number, handle: string): EditResult {
  const token = `@${handle} `
  return {
    value: value.slice(0, start) + token + value.slice(caret),
    selectionStart: start + token.length,
    selectionEnd: start + token.length,
  }
}
