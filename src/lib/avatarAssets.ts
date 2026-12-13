import avatar1 from '@/img/demo-avatar-1.jpg'
import avatar2 from '@/img/demo-avatar-2.jpg'
import avatar3 from '@/img/demo-avatar-3.jpg'
import avatar4 from '@/img/demo-avatar-4.jpg'
import avatar5 from '@/img/demo-avatar-5.jpg'
import avatar6 from '@/img/demo-avatar-6.jpg'
import avatar7 from '@/img/demo-avatar-7.jpg'
import avatar8 from '@/img/demo-avatar-8.jpg'

const bundled = [avatar1, avatar2, avatar3, avatar4, avatar5, avatar6, avatar7, avatar8]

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
