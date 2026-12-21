export type ID = string

export interface User {
  id: ID
  name: string
  email: string
  avatar: string
  bio: string
  location: string
  work: string
  cover: string
  joinedAt: string
  verified?: boolean
  lastSeen?: string
  followers?: ID[]
  following?: ID[]
}

export interface Credential {
  userId: ID
  salt: string
  hash: string
}

export interface PollOption {
  id: ID
  text: string
  votes: ID[]
}

export interface Poll {
  question: string
  options: PollOption[]
  closesAt?: string
  multiple?: boolean
}

export interface Comment {
  id: ID
  postId: ID
  /** Set when this comment replies to another comment. */
  parentId?: ID
  authorId: ID
  content: string
  createdAt: string
  updatedAt?: string
  likes: ID[]
  /** A voice note recorded in the browser, stored as a data URL. */
  audio?: string
  audioSeconds?: number
}

export type PostPrivacy = 'public' | 'friends' | 'only-me'

export interface CommunityGroup {
  id: ID
  name: string
  description: string
  ownerId: ID
  memberIds: ID[]
  createdAt: string
  /** Set for a group that lives on the server, which sends a count instead of every member. */
  memberCount?: number
  /** Set for a server group: whether the signed-in account is a member. */
  joined?: boolean
  ownerName?: string
}

export interface CommunityPageItem {
  id: ID
  name: string
  description: string
  category: string
  ownerId: ID
  followerIds: ID[]
  createdAt: string
}

export interface Post {
  id: ID
  authorId: ID
  content: string
  image?: string
  images?: string[]
  /** A short video kept in this browser as a data URL. */
  video?: string
  /** Set when the post was written inside a group. */
  groupId?: ID
  feeling?: string
  createdAt: string
  updatedAt?: string
  likes: ID[]
  reactions?: Record<ID, ReactionKind>
  comments: Comment[]
  commentsCount?: number
  shares: number
  sharedBy?: ID[]
  poll?: Poll
  bookmarkedBy?: ID[]
  reportedBy?: ID[]
  source?: 'local' | 'api'
  privacy?: PostPrivacy
}

export type ReactionKind = 'like' | 'love' | 'care' | 'haha' | 'wow' | 'sad' | 'angry'

export interface Collection {
  id: ID
  userId: ID
  name: string
  postIds: ID[]
  createdAt: string
}

export interface PostDraft {
  id: ID
  authorId: ID
  content: string
  images: string[]
  feeling?: string
  updatedAt: string
}

export type ScheduledStatus = 'scheduled' | 'published' | 'canceled'

export interface ScheduledPost {
  id: ID
  authorId: ID
  content: string
  images: string[]
  feeling?: string
  publishAt: string
  status: ScheduledStatus
  createdAt: string
  publishedPostId?: ID
}

export interface StoryReply {
  id: ID
  authorId: ID
  text: string
  createdAt: string
}

export interface Story {
  id: ID
  authorId: ID
  content: string
  image?: string
  createdAt: string
  expiresAt: string
  viewedBy?: ID[]
  replies?: StoryReply[]
  highlight?: boolean
  /** Set when the author changed the story text after publishing it. */
  editedAt?: string
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'rejected'

export interface FriendRequest {
  id: ID
  fromId: ID
  toId: ID
  status: FriendRequestStatus
  createdAt: string
}

export interface MessageAttachment {
  kind: 'image' | 'file'
  name: string
  mime: string
  size: number
  /** Inline data URL, kept in this browser. */
  dataUrl: string
}

export interface Message {
  id: ID
  senderId: ID
  text: string
  /** Set when the message answers another message. */
  replyToId?: ID
  attachment?: MessageAttachment
  createdAt: string
  read: boolean
  readAt?: string
  deliveredAt?: string
}

export interface Conversation {
  id: ID
  participantIds: [ID, ID]
  messages: Message[]
  updatedAt: string
  typing?: ID[]
  /** Real accounts: the newest message and unread count, so the list needs no full load. */
  lastMessage?: Message
  unreadCount?: number
}

export type NotificationType = 'like' | 'comment' | 'friend' | 'message' | 'share' | 'mention' | 'system'

export interface AppNotification {
  id: ID
  userId: ID
  type: NotificationType
  actorId?: ID
  text: string
  createdAt: string
  read: boolean
  href?: string
  /** Set on a notification that came from the server, which has its own wording per kind. */
  serverKind?: 'reaction' | 'comment' | 'friend_request' | 'friend_accepted' | 'message'
  /** The person's name and photo as the server sent them, for a notice about someone not loaded yet. */
  actorName?: string
  actorAvatar?: string
}

export type BackgroundPreset = 'default' | 'aurora' | 'sunset' | 'mint' | 'night'

export interface UserSettings {
  userId: ID
  theme: 'light' | 'dark' | 'system'
  background: BackgroundPreset
  language: 'ar' | 'en'
  notifyLikes: boolean
  notifyComments: boolean
  notifyFriends: boolean
  notifyMessages: boolean
  notifyMentions: boolean
  privateAccount: boolean
  defaultPrivacy: PostPrivacy
  isModerator?: boolean
  showEmail: boolean
  themeSchedule?: boolean
  scheduleStart?: string
  scheduleEnd?: string
  pushNotifications?: boolean
}

export type ReportTarget = 'post' | 'comment' | 'user' | 'story' | 'message'

export type ReportStatus = 'open' | 'actioned' | 'dismissed'
export type ReportResolution = 'hidden' | 'removed' | 'dismissed'

export interface Report {
  id: ID
  reporterId: ID
  targetType: ReportTarget
  targetId: string
  reason: string
  createdAt: string
  status?: ReportStatus
  resolution?: ReportResolution
  resolvedAt?: string
}

export type VerificationStatus = 'pending' | 'approved' | 'rejected'

export interface VerificationRequest {
  id: ID
  userId: ID
  note: string
  status: VerificationStatus
  createdAt: string
  decidedAt?: string
}

/** A moderator action that applies to everyone on this device. */
export interface ModerationAction {
  id: ID
  targetType: ReportTarget
  targetId: string
  action: 'hidden' | 'removed'
  reportId?: string
  createdAt: string
}

export interface SearchEntry {
  query: string
  createdAt: string
}

export interface AuthResult {
  user: User
  token: string
}

export type ThemeMode = 'light' | 'dark' | 'system'

export type MarketplaceStatus = 'available' | 'sold'

/** A classifieds listing. Local to this device, like the rest of the demo data. */
export interface MarketplaceItem {
  id: ID
  sellerId: ID
  title: string
  description: string
  price: number
  currency: 'EGP' | 'USD'
  category: string
  image?: string
  status: MarketplaceStatus
  createdAt: string
  soldAt?: string
}

export type EventRsvp = 'going' | 'interested'

/** A local event with a simple RSVP list. */
export interface EventItem {
  id: ID
  hostId: ID
  title: string
  description: string
  startsAt: string
  endsAt?: string
  location: string
  cover?: string
  going: ID[]
  interested: ID[]
  createdAt: string
}

/** One unique viewer of a post; the first time that account saw it. */
export interface PostView {
  postId: ID
  userId: ID
  at: string
}
