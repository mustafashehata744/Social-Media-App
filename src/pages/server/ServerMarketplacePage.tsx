import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useLanguage } from '@/context/LanguageContext'
import { useServerAuth } from '@/context/ServerAuthContext'
import { createListing, listListings, markListingSold, type ServerListing } from '@/services/server'

export default function ServerMarketplacePage() {
  const { t, language } = useLanguage()
  const { account } = useServerAuth()
  const [listings, setListings] = useState<ServerListing[] | null>(null)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setListings(await listListings())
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
    const description = String(data.get('description')).trim()
    const price = Number(data.get('price'))
    if (!title || !description || !Number.isInteger(price) || price < 0 || price > 10_000_000) {
      setFailure('field')
      return
    }
    setBusy(true)
    setFailure('')
    try {
      await createListing({ title, description, price, currency: String(data.get('currency')) })
      form.reset()
      await load()
    } catch {
      setFailure('write')
    } finally {
      setBusy(false)
    }
  }

  async function sold(item: ServerListing) {
    if (busy) return
    setBusy(true)
    try {
      await markListingSold(item.id)
      await load()
    } catch {
      setFailure('write')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-extrabold text-ink">{t('السوق', 'Marketplace')}</h1>
        <p className="text-sm text-muted">
          {t('إعلانات الأصدقاء المقبولين بس. مفيش دفع جوه التطبيق — الاتفاق بينكم.',
            'Listings are visible to accepted friends only. No payments happen in the app; you arrange it between you.')}
        </p>
      </header>

      {failure && (
        <p role="alert" className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-3 text-sm font-bold text-rose-600">
          {failure === 'field' ? t('راجع العنوان والوصف والسعر.', 'Check the title, description and price.') : failure === 'write' ? t('تعذر تأكيد الحفظ. حدّث وجرّب تاني.', 'Could not confirm the change. Refresh and try again.') : t('تعذر تحميل السوق.', 'Could not load the marketplace.')}
        </p>
      )}

      <details className="card p-4">
        <summary className="cursor-pointer font-bold">{t('اعمل إعلان جديد', 'Create a listing')}</summary>
        <form onSubmit={add} className="mt-3 space-y-3">
          <label className="block font-bold">{t('عنوان الإعلان', 'Title')}<input name="title" className="input mt-1" maxLength={80} required /></label>
          <label className="block font-bold">{t('الوصف', 'Description')}<textarea name="description" className="input mt-1" maxLength={500} rows={2} required /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="font-bold">{t('السعر', 'Price')}<input type="number" name="price" className="input mt-1" min={0} max={10000000} step={1} required /></label>
            <label className="font-bold">{t('العملة', 'Currency')}<select name="currency" className="input mt-1"><option>EGP</option><option>USD</option><option>EUR</option></select></label>
          </div>
          <button className="btn-primary" disabled={busy}>{t('انشر الإعلان', 'Publish listing')}</button>
        </form>
      </details>

      {!listings && !failure && <p role="status" className="text-sm text-muted">{t('جارٍ التحميل…', 'Loading…')}</p>}
      {listings?.length === 0 && <p className="text-sm text-muted">{t('لسه مفيش إعلانات. اعمل أول واحد، أو ابعت طلب صداقة لحد يبيع حاجة.', 'No listings yet. Create the first one, or add friends to see theirs.')}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {listings?.map((item) => (
          <article key={item.id} className="card space-y-2 p-4">
            <h2 className="break-words font-bold" dir="auto">{item.title}</h2>
            <p dir="auto" className="whitespace-pre-wrap break-words text-sm text-muted">{item.description}</p>
            <p className="text-sm">
              <b>{new Intl.NumberFormat(language, { style: 'currency', currency: item.currency, maximumFractionDigits: 0 }).format(item.price)}</b>
              {' · '}
              {item.sold ? t('مباع', 'Sold') : t('متاح', 'Available')}
              {item.owner_id === account?.id ? ` · ${t('إعلانك', 'yours')}` : ''}
            </p>
            {!item.sold && item.owner_id === account?.id && (
              <button type="button" className="btn-outline" disabled={busy} onClick={() => void sold(item)}>{t('علّم كمباع', 'Mark sold')}</button>
            )}
          </article>
        ))}
      </div>
    </div>
  )
}
