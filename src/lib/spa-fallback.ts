'use client'

import type { ComponentType } from 'react'
import LandingPage from '@/screens/LandingPage'
import FeedPage from '@/screens/FeedPage'
import SavedPage from '@/screens/SavedPage'
import DraftsPage from '@/screens/DraftsPage'
import MemoriesPage from '@/screens/MemoriesPage'
import MarketplacePage from '@/screens/MarketplacePage'
import EventsPage from '@/screens/EventsPage'
import ModerationPage from '@/screens/ModerationPage'
import SearchPage from '@/screens/SearchPage'
import TagPage from '@/screens/TagPage'
import FriendsPage from '@/screens/FriendsPage'
import MessagesPage from '@/screens/MessagesPage'
import NotificationsPage from '@/screens/NotificationsPage'
import ProfilePage from '@/screens/ProfilePage'
import EditProfilePage from '@/screens/EditProfilePage'
import SettingsPage from '@/screens/SettingsPage'
import GroupsPage from '@/screens/GroupsPage'
import GroupPage from '@/screens/GroupPage'
import PagesPage from '@/screens/PagesPage'
import PageDetailPage from '@/screens/PageDetailPage'
import LoginPage from '@/screens/LoginPage'
import RegisterPage from '@/screens/RegisterPage'
import ForgotPasswordPage from '@/screens/ForgotPasswordPage'

/**
 * A static export can only ship the pages known at build time. GitHub Pages
 * serves 404.html for anything else, so this maps a deep link such as
 * /profile/u7 onto the same screen the client router would have shown.
 */
const staticRoutes: Record<string, ComponentType> = {
  '': LandingPage,
  feed: FeedPage,
  saved: SavedPage,
  drafts: DraftsPage,
  memories: MemoriesPage,
  marketplace: MarketplacePage,
  events: EventsPage,
  moderation: ModerationPage,
  search: SearchPage,
  friends: FriendsPage,
  messages: MessagesPage,
  notifications: NotificationsPage,
  settings: SettingsPage,
  profile: ProfilePage,
  'profile/edit': EditProfilePage,
  groups: GroupsPage,
  pages: PagesPage,
  login: LoginPage,
  register: RegisterPage,
  'forgot-password': ForgotPasswordPage,
}

export interface ResolvedPath {
  Component: ComponentType
  params: Record<string, string>
  protected: boolean
}

const authPaths = new Set(['login', 'register', 'forgot-password'])

export function resolvePath(rawPath: string): ResolvedPath | null {
  const path = rawPath.replace(/\/+$/, '').replace(/^\//, '')
  const parts = path ? path.split('/') : []
  const [first, second] = parts

  if (!path) return { Component: LandingPage, params: {}, protected: false }
  if (parts.length === 1 && staticRoutes[first]) {
    return { Component: staticRoutes[first], params: {}, protected: !authPaths.has(first) && first !== '' }
  }
  if (parts.length === 2) {
    const [head, value] = parts
    if (head === 'profile') return { Component: ProfilePage, params: { id: value }, protected: true }
    if (head === 'groups') return { Component: GroupPage, params: { id: value }, protected: true }
    if (head === 'pages') return { Component: PageDetailPage, params: { id: value }, protected: true }
    if (head === 'tag') return { Component: TagPage, params: { tag: value }, protected: true }
  }
  if (parts.length === 2 && first === 'profile' && second === 'edit') {
    return { Component: EditProfilePage, params: {}, protected: true }
  }
  return null
}
