import { pick } from '@/lib/lang'
import { delay, read, uid, write } from '@/lib/storage'
import { getCachedApiUser } from '@/lib/api'
import { serverConfigured } from '@/lib/supabase'
import { KEYS, ensureDB } from './db'
import * as server from './notifications.server'
import type { AppNotification, NotificationType, UserSettings } from '@/types'
import { BASE_PATH } from '@/lib/env'

const settingFor: Partial<Record<NotificationType, keyof UserSettings>> = {
  like: 'notifyLikes',
  share: 'notifyLikes',
  comment: 'notifyComments',
  friend: 'notifyFriends',
  message: 'notifyMessages',
  mention: 'notifyMentions',
}

interface PushInput {
  userId: string
  type: NotificationType
  text: string
  actorId?: string
  href?: string
}

export function pushNotification(input: PushInput): AppNotification | null {
  const key = settingFor[input.type]
  const allSettings = read<Record<string, UserSettings>>(KEYS.settings, {})
  const settings = allSettings[input.userId]
  if (key && settings && settings[key] === false) return null

  const notifications = read<AppNotification[]>(KEYS.notifications, [])
  const notification: AppNotification = {
    id: uid('n'),
    ...input,
    createdAt: new Date().toISOString(),
    read: false,
  }
  write(KEYS.notifications, [notification, ...notifications])
  if (settings?.pushNotifications) {
    showBrowserNotification('Vynk', notification.text, notification.href)
  }
  return notification
}

const NOTIFICATION_ICON = `${BASE_PATH}icons/icon-192.png`

export async function requestPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission === 'granted' || Notification.permission === 'denied') return Notification.permission
  return Notification.requestPermission()
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof Notification === 'undefined') return 'unsupported'
  return Notification.permission
}

/**
 * Shows a system notification. Through the service worker when there is one,
 * because `new Notification()` is not allowed on Android and in installed apps.
 * These are local notifications: the app has to be running to raise them.
 */
export function showBrowserNotification(title: string, body: string, href?: string): void {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  const options: NotificationOptions = {
    body,
    icon: NOTIFICATION_ICON,
    tag: href ?? 'tawasol',
    data: { href },
  }

  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker.ready
      .then((registration) => registration.showNotification(title, options))
      .catch(() => fallbackNotification(title, options, href))
    return
  }
  fallbackNotification(title, options, href)
}

function fallbackNotification(title: string, options: NotificationOptions, href?: string): void {
  try {
    const notification = new Notification(title, options)
    if (href) {
      notification.onclick = () => {
        window.focus()
        window.location.assign(href)
        notification.close()
      }
    }
  } catch {
    // Notifications are best effort; the in-app badge still shows the activity.
  }
}

/** Fires one real notification so the user can confirm the permission works on this device. */
export async function sendTestNotification(): Promise<boolean> {
  const permission = await requestPushPermission()
  if (permission !== 'granted') return false
  showBrowserNotification(
    pick('Vynk', 'Vynk'),
    pick('كذا هتوصلك تنبيهاتك على الجهاز ده.', 'This is how your notifications will look on this device.'),
    `${BASE_PATH}notifications/`,
  )
  return true
}

/** True when the signed-in person is a real Vynk account rather than the browser demo. */
function realAccount(): boolean {
  return serverConfigured && !!getCachedApiUser() && read<{ userId: string } | null>(KEYS.session, null) === null
}

export async function listNotifications(userId: string): Promise<AppNotification[]> {
  ensureDB()
  if (realAccount()) return server.loadServerNotifications(userId)
  await delay(150)
  return read<AppNotification[]>(KEYS.notifications, [])
    .filter((item) => item.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function unreadCount(userId: string): number {
  if (realAccount()) return server.serverUnreadNotifications()
  return read<AppNotification[]>(KEYS.notifications, []).filter((item) => item.userId === userId && !item.read).length
}

export async function markNotificationRead(id: string): Promise<void> {
  if (realAccount()) return server.markServerNotificationRead(id)
  await delay(80)
  const notifications = read<AppNotification[]>(KEYS.notifications, [])
  const target = notifications.find((item) => item.id === id)
  if (target) target.read = true
  write(KEYS.notifications, notifications)
}

export async function markAllRead(userId: string): Promise<void> {
  if (realAccount()) return server.markAllServerNotificationsRead()
  await delay(180)
  const notifications = read<AppNotification[]>(KEYS.notifications, [])
  notifications.forEach((item) => { if (item.userId === userId) item.read = true })
  write(KEYS.notifications, notifications)
}

export async function clearNotifications(userId: string): Promise<void> {
  if (realAccount()) return server.clearServerNotifications()
  await delay(200)
  write(KEYS.notifications, read<AppNotification[]>(KEYS.notifications, []).filter((item) => item.userId !== userId))
}
