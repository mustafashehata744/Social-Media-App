import { read, uid, write } from '@/lib/storage'
import { KEYS } from '@/services/db'
import type { ModerationAction, ReportTarget } from '@/types'

/**
 * Moderator decisions live in their own module so the feed can read them
 * without importing the moderation service (and creating an import cycle).
 */

export function moderationActions(): ModerationAction[] {
  return read<ModerationAction[]>(KEYS.moderationActions, [])
}

export function isHiddenByModeration(targetId: string): boolean {
  return moderationActions().some((action) => action.targetId === targetId && action.action === 'hidden')
}

export function recordModerationAction(
  targetType: ReportTarget,
  targetId: string,
  action: 'hidden' | 'removed',
  reportId?: string,
): void {
  const rest = moderationActions().filter((item) => !(item.targetId === targetId && item.targetType === targetType))
  write(KEYS.moderationActions, [
    { id: uid('mod'), targetType, targetId, action, reportId, createdAt: new Date().toISOString() },
    ...rest,
  ])
}
