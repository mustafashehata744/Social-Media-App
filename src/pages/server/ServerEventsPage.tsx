import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { answerRsvp, createEvent, listEvents, loadRsvps, type Rsvp, type ServerEvent } from '@/services/server'

const options: Rsvp[] = ['going', 'interested', 'not_going']

export default function ServerEventsPage() {
  const { t, language } = useLanguage()
  const [events, setEvents] = useState<ServerEvent[] | null>(null)
  const [answers, setAnswers] = useState<Record<string, Rsvp>>({})
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone

  const load = useCallback(async () => {
    try {
      const [nextEvents, rsvps] = await Promise.all([listEvents(), loadRsvps()])
      setEvents(nextEvents)
      setAnswers(rsvps)
      setFailure((old) => (old === 'read' ? '' : old))
    } catch {
      setFailure('read')
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const title = String(data.get('title')).trim()
    const location = String(data.get('location')).trim()
    const starts = new Date(String(data.get('starts')))
    if (!title || !location || !Number.isFinite(starts.getTime()) || starts.getTime() <= Date.now()) {
      setFailure('field')
      return
    }
    setBusy(true)
    setFailure('')
    try {
      await createEvent({ title, location, starts_at: starts.toISOString() })
      form.reset()
      await load()
    } catch {
      setFailure('write')
    } finally {
      setBusy(false)
    }
  }

  async function answer(id: string, choice: Rsvp) {
    if (busy) return
    setBusy(true)
    setFailure('')
    try {
      await answerRsvp(id, choice)
      await load()
    } catch {
      setFailure('write')
    } finally {
      setBusy(false)
    }
  }

  const captions: Record<Rsvp, string> = {
    going: t('هحضر', 'Going'),
    interested: t('مهتم', 'Interested'),
    not_going: t('مش هحضر', 'Not going'),
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-extrabold text-ink">{t('الإيفنتات', 'Events')}</h1>
        <p className="text-sm text-muted">
          {t('إيفنتات الأصدقاء المقبولين. ردك على الإيفنت بيظهر لك إنت بس.', 'Events from accepted friends. Your RSVP is visible only to you.')}
        </p>
      </header>

      {failure && (
        <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600">
          {failure === 'field' ? t('راجع العنوان والمكان والتاريخ (لازم يكون في المستقبل).', 'Check the title, place and a future date.') : failure === 'write' ? t('تعذر تأكيد الحفظ.', 'Could not confirm the change.') : t('تعذر تحميل الإيفنتات.', 'Could not load events.')}
        </p>
      )}

      <details className="card p-4">
        <summary className="cursor-pointer font-bold">{t('اعمل إيفنت', 'Create an event')}</summary>
        <form onSubmit={add} className="mt-3 space-y-3">
          <label className="block font-bold">{t('عنوان الإيفنت', 'Title')}<input name="title" className="input mt-1" maxLength={80} required /></label>
          <label className="block font-bold">{t('المكان', 'Location')}<input name="location" className="input mt-1" maxLength={120} required /></label>
          <label className="block font-bold">
            {t('التاريخ والوقت', 'Date and time')} <span dir="ltr" className="text-xs font-normal text-muted">({zone})</span>
            <input name="starts" type="datetime-local" className="input mt-1" required />
          </label>
          <button className="btn-primary" disabled={busy}>{t('انشر الإيفنت', 'Publish event')}</button>
        </form>
      </details>

      {!events && !failure && <p role="status" className="text-sm text-muted">{t('جارٍ التحميل…', 'Loading…')}</p>}
      {events?.length === 0 && <p className="text-sm text-muted">{t('لسه مفيش إيفنتات جاية.', 'No upcoming events yet.')}</p>}
      <div className="space-y-3">
        {events?.map((item) => (
          <article key={item.id} className="card space-y-2 p-4">
            <h2 className="break-words font-bold" dir="auto">{item.title}</h2>
            <p className="break-words text-sm" dir="auto">{item.location}</p>
            <time className="block text-sm text-muted" dateTime={item.starts_at}>
              {new Date(item.starts_at).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
            <div className="flex flex-wrap gap-1">
              {options.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={answers[item.id] === option}
                  className={answers[item.id] === option ? 'btn-primary' : 'btn-outline'}
                  disabled={busy}
                  onClick={() => void answer(item.id, option)}
                >
                  {captions[option]}
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
