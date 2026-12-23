import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Package, Plus, Search, ShoppingBag, Store, Tag, Trash2 } from 'lucide-react'
import Avatar from '@/components/ui/Avatar'
import EmptyState from '@/components/ui/EmptyState'
import ImagePicker from '@/components/ui/ImagePicker'
import Modal from '@/components/ui/Modal'
import { useAuth } from '@/context/AuthContext'
import { useLanguage } from '@/context/LanguageContext'
import { useToast } from '@/context/ToastContext'
import { useDataVersion } from '@/hooks/useDataVersion'
import { profileHref } from '@/lib/urls'
import { usePageMeta } from '@/lib/meta'
import { relativeTime } from '@/lib/storage'
import { cn } from '@/lib/utils'
import { getOrCreateConversation } from '@/services/messages.service'
import {
  MARKET_CATEGORIES, categoryLabel, createListing, formatPrice, listItems, removeListing, setSold, updateListing,
} from '@/services/marketplace.service'
import { getUser } from '@/services/users.service'
import type { MarketplaceItem } from '@/types'
import { useNavigate } from 'react-router-dom'

export default function MarketplacePage() {
  const { user } = useAuth()
  const { t, language } = useLanguage()
  const { toast } = useToast()
  const navigate = useNavigate()
  const version = useDataVersion()
  usePageMeta({
    title: language === 'ar' ? 'السوق — Vynk' : 'Marketplace — Vynk',
    description: language === 'ar' ? 'بيع واشتري حاجات مستعملة من الناس اللي تعرفهم' : 'Buy and sell with people you know on Vynk',
  })

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [onlyMine, setOnlyMine] = useState(false)
  const [composerOpen, setComposerOpen] = useState(false)
  const [editing, setEditing] = useState<MarketplaceItem | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [currency, setCurrency] = useState<MarketplaceItem['currency']>('EGP')
  const [itemCategory, setItemCategory] = useState(MARKET_CATEGORIES[0])
  const [images, setImages] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const items = useMemo(
    // `version` changes whenever the local data does, so the board re-reads after a write.
    () => listItems({ query, category: category || undefined, sellerId: onlyMine && user ? user.id : undefined }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, category, onlyMine, user, version],
  )
  const available = items.filter((item) => item.status === 'available')
  const sold = items.filter((item) => item.status === 'sold')

  if (!user) return null

  function openComposer(item?: MarketplaceItem) {
    setEditing(item ?? null)
    setTitle(item?.title ?? '')
    setDescription(item?.description ?? '')
    setPrice(item ? String(item.price) : '')
    setCurrency(item?.currency ?? 'EGP')
    setItemCategory(item?.category ?? MARKET_CATEGORIES[0])
    setImages(item?.image ? [item.image] : [])
    setComposerOpen(true)
  }

  async function save() {
    if (!user) return
    setSaving(true)
    try {
      const input = { title, description, price, category: itemCategory, currency, image: images[0] }
      if (editing) {
        await updateListing(user.id, editing.id, input)
        toast(t('تم تعديل الإعلان', 'Listing updated'))
      } else {
        await createListing(user.id, input)
        toast(t('إعلانك اتنشر في السوق', 'Your listing is live'))
      }
      setComposerOpen(false)
    } catch (error) {
      toast((error as Error).message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function toggleSold(item: MarketplaceItem) {
    if (!user) return
    try {
      const updated = await setSold(user.id, item.id, item.status !== 'sold')
      toast(updated.status === 'sold' ? t('تم تعليمه كمباع', 'Marked as sold') : t('رجع متاح للبيع', 'Back on sale'))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  async function remove(item: MarketplaceItem) {
    if (!user) return
    try {
      await removeListing(user.id, item.id)
      toast(t('تم حذف الإعلان', 'Listing deleted'))
    } catch (error) {
      toast((error as Error).message, 'error')
    }
  }

  async function messageSeller(item: MarketplaceItem) {
    if (!user || !item) return
    if (item.sellerId === user.id) return
    try {
      const conversation = await getOrCreateConversation(user.id, item.sellerId)
      navigate(`/messages?c=${conversation.id}`)
    } catch (error) { toast((error as Error).message, 'error') }
  }

  function card(item: MarketplaceItem) {
    const seller = getUser(item.sellerId)
    const mine = item.sellerId === user!.id
    return (
      <article key={item.id} data-market-item={item.id} className="card overflow-hidden">
        <div className="relative aspect-[4/3] bg-surface-2">
          {item.image
            ? <img src={item.image} alt={item.title} loading="lazy" decoding="async" className="h-full w-full object-cover" />
            : <span className="grid h-full w-full place-items-center text-muted"><Package size={34} /></span>}
          <span className={cn('absolute start-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-extrabold',
            item.status === 'sold' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white')}>
            {item.status === 'sold' ? t('مباع', 'Sold') : t('متاح', 'Available')}
          </span>
        </div>
        <div className="space-y-2 p-3">
          <p className="truncate text-sm font-extrabold text-ink">{item.title}</p>
          <p className="text-base font-extrabold text-primary">{formatPrice(item, language)}</p>
          <p className="text-[11px] text-muted">{categoryLabel(item.category, language)} · {relativeTime(item.createdAt, language)}</p>
          {item.description && <p className="line-clamp-2 text-[11px] leading-relaxed text-muted">{item.description}</p>}
          <div className="flex items-center gap-2 pt-1">
            <Link to={profileHref(item.sellerId)} className="flex min-w-0 items-center gap-2">
              <Avatar user={seller} size="xs" verified={seller?.verified} />
              <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-ink hover:text-primary">{seller?.name ?? item.sellerId}</span>
            </Link>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {!mine && item.status === 'available' && (
              <button onClick={() => messageSeller(item)} className="btn-secondary !px-2.5 !py-1.5 !text-[11px]">
                <ShoppingBag size={13} /> {t('راسل البائع', 'Message seller')}
              </button>
            )}
            {mine && (
              <>
                <button onClick={() => void toggleSold(item)} className="btn-ghost !px-2.5 !py-1.5 !text-[11px]">
                  <Tag size={13} /> {item.status === 'sold' ? t('رجّعه للبيع', 'Relist') : t('تم البيع', 'Mark sold')}
                </button>
                <button onClick={() => openComposer(item)} className="btn-ghost !px-2.5 !py-1.5 !text-[11px]">
                  {t('تعديل', 'Edit')}
                </button>
                <button onClick={() => void remove(item)} className="btn-ghost !px-2.5 !py-1.5 !text-[11px] text-rose-500" aria-label={t('حذف الإعلان', 'Delete listing')}>
                  <Trash2 size={13} />
                </button>
              </>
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
            <Store size={20} className="text-primary" /> {t('السوق', 'Marketplace')}
          </h1>
          <p className="text-xs text-muted">{t(`${available.length} إعلان متاح`, `${available.length} listings available`)}</p>
        </div>
        <button onClick={() => openComposer()} className="btn-primary !px-3 !py-2 !text-xs">
          <Plus size={15} /> {t('أضف إعلان', 'New listing')}
        </button>
      </div>

      <div className="card space-y-3 p-3">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('ابحث في السوق...', 'Search the marketplace...')}
            aria-label={t('ابحث في السوق', 'Search the marketplace')}
            className="input pe-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button onClick={() => setCategory('')} className={cn('rounded-full px-3 py-1 text-[11px] font-bold', category === '' ? 'bg-primary text-white' : 'bg-surface-2 text-muted')}>
            {t('الكل', 'All')}
          </button>
          {MARKET_CATEGORIES.map((value) => (
            <button key={value} onClick={() => setCategory(value)} className={cn('rounded-full px-3 py-1 text-[11px] font-bold', category === value ? 'bg-primary text-white' : 'bg-surface-2 text-muted')}>
              {categoryLabel(value, language)}
            </button>
          ))}
          <button onClick={() => setOnlyMine((value) => !value)} className={cn('rounded-full px-3 py-1 text-[11px] font-bold', onlyMine ? 'bg-primary text-white' : 'bg-surface-2 text-muted')}>
            {t('إعلاناتي', 'My listings')}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Store}
          title={t('مفيش إعلانات هنا', 'No listings here yet')}
          description={t('جرّب بحث تاني أو غيّر التصنيف، أو انشر أول إعلان.', 'Try another search or category, or post the first listing.')}
          action={<button onClick={() => openComposer()} className="btn-primary">{t('أضف إعلان', 'New listing')}</button>}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {available.map(card)}
          </div>
          {sold.length > 0 && (
            <>
              <p className="px-1 pt-2 text-xs font-extrabold text-muted">{t('اتبيع', 'Sold')}</p>
              <div className="grid grid-cols-2 gap-3 opacity-80 sm:grid-cols-3">
                {sold.map(card)}
              </div>
            </>
          )}
        </>
      )}

      <Modal open={composerOpen} onClose={() => setComposerOpen(false)} title={editing ? t('تعديل الإعلان', 'Edit listing') : t('إعلان جديد', 'New listing')} size="md">
        <form
          className="space-y-3"
          onSubmit={(event) => { event.preventDefault(); void save() }}
        >
          <label className="label" htmlFor="listing-title">{t('عنوان الإعلان', 'Listing title')}</label>
          <input id="listing-title" value={title} onChange={(event) => setTitle(event.target.value)} className="input" placeholder={t('مثال: لابتوب مستعمل بحالة ممتازة', 'e.g. Laptop in great condition')} />

          <label className="label" htmlFor="listing-description">{t('تفاصيل', 'Details')}</label>
          <textarea id="listing-description" value={description} onChange={(event) => setDescription(event.target.value)} rows={3} className="input resize-none" placeholder={t('اكتب حالة الحاجة وتفاصيل التواصل', 'Describe the condition and anything a buyer should know')} />

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="label" htmlFor="listing-price">{t('السعر', 'Price')}</label>
              <input id="listing-price" value={price} onChange={(event) => setPrice(event.target.value)} inputMode="decimal" className="input" placeholder="1500" />
            </div>
            <div>
              <label className="label" htmlFor="listing-currency">{t('العملة', 'Currency')}</label>
              <select id="listing-currency" value={currency} onChange={(event) => setCurrency(event.target.value as MarketplaceItem['currency'])} className="input">
                <option value="EGP">EGP</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>

          <label className="label" htmlFor="listing-category">{t('التصنيف', 'Category')}</label>
          <select id="listing-category" value={itemCategory} onChange={(event) => setItemCategory(event.target.value)} className="input">
            {MARKET_CATEGORIES.map((value) => <option key={value} value={value}>{categoryLabel(value, language)}</option>)}
          </select>

          <ImagePicker value={images} onChange={setImages} max={1} label={t('أضف صورة للإعلان', 'Add a photo')} compact />

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setComposerOpen(false)} className="btn-outline flex-1">{t('إلغاء', 'Cancel')}</button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? t('جارٍ النشر...', 'Saving...') : editing ? t('حفظ التعديل', 'Save changes') : t('انشر الإعلان', 'Publish listing')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
