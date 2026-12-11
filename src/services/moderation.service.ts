import { pick } from '@/lib/lang'
import { delay, read, uid, write } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import { isHiddenByModeration, moderationActions, recordModerationAction } from '@/lib/moderation'
import { blockUser, getUser, isBlocked, isMuted, toggleMute, unblockUser } from './users.service'
import { getPost } from './posts.service'
import type { Report, ReportResolution, ReportTarget, VerificationRequest } from '@/types'

/**
 * Reporting, the moderator queue and verification requests.
 *
 * Moderation is local to this device, like the rest of the demo data. The
 * moderator account is the one flagged in settings (`isModerator`); a real
 * deployment would hold this role on the server. Reporters stay private: their
 * id is only visible in the moderator queue, never to the reported person.
 */

export function reportReasons(): string[] {
  return [
    pick('محتوى غير لائق', 'Inappropriate content'),
    pick('مضايقة أو تنمّر', 'Harassment or bullying'),
    pick('معلومات مضللة', 'Misinformation'),
    pick('بريد عشوائي', 'Spam'),
    pick('حساب مزيّف', 'Fake account'),
  ]
}

export async function reportContent(
  reporterId: string,
  targetType: ReportTarget,
  targetId: string,
  reason: string,
): Promise<Report> {
  ensureDB()
  const reports = read<Report[]>(KEYS.reports, [])
  if (reports.some((item) => item.reporterId === reporterId && item.targetType === targetType && item.targetId === targetId)) {
    throw new Error(pick('أبلغت عن هذا المحتوى من قبل', 'You have already reported this content'))
  }
  await delay(150)
  const report: Report = {
    id: uid('rep'),
    reporterId,
    targetType,
    targetId,
    reason: reason.trim() || reportReasons()[0],
    createdAt: new Date().toISOString(),
    status: 'open',
  }
  write(KEYS.reports, [report, ...reports])
  return report
}

export function hasReported(reporterId: string, targetType: ReportTarget, targetId: string): boolean {
  ensureDB()
  return read<Report[]>(KEYS.reports, [])
    .some((item) => item.reporterId === reporterId && item.targetType === targetType && item.targetId === targetId)
}

export function getMyReports(reporterId: string): Report[] {
  ensureDB()
  return read<Report[]>(KEYS.reports, [])
    .filter((item) => item.reporterId === reporterId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function listReports(): Report[] {
  ensureDB()
  return read<Report[]>(KEYS.reports, [])
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function isModerator(userId: string): boolean {
  return getUser(userId)?.id ? read<Record<string, { isModerator?: boolean }>>(KEYS.settings, {})[userId]?.isModerator === true : false
}

/** What a report is about, in words, for the moderator queue. */
export function describeReport(report: Report): string {
  if (report.targetType === 'post') {
    const post = getPost(report.targetId)
    if (!post) return pick('منشور محذوف', 'Deleted post')
    const author = getUser(post.authorId)
    return pick(
      `منشور من ${author?.name ?? 'مستخدم'}: ${post.content.slice(0, 80)}`,
      `Post by ${author?.name ?? 'a user'}: ${post.content.slice(0, 80)}`,
    )
  }
  if (report.targetType === 'user') {
    const person = getUser(report.targetId)
    return pick(`حساب ${person?.name ?? 'مستخدم'}`, `${person?.name ?? 'A user'}'s account`)
  }
  return report.targetType === 'comment'
    ? pick('تعليق', 'Comment')
    : pick('محتوى', 'Content')
}

export { isHiddenByModeration, moderationActions }
export { blockUser, isBlocked, isMuted, toggleMute, unblockUser }

/** Resolves a report. Hidden content stays in the store but disappears from feeds. */
export async function resolveReport(reportId: string, resolution: ReportResolution): Promise<void> {
  ensureDB()
  const reports = read<Report[]>(KEYS.reports, [])
  const report = reports.find((item) => item.id === reportId)
  if (!report) throw new Error(pick('البلاغ غير موجود', 'Report not found'))
  await delay(120)

  if (resolution === 'hidden') recordModerationAction(report.targetType, report.targetId, 'hidden', report.id)
  if (resolution === 'removed') {
    recordModerationAction(report.targetType, report.targetId, 'removed', report.id)
    if (report.targetType === 'post') {
      const posts = read<Array<{ id: string }>>(KEYS.posts, [])
      write(KEYS.posts, posts.filter((post) => post.id !== report.targetId))
    }
  }

  write(KEYS.reports, reports.map((item) => item.id === reportId
    ? { ...item, status: resolution === 'dismissed' ? 'dismissed' : 'actioned', resolution, resolvedAt: new Date().toISOString() }
    : item))
}

// --- Verification ------------------------------------------------------------

export function getVerification(userId: string): VerificationRequest | undefined {
  ensureDB()
  return read<VerificationRequest[]>(KEYS.verificationRequests, [])
    .filter((item) => item.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}

export function listVerificationRequests(): VerificationRequest[] {
  ensureDB()
  return read<VerificationRequest[]>(KEYS.verificationRequests, [])
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function requestVerification(userId: string, note: string): Promise<VerificationRequest> {
  ensureDB()
  const existing = getVerification(userId)
  if (existing?.status === 'pending') {
    throw new Error(pick('طلبك تحت المراجعة بالفعل', 'Your request is already under review'))
  }
  if (existing?.status === 'approved') {
    throw new Error(pick('حسابك موثّق بالفعل', 'Your account is already verified'))
  }
  await delay(200)
  const request: VerificationRequest = {
    id: uid('ver'),
    userId,
    note: note.trim(),
    status: 'pending',
    createdAt: new Date().toISOString(),
  }
  write(KEYS.verificationRequests, [request, ...read<VerificationRequest[]>(KEYS.verificationRequests, [])])
  return request
}

/** Approving flips the badge on the account; rejecting leaves it off. */
export async function decideVerification(requestId: string, decision: 'approved' | 'rejected'): Promise<void> {
  ensureDB()
  const requests = read<VerificationRequest[]>(KEYS.verificationRequests, [])
  const request = requests.find((item) => item.id === requestId)
  if (!request) throw new Error(pick('الطلب غير موجود', 'Request not found'))
  await delay(120)

  write(KEYS.verificationRequests, requests.map((item) => item.id === requestId
    ? { ...item, status: decision, decidedAt: new Date().toISOString() }
    : item))

  const users = read<Array<{ id: string; verified?: boolean }>>(KEYS.users, [])
  write(KEYS.users, users.map((user) => user.id === request.userId
    ? { ...user, verified: decision === 'approved' }
    : user))
}
