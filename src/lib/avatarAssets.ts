import { demoAvatars } from '@/lib/assets'
const bundled = demoAvatars

/**
 * The demo accounts keep their avatar URL in localStorage, and every build gives
 * the bundled photos a new file name. A stored URL from an older build would 404,
 * so a path like `.../demo-avatar-3-abc123.jpg` is pointed back at the photo this
 * build ships.
 */
export function resolveAvatar(value?: string): string | undefined {
  if (!value) return undefined
  const match = /demo-avatar-(\d+)/.exec(value)
  if (match) {
    const photo = bundled[Number(match[1]) - 1]
    if (photo) return photo
  }
  return value
}
