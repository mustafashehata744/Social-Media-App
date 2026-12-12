import { pick } from '@/lib/lang'
import { delay, read, uid, write } from '@/lib/storage'
import { KEYS, ensureDB } from './db'
import type { EventItem, EventRsvp } from '@/types'

function all(): EventItem[] {
  ensureDB()
  return read<EventItem[]>(KEYS.events, [])
}

export interface EventInput {
  title: string
  description?: string
  startsAt: string
  endsAt?: string
  location: string
  cover?: string
}

function clean(input: EventInput) {
  const title = input.title.trim()
  if (title.length < 3) throw new Error(pick('اكتب اسم للإيفنت (٣ حروف على الأقل)', 'Give the event a name (at least 3 characters)'))
  const location = input.location.trim()
  if (!location) throw new Error(pick('اكتب المكان', 'Add a location'))
  const startsAt = new Date(input.startsAt)
  if (Number.isNaN(startsAt.getTime())) throw new Error(pick('اختار تاريخ ووقت صحيحين', 'Pick a valid date and time'))
  const endsAt = input.endsAt ? new Date(input.endsAt) : undefined
  if (endsAt && endsAt.getTime() < startsAt.getTime()) {
    throw new Error(pick('وقت النهاية قبل البداية', 'The end time is before the start'))
  }
  return {
    title,
    description: (input.description ?? '').trim().slice(0, 600),
    location,
    startsAt: startsAt.toISOString(),
    endsAt: endsAt?.toISOString(),
  }
}

export function isPast(event: EventItem, now = Date.now()): boolean {
  const end = event.endsAt ? new Date(event.endsAt).getTime() : new Date(event.startsAt).getTime() + 2 * 60 * 60 * 1000
  return end < now
}

export function listEvents(options: { scope?: 'upcoming' | 'past' | 'mine'; userId?: string } = {}): EventItem[] {
  const scope = options.scope ?? 'upcoming'
  const now = Date.now()
  return all()
    .filter((event) => {
      if (scope === 'mine') return options.userId ? event.hostId === options.userId || event.going.includes(options.userId) : true
      return scope === 'past' ? isPast(event, now) : !isPast(event, now)
    })
    .sort((a, b) => (scope === 'past'
      ? b.startsAt.localeCompare(a.startsAt)
      : a.startsAt.localeCompare(b.startsAt)))
}

export function getEvent(id: string): EventItem | null {
  return all().find((event) => event.id === id) ?? null
}

export function rsvpOf(event: EventItem, userId: string): EventRsvp | null {
  if (event.going.includes(userId)) return 'going'
  if (event.interested.includes(userId)) return 'interested'
  return null
}

export async function createEvent(hostId: string, input: EventInput): Promise<EventItem> {
  const values = clean(input)
  await delay(160)
  const event: EventItem = {
    id: uid('ev'),
    hostId,
    ...values,
    cover: input.cover,
    going: [hostId],
    interested: [],
    createdAt: new Date().toISOString(),
  }
  write(KEYS.events, [event, ...all()])
  return event
}

export async function setRsvp(userId: string, eventId: string, rsvp: EventRsvp | null): Promise<EventItem> {
  const events = all()
  const existing = events.find((event) => event.id === eventId)
  if (!existing) throw new Error(pick('الإيفنت غير موجود', 'Event not found'))
  if (isPast(existing)) throw new Error(pick('الإيفنت ده انتهى', 'This event already ended'))
  await delay(120)
  const going = existing.going.filter((id) => id !== userId)
  const interested = existing.interested.filter((id) => id !== userId)
  const updated: EventItem = {
    ...existing,
    going: rsvp === 'going' ? [userId, ...going] : going,
    interested: rsvp === 'interested' ? [userId, ...interested] : interested,
  }
  write(KEYS.events, events.map((event) => (event.id === eventId ? updated : event)))
  return updated
}

export async function removeEvent(hostId: string, eventId: string): Promise<void> {
  const events = all()
  const existing = events.find((event) => event.id === eventId)
  if (!existing) throw new Error(pick('الإيفنت غير موجود', 'Event not found'))
  if (existing.hostId !== hostId) throw new Error(pick('مش إيفنتك عشان تحذفه', 'This event is not yours to delete'))
  await delay(120)
  write(KEYS.events, events.filter((event) => event.id !== eventId))
}

export function formatEventDate(iso: string, language: 'ar' | 'en'): string {
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
  }).format(new Date(iso))
}
