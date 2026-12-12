import { beforeEach, describe, expect, it } from 'vitest'
import { KEYS, resetDB } from './db'
import { write } from '@/lib/storage'
import { createEvent, formatEventDate, isPast, listEvents, rsvpOf, setRsvp } from './events.service'
import type { EventItem } from '@/types'

const inHours = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()

beforeEach(() => {
  localStorage.clear()
  resetDB()
  write(KEYS.events, [])
})

describe('events', () => {
  it('creates an event and puts the host on the going list', async () => {
    const event = await createEvent('u1', { title: 'فطار جماعي', location: 'الزمالك', startsAt: inHours(24) })
    expect(event.hostId).toBe('u1')
    expect(event.going).toEqual(['u1'])
    expect(listEvents()).toHaveLength(1)
  })

  it('rejects a short name, a missing location and an end before the start', async () => {
    await expect(createEvent('u1', { title: 'ab', location: 'x', startsAt: inHours(24) })).rejects.toThrow()
    await expect(createEvent('u1', { title: 'قعدة', location: '   ', startsAt: inHours(24) })).rejects.toThrow()
    await expect(createEvent('u1', { title: 'قعدة', location: 'x', startsAt: inHours(24), endsAt: inHours(2) })).rejects.toThrow()
  })

  it('records going and interested, and clears them when asked', async () => {
    const event = await createEvent('u1', { title: 'مشي', location: 'الممشى', startsAt: inHours(48) })
    let updated = await setRsvp('u2', event.id, 'going')
    expect(rsvpOf(updated, 'u2')).toBe('going')
    updated = await setRsvp('u2', event.id, 'interested')
    expect(rsvpOf(updated, 'u2')).toBe('interested')
    expect(updated.going).not.toContain('u2')
    updated = await setRsvp('u2', event.id, null)
    expect(rsvpOf(updated, 'u2')).toBeNull()
  })

  it('splits upcoming from past and refuses an RSVP on a past event', async () => {
    const past: EventItem = {
      id: 'old', hostId: 'u1', title: 'إيفنت قديم', description: '', location: 'مكان',
      startsAt: inHours(-48), endsAt: inHours(-46), going: ['u1'], interested: [], createdAt: inHours(-72),
    }
    write(KEYS.events, [past])
    expect(isPast(past)).toBe(true)
    expect(listEvents({ scope: 'upcoming' })).toHaveLength(0)
    expect(listEvents({ scope: 'past' })).toHaveLength(1)
    await expect(setRsvp('u2', 'old', 'going')).rejects.toThrow()
  })

  it('shows an event in "mine" for the host and for guests', async () => {
    const event = await createEvent('u1', { title: 'غدا', location: 'بيتنا', startsAt: inHours(30) })
    await setRsvp('u2', event.id, 'going')
    expect(listEvents({ scope: 'mine', userId: 'u1' })).toHaveLength(1)
    expect(listEvents({ scope: 'mine', userId: 'u2' })).toHaveLength(1)
    expect(listEvents({ scope: 'mine', userId: 'u3' })).toHaveLength(0)
  })

  it('formats the date for each language', () => {
    const iso = new Date('2026-12-20T19:00:00.000Z').toISOString()
    expect(formatEventDate(iso, 'en')).toMatch(/December/)
    expect(formatEventDate(iso, 'ar')).toMatch(/[٠-٩]/)
  })
})
