/**
 * Small, dependency-free validation helpers for the API boundary.
 *
 * The server is the only place these values come from, and nothing about its
 * shape is guaranteed at compile time, so every field is read from `unknown`
 * and type-checked here instead of being asserted with `as`.
 */

export type JsonObject = Record<string, unknown>

export function isRecord(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** First key that holds a non-empty string. */
export function firstString(source: JsonObject, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) return value
  }
  return undefined
}

/** First key that holds a finite number or a numeric string. */
export function firstNumber(source: JsonObject, keys: readonly string[]): number | undefined {
  for (const key of keys) {
    const value = source[key]
    const parsed = typeof value === 'string' ? Number(value) : value
    if (typeof parsed === 'number' && Number.isFinite(parsed)) return parsed
  }
  return undefined
}

/** A count that can never be negative or fractional. */
export function firstCount(source: JsonObject, keys: readonly string[]): number | undefined {
  const value = firstNumber(source, keys)
  return value !== undefined && value >= 0 ? Math.floor(value) : undefined
}

/** Strings only, in order, dropping anything else. */
export function stringList(value: unknown): string[] {
  return asArray(value).filter((item): item is string => typeof item === 'string' && item.length > 0)
}

/** Ids can arrive as bare strings or as `{ _id }` / `{ id }` objects. */
export function idList(value: unknown): string[] {
  return asArray(value)
    .map((item) => {
      if (typeof item === 'string') return item
      if (isRecord(item)) return firstString(item, ['_id', 'id'])
      return undefined
    })
    .filter((item): item is string => !!item)
}
