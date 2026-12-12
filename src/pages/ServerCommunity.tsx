import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { supabase } from '@/lib/supabase'

type Listing = { id: string; owner_id: string; title: string; description: string; price: number; currency: string; sold: boolean }
type Activity = { id: string; title: string; location: string; starts_at: string }
type RSVP = 'going' | 'interested' | 'not_going'
const options: RSVP[] = ['going', 'interested', 'not_going']

export default function ServerCommunity({ accountId }: { accountId: string }) {
  const { t, language } = useLanguage()
  const [listings, setListings] = useState<Listing[]>()
  const [events, setEvents] = useState<Activity[]>()
  const [answers, setAnswers] = useState<Record<string, RSVP>>({})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const token = useRef(0)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const refresh = useCallback(async () => {
    if (!supabase) return
    const n = ++token.current
    const [offers, activities, replies] = await Promise.all([
      supabase.from('chat_listings').select('id,owner_id,title,description,price,currency,sold').order('created_at', { ascending: false }).limit(50),
      supabase.from('chat_events').select('id,title,location,starts_at').gte('starts_at', new Date().toISOString()).order('starts_at').limit(50),
      supabase.from('chat_rsvps').select('event_id,choice').limit(100),
    ])
    if (n !== token.current) return
    if (offers.error || activities.error || replies.error) { setError('read'); return }
    setError(old => old === 'read' ? '' : old)
    setListings(offers.data as Listing[]); setEvents(activities.data as Activity[])
    setAnswers(Object.fromEntries(replies.data.map(row => [row.event_id as string, row.choice as RSVP])))
  }, [])
  useEffect(() => {
    const client = supabase
    if (!client) return
    const sequence = token
    let alive = true
    const sync = () => { if (alive) void refresh() }
    const channel = client.channel(`community-${accountId}-${crypto.randomUUID()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_listings' }, sync)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_events' }, sync)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_friendships' }, sync)
      .subscribe(status => { if (status === 'SUBSCRIBED') sync() })
    sync()
    window.addEventListener('focus', sync)
    return () => { alive = false; sequence.current += 1; window.removeEventListener('focus', sync); void client.removeChannel(channel) }
  }, [accountId, refresh])
  async function add(event: FormEvent<HTMLFormElement>, kind: 'listing' | 'event') {
    event.preventDefault()
    if (!supabase || pending) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const title = String(fields.get('title')).trim()
    if (!title) { setError('field'); return }
    setError(''); setPending(true)
    try {
      if (kind === 'listing') {
        const description = String(fields.get('description')).trim()
        const price = Number(fields.get('price'))
        if (!description || !Number.isInteger(price) || price < 0 || price > 10000000) { setError('field'); return }
        const { error } = await supabase.from('chat_listings').insert({ title, description, price, currency: fields.get('currency') })
        if (error) throw error
      } else {
        const location = String(fields.get('location')).trim()
        const date = new Date(String(fields.get('starts')))
        if (!location || !Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) { setError('field'); return }
        const { error } = await supabase.from('chat_events').insert({ title, location, starts_at: date.toISOString() })
        if (error) throw error
      }
      form.reset(); await refresh()
    } catch { setError('write') }
    finally { setPending(false) }
  }
  async function markSold(item: Listing) {
    if (!supabase || pending) return
    setError(''); setPending(true)
    try {
      const { error, data } = await supabase.from('chat_listings').update({ sold: true }).eq('id', item.id).select('id')
      if (error || data?.length !== 1) setError('write')
      await refresh()
    } finally { setPending(false) }
  }
  async function answer(id: string, response: RSVP) {
    if (!supabase || pending) return
    setError(''); setPending(true)
    try {
      const { error } = await supabase.rpc('chat_rsvp', { event: id, response })
      if (error) setError('write')
      await refresh()
    } finally { setPending(false) }
  }
  const captions = { going: t('هحضر', 'Going'), interested: t('مهتم', 'Interested'), not_going: t('مش هحضر', 'Not going') }
  return <section className="card mt-4 space-y-4 p-4" aria-label={t('السوق والإيفنتات على السيرفر', 'Server marketplace and events')}>
    <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-bold">{t('السوق والإيفنتات', 'Marketplace and events')}</h2><button type="button" className="btn-ghost" onClick={() => void refresh()}>{t('حدّث', 'Refresh')}</button></div>
    <p className="text-sm text-muted">{t('الأصدقاء المقبولين بس يقدروا يشوفوا الإعلانات والإيفنتات. مفيش دفع جوه التطبيق.', 'Only accepted friends can see your listings and events. No payments happen here.')}</p>
    {error && <p role="alert" className="text-sm text-rose-600">{error === 'read' ? t('تعذر التحميل.', 'Could not load this section.') : error === 'field' ? t('راجع البيانات والتاريخ.', 'Check the details and date.') : t('تعذر تأكيد الحفظ. حدّث قبل إعادة المحاولة.', 'Could not confirm the change. Refresh before trying again.')}</p>}
    <div className="grid gap-5 md:grid-cols-2">
      <section aria-label={t('سوق الأصدقاء', 'Friends marketplace')} className="min-w-0 space-y-3">
        <h3 className="font-bold">{t('سوق الأصدقاء', 'Friends marketplace')}</h3>
        <details><summary className="cursor-pointer">{t('اعمل إعلان', 'Create listing')}</summary>
          <form className="mt-2 space-y-2" onSubmit={event => void add(event, 'listing')}>
            <label className="block">{t('عنوان الإعلان', 'Listing title')}<input name="title" maxLength={80} required className="input" /></label>
            <label className="block">{t('وصف الإعلان', 'Listing description')}<textarea name="description" maxLength={500} required className="input" /></label>
            <div className="grid grid-cols-2 gap-2"><label>{t('السعر', 'Price')}<input type="number" name="price" min={0} max={10000000} step={1} required className="input" /></label><label>{t('العملة', 'Currency')}<select name="currency" className="input"><option>EGP</option><option>USD</option><option>EUR</option></select></label></div>
            <button className="btn-primary" disabled={pending}>{t('انشر الإعلان', 'Publish listing')}</button>
          </form>
        </details>
        {listings?.length === 0 && <p className="text-sm text-muted">{t('لسه مفيش إعلانات.', 'No listings yet.')}</p>}
        {listings?.map(item => <article key={item.id} className="space-y-2 rounded-xl bg-surface-2 p-3">
          <h4 className="break-words font-bold" dir="auto">{item.title}</h4><p className="break-words whitespace-pre-wrap text-sm" dir="auto">{item.description}</p>
          <p className="text-sm"><b>{new Intl.NumberFormat(language, { style: 'currency', currency: item.currency, maximumFractionDigits: 0 }).format(item.price)}</b> · {item.sold ? t('مباع', 'Sold') : t('متاح', 'Available')}</p>
          {!item.sold && item.owner_id === accountId && <button type="button" className="btn-outline" disabled={pending} onClick={() => void markSold(item)}>{t('علّم كمباع', 'Mark sold')}</button>}
        </article>)}
      </section>
      <section aria-label={t('إيفنتات الأصدقاء', 'Friends events')} className="min-w-0 space-y-3">
        <h3 className="font-bold">{t('إيفنتات الأصدقاء', 'Friends events')}</h3>
        <details><summary className="cursor-pointer">{t('اعمل إيفنت', 'Create event')}</summary>
          <form className="mt-2 space-y-2" onSubmit={event => void add(event, 'event')}>
            <label className="block">{t('عنوان الإيفنت', 'Event title')}<input name="title" maxLength={80} required className="input" /></label>
            <label className="block">{t('المكان', 'Location')}<input name="location" maxLength={120} required className="input" /></label>
            <label className="block">{t('التاريخ والوقت', 'Date and time')} <span dir="ltr" className="text-xs text-muted">({zone})</span><input name="starts" type="datetime-local" required className="input" /></label>
            <button className="btn-primary" disabled={pending}>{t('انشر الإيفنت', 'Publish event')}</button>
          </form>
        </details>
        {events?.length === 0 && <p className="text-sm text-muted">{t('لسه مفيش إيفنتات جاية.', 'No upcoming events yet.')}</p>}
        {events?.map(item => <article key={item.id} className="space-y-2 rounded-xl bg-surface-2 p-3">
          <h4 className="break-words font-bold" dir="auto">{item.title}</h4><p className="break-words text-sm" dir="auto">{item.location}</p>
          <time className="block text-sm" dateTime={item.starts_at}>{new Date(item.starts_at).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'short' })}</time>
          <div className="flex flex-wrap gap-1">{options.map(option => <button type="button" key={option} aria-pressed={answers[item.id] === option} className={answers[item.id] === option ? 'btn-primary' : 'btn-outline'} disabled={pending} onClick={() => void answer(item.id, option)}>{captions[option]}</button>)}</div>
          <p className="text-xs text-muted">{t('اختيارك بيظهر لك إنت بس.', 'Only you can see your RSVP.')}</p>
        </article>)}
      </section>
    </div>
  </section>
}
