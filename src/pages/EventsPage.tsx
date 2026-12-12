import { useMemo, useState } from 'react'
import { CalendarDays, Check, Clock, MapPin, Plus, Trash2 } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import EmptyState from '@/components/ui/EmptyState'
import ImagePicker from '@/components/ui/ImagePicker'
import Modal from '@/components/ui/Modal'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { usePageMeta } from '@/lib/meta'
import { cn } from '@/lib/utils'
import {
  createEvent, formatEventDate, listEvents, removeEvent, rsvpOf, setRsvp,
} from '@/services/events.service'
import { getUser } from '@/services/users.service'
import type { EventItem } from '@/types'

function defaultStart(): string {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000)
  date.setMinutes(0, 0, 0)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export default function EventsPage() {
  const { user } = useAuth()
  const { t, language } = useLanguage()
  const { toast } = useToast()
  const version = useDataVersion()
  usePageMeta({
    title: language === 'ar' ? 'الإيفنتات — تواصل' : 'Events — Tawasol',
    description: language === 'ar' ? 'اعمل إيفنت وادعو أصدقائك، وقول مين جاي' : 'Create an event and see who is coming',
  })

  const [tab, setTab] = useState<'upcoming' | 'mine' | 'past'>('upcoming')
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [startsAt, setStartsAt] = useState(defaultStart())
  const [images, setImages] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const events = useMemo(
    // `version` changes when local data changes, so the list re-reads after an RSVP.
    () => listEvents({ scope: tab, userId: user?.id }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tab, user, version],
  )

  if (!user) return null

  async function save() {
    if (!user) return
    setSaving(true)
    try {
      await createEvent(user.id, { title, description, location, startsAt, cover: images[0] })
      toast(t('الإيفنت اتعمل وانت أول واحد فيه', 'Event created, and you are on the list'))
      setOpen(false)
      setTitle('')
      setDescription('')
      setLocation('')
      setImages([])
      setStartsAt(defaultStart())
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function rsvp(event: EventItem, choice: 'going' | 'interested') {
    if (!user) return
    try {
      const next = rsvpOf(event, user.id) === choice ? null : choice
      await setRsvp(user.id, event.id, next)
      toast(next === 'going' ? t('تم تأكيد حضورك', 'You are going') : next === 'interested' ? t('تم تسجيل اهتمامك', 'Marked as interested') : t('تم إلغاء ردك', 'Your RSVP was removed'))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  async function remove(event: EventItem) {
    if (!user) return
    try {
      await removeEvent(user.id, event.id)
      toast(t('تم حذف الإيفنت', 'Event deleted'))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  function card(event: EventItem) {
    const host = getUser(event.hostId)
    const mine = event.hostId === user!.id
    const mineRsvp = rsvpOf(event, user!.id)
    const past = tab === 'past'
    const goingPeople = event.going.map((id) => getUser(id)).filter(Boolean).slice(0, 4)
    return (
      <article key={event.id} data-event-id={event.id} className="card overflow-hidden">
        {event.cover && <img src={event.cover} alt="" loading="lazy" decoding="async" className="h-36 w-full object-cover" />}
        <div className="space-y-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-extrabold text-ink">{event.title}</h2>
            {past && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-muted">{t('انتهى', 'Ended')}</span>}
          </div>
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-primary">
            <CalendarDays size={13} /> {formatEventDate(event.startsAt, language)}
          </p>
          <p className="flex items-center gap-1.5 text-[11px] text-muted"><MapPin size={13} /> {event.location}</p>
          {event.description && <p className="text-[11px] leading-relaxed text-muted">{event.description}</p>}
          <div className="flex items-center gap-2 pt-1">
            <div className="flex -space-x-2 space-x-reverse">
              {goingPeople.map((person) => <Avatar key={person!.id} user={person} size="xs" />)}
            </div>
            <span className="text-[11px] text-muted">
              {t(`${event.going.length} رايح`, `${event.going.length} going`)}
              {event.interested.length > 0 && ` · ${t(`${event.interested.length} مهتم`, `${event.interested.length} interested`)}`}
            </span>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <span className="min-w-0 flex-1 truncate text-[11px] text-muted">{t('من نظم:', 'Hosted by')} {host?.name ?? event.hostId}</span>
            {!past && (
              <>
                <button
                  onClick={() => void rsvp(event, 'going')}
                  aria-pressed={mineRsvp === 'going'}
                  className={cn('!px-2.5 !py-1.5 !text-[11px]', mineRsvp === 'going' ? 'btn-primary' : 'btn-secondary')}
                >
                  <Check size={13} /> {t('هحضر', 'Going')}
                </button>
                <button
                  onClick={() => void rsvp(event, 'interested')}
                  aria-pressed={mineRsvp === 'interested'}
                  className={cn('!px-2.5 !py-1.5 !text-[11px]', mineRsvp === 'interested' ? 'btn-secondary text-primary' : 'btn-ghost')}
                >
                  <Clock size={13} /> {t('مهتم', 'Interested')}
                </button>
              </>
            )}
            {mine && (
              <button onClick={() => void remove(event)} aria-label={t('حذف الإيفنت', 'Delete event')} className="btn-ghost !px-2 !py-1.5 !text-[11px] text-rose-500">
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>
      </article>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-extrabold text-ink sm:text-2xl">
            <CalendarDays size={20} className="text-primary" /> {t('الإيفنتات', 'Events')}
          </h1>
          <p className="text-xs text-muted">{t('إيفنتات أصدقائك، وكل اللي جاي', 'Your friends’ events and what is coming up')}</p>
        </div>
        <button onClick={() => setOpen(true)} className="btn-primary !px-3 !py-2 !text-xs">
          <Plus size={15} /> {t('إيفنت جديد', 'New event')}
        </button>
      </div>

      <div className="card flex">
        {([['upcoming', t('القادمة', 'Upcoming')], ['mine', t('بتاعي', 'Mine')], ['past', t('اللي فات', 'Past')]] as const).map(([value, label]) => (
          <button
            key={value}
            onClick={() => setTab(value)}
            className={cn('flex-1 border-b-2 px-2 py-3 text-xs font-bold transition sm:text-sm', tab === value ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-ink')}
          >
            {label}
          </button>
        ))}
      </div>

      {events.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={t('مفيش إيفنتات هنا', 'No events here')}
          description={t('اعمل إيفنت وادعو أصحابك، أو استنى دعوة منهم.', 'Create an event and invite your friends, or wait for an invite.')}
          action={<button onClick={() => setOpen(true)} className="btn-primary">{t('إيفنت جديد', 'New event')}</button>}
        />
      ) : (
        <div className="space-y-3">{events.map(card)}</div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={t('إيفنت جديد', 'New event')} size="md">
        <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void save() }}>
          <label className="label" htmlFor="event-title">{t('اسم الإيفنت', 'Event name')}</label>
          <input id="event-title" value={title} onChange={(event) => setTitle(event.target.value)} className="input" placeholder={t('مثال: فطار جماعي', 'e.g. Group breakfast')} />

          <label className="label" htmlFor="event-location">{t('المكان', 'Location')}</label>
          <input id="event-location" value={location} onChange={(event) => setLocation(event.target.value)} className="input" placeholder={t('مثال: مقهى الفيشاوي', 'e.g. Fishawy cafe')} />

          <label className="label" htmlFor="event-start">{t('التاريخ والوقت', 'Date and time')}</label>
          <input id="event-start" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className="input" />

          <label className="label" htmlFor="event-description">{t('تفاصيل', 'Details')}</label>
          <textarea id="event-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} className="input resize-none" placeholder={t('اكتب أي تفاصيل يحتاجها الناس', 'Anything people should know')} />

          <ImagePicker value={images} onChange={setImages} max={1} label={t('أضف صورة للإيفنت', 'Add a cover')} compact />

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setOpen(false)} className="btn-outline flex-1">{t('إلغاء', 'Cancel')}</button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? t('جارٍ الإنشاء...', 'Creating...') : t('اعمل الإيفنت', 'Create event')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
